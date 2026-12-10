import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { config } from '../src/config.js';
import { pool } from '../src/db/pool.js';
import { createSimulatedGateway, type GatewayDecision } from '../src/tickets/gateway.js';
import { processDuePayments } from '../src/tickets/payment-worker.js';
import { setPaymentGateway } from '../src/tickets/purchase.js';
import {
  buyOnStorefront,
  editAs,
  FORM_HEADERS,
  form,
  freshApp,
  localDate,
  login,
  publishedEvent,
  SEED,
  signupParticipant,
} from './helpers.js';

let app: FastifyInstance;
let orgA: string;
let orgB: string;

const KEY = { 'x-api-key': config.partnerApiKey };

beforeAll(async () => {
  app = await freshApp();
  orgA = await login(app, SEED.orgA);
  orgB = await login(app, SEED.orgB);
});

afterAll(async () => {
  setPaymentGateway(createSimulatedGateway());
  await app.close();
});

/** 0001 aprova na hora, 0004 recusa só quando "entregue", 0003 aprova só quando "entregue", outros recusam na hora. */
beforeEach(() => {
  setPaymentGateway({
    decide: (card): GatewayDecision => {
      if (card.endsWith('0001')) return { result: 'approved', delayMs: 0 };
      if (card.endsWith('0003')) return { result: 'approved', delayMs: 600_000 };
      if (card.endsWith('0004')) return { result: 'declined', delayMs: 600_000 };
      return { result: 'declined', delayMs: 0 };
    },
  });
});

async function panel(eventId: string, cookie = orgA): Promise<Record<string, string>> {
  const body = (await app.inject({ url: `/organizer/events/${eventId}`, headers: { cookie } })).body;
  return Object.fromEntries([...body.matchAll(/data-metric="([a-z]+)">([^<]*)</g)].map((m) => [m[1]!, m[2]!]));
}

async function apiBuy(eventId: string, cardNumber: string) {
  const response = await app.inject({
    method: 'POST',
    url: `/api/partner/events/${eventId}/purchases`,
    headers: KEY,
    payload: { buyerEmail: 'p@example.com', cardNumber },
  });
  expect(response.statusCode).toBe(202);
  return response.json() as { ticketId: string; code: string };
}

async function deliverSlowResponses(eventId: string) {
  await pool.query(
    `UPDATE payment_attempts SET respond_at = now() - interval '1 second'
      WHERE processed_at IS NULL AND ticket_id IN (SELECT id FROM tickets WHERE event_id = $1)`,
    [eventId],
  );
  await processDuePayments();
}

async function checkIn(eventId: string, code: string) {
  const response = await app.inject({
    method: 'POST',
    url: `/organizer/events/${eventId}/check-in`,
    headers: { ...FORM_HEADERS, cookie: orgA },
    payload: form({ code }),
  });
  return /<p id="checkin-result">([^<]*)<\/p>/.exec(response.body)?.[1];
}

const expected = (p: Partial<Record<string, string>>) => ({
  confirmed: '0',
  pending: '0',
  checkins: '0',
  available: '0',
  revenue: 'R$ 0,00',
  refunded: '0',
  ...p,
});

describe('painel do evento (R12)', () => {
  it('fluxo do E1: vitrine + API, recusa, mudança de preço, check-in de ingresso web e de API', async () => {
    const e1 = await publishedEvent(app, orgA, { name: 'E1', capacity: 2, price: '100,00' });
    expect(await panel(e1)).toEqual(expected({ available: '2' }));

    const participant = await signupParticipant(app);
    await buyOnStorefront(app, participant, e1, '4000000000000001');
    const c1 = (await pool.query('SELECT code FROM tickets WHERE event_id = $1', [e1])).rows[0].code as string;
    const t2 = await apiBuy(e1, '4000000000000004');
    await processDuePayments();
    expect(await panel(e1)).toEqual(expected({ confirmed: '1', pending: '1', revenue: 'R$ 100,00' }));

    await deliverSlowResponses(e1);
    const t3 = await apiBuy(e1, '4000000000000001');
    await processDuePayments();
    expect(await panel(e1)).toEqual(expected({ confirmed: '2', revenue: 'R$ 200,00' }));

    const edit = await editAs(app, orgA, e1, { name: 'E1', venue: 'Bar', startsAt: localDate(30), capacity: 3, price: '150,00' });
    expect(edit.statusCode).toBe(303);
    await apiBuy(e1, '4000000000000001');
    await processDuePayments();
    expect(await panel(e1)).toEqual(expected({ confirmed: '3', revenue: 'R$ 350,00' }));

    expect(await checkIn(e1, c1)).toBe('Entrada liberada');
    expect(await checkIn(e1, t2.code)).toBe('Ingresso não confirmado');
    expect(await panel(e1)).toEqual(expected({ confirmed: '3', checkins: '1', revenue: 'R$ 350,00' }));

    // XF-15: ingresso vendido pela API passa no check-in e conta no painel.
    expect(await checkIn(e1, t3.code)).toBe('Entrada liberada');
    expect(await panel(e1)).toEqual(expected({ confirmed: '3', checkins: '2', revenue: 'R$ 350,00' }));
    const ticket = (await app.inject({ url: `/api/partner/tickets/${t3.ticketId}`, headers: KEY })).json();
    expect(ticket).toMatchObject({ status: 'confirmed', checkedIn: true });
  });

  it('fluxo do E3: após cancelar, estornados contam e receita zera, mesmo com resposta tardia (XF-17)', async () => {
    const e3 = await publishedEvent(app, orgA, { name: 'E3', capacity: 5, price: '50,00' });
    await apiBuy(e3, '4000000000000003');
    await apiBuy(e3, '4000000000000001');
    await processDuePayments();
    expect(await panel(e3)).toEqual(expected({ confirmed: '1', pending: '1', available: '3', revenue: 'R$ 50,00' }));

    const cancel = await app.inject({ method: 'POST', url: `/organizer/events/${e3}/cancel`, headers: { cookie: orgA } });
    expect(cancel.statusCode).toBe(303);
    expect(await panel(e3)).toEqual(expected({ refunded: '1' }));

    await deliverSlowResponses(e3);
    expect(await panel(e3)).toEqual(expected({ refunded: '1' }));
  });

  it('estornado após check-in não conta em Check-ins nem na receita', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 2, price: '30,00' });
    const t = await apiBuy(eventId, '4000000000000001');
    await processDuePayments();
    expect(await checkIn(eventId, t.code)).toBe('Entrada liberada');
    await app.inject({ method: 'POST', url: `/organizer/events/${eventId}/cancel`, headers: { cookie: orgA } });
    expect(await panel(eventId)).toEqual(expected({ refunded: '1' }));
  });

  it('rajada pela API: painel mostra 5 confirmados e nenhuma vaga', async () => {
    const e4 = await publishedEvent(app, orgA, { capacity: 5, price: '10,00' });
    const responses = await Promise.all(
      Array.from({ length: 30 }, (_, i) =>
        app.inject({
          method: 'POST',
          url: `/api/partner/events/${e4}/purchases`,
          headers: KEY,
          payload: { buyerEmail: `carga${i}@example.com`, cardNumber: '4000000000000001' },
        }),
      ),
    );
    expect(responses.filter((r) => r.statusCode === 202)).toHaveLength(5);
    expect(responses.filter((r) => r.statusCode === 409)).toHaveLength(25);
    await processDuePayments();
    expect(await panel(e4)).toEqual(expected({ confirmed: '5', revenue: 'R$ 50,00' }));
  });

  it('outro organizador não vê o painel', async () => {
    const eventId = await publishedEvent(app, orgA);
    const response = await app.inject({ url: `/organizer/events/${eventId}`, headers: { cookie: orgB } });
    expect(response.statusCode).toBe(404);
    expect(response.body).not.toContain('data-metric');
  });
});
