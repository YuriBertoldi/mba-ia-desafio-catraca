import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { config } from '../src/config.js';
import { pool } from '../src/db/pool.js';
import { createSimulatedGateway, type GatewayDecision } from '../src/tickets/gateway.js';
import { processDuePayments } from '../src/tickets/payment-worker.js';
import { purchaseTicket, setPaymentGateway } from '../src/tickets/purchase.js';
import {
  buyOnStorefront,
  createEventAs,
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

/** Gateway determinístico: cartão final 0003 demora (resposta tardia), os demais respondem na hora. */
beforeEach(() => {
  setPaymentGateway({
    decide: (card): GatewayDecision => {
      if (card.endsWith('0003')) return { result: 'approved', delayMs: 60_000 };
      return { result: card.endsWith('0001') ? 'approved' : 'declined', delayMs: 0 };
    },
  });
});

const cancel = (cookie: string, id: string) =>
  app.inject({ method: 'POST', url: `/organizer/events/${id}/cancel`, headers: { cookie } });

async function apiBuy(eventId: string, cardNumber: string) {
  return app.inject({
    method: 'POST',
    url: `/api/partner/events/${eventId}/purchases`,
    headers: KEY,
    payload: { buyerEmail: 'x@example.com', cardNumber },
  });
}

async function apiTicket(ticketId: string) {
  return (await app.inject({ url: `/api/partner/tickets/${ticketId}`, headers: KEY })).json() as { status: string; code: string };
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

/** Faz a resposta agendada do gateway vencer agora e processa (simula a resposta tardia chegando). */
async function deliverLateResponses(eventId: string) {
  await pool.query(
    `UPDATE payment_attempts SET respond_at = now() - interval '1 second'
      WHERE processed_at IS NULL AND ticket_id IN (SELECT id FROM tickets WHERE event_id = $1)`,
    [eventId],
  );
  await processDuePayments();
}

describe('cancelamento (R11)', () => {
  it('confirmados viram estornados, pendentes viram cancelados, e a resposta tardia não muda nada', async () => {
    const eventId = await publishedEvent(app, orgA, { name: 'E3', capacity: 5, price: '50,00' });
    const t5 = (await apiBuy(eventId, '4000000000000003')).json() as { ticketId: string };
    const t6 = (await apiBuy(eventId, '4000000000000001')).json() as { ticketId: string; code: string };
    await processDuePayments();
    expect((await apiTicket(t6.ticketId)).status).toBe('confirmed');
    expect((await apiTicket(t5.ticketId)).status).toBe('pending');

    const response = await cancel(orgA, eventId);
    expect(response.statusCode).toBe(303);
    expect(response.headers.location).toBe(`/organizer/events/${eventId}?ok=cancelled`);

    expect((await apiTicket(t6.ticketId)).status).toBe('refunded');
    expect((await apiTicket(t5.ticketId)).status).toBe('cancelled');

    await deliverLateResponses(eventId);
    expect((await apiTicket(t5.ticketId)).status).toBe('cancelled');
    expect((await apiTicket(t6.ticketId)).status).toBe('refunded');
  });

  it('evento cancelado sai da vitrine e da API, e a compra responde event_not_available', async () => {
    const eventId = await publishedEvent(app, orgA, { name: 'Sai da Vitrine 123' });
    await cancel(orgA, eventId);

    expect((await app.inject('/')).body).not.toContain('Sai da Vitrine 123');
    expect((await app.inject(`/events/${eventId}`)).statusCode).toBe(404);
    const list = (await app.inject({ url: '/api/partner/events', headers: KEY })).json() as Array<{ id: string }>;
    expect(list.find((e) => e.id === eventId)).toBeUndefined();

    const api = await apiBuy(eventId, '4000000000000001');
    expect(api.statusCode).toBe(404);
    expect(api.json()).toEqual({ error: 'event_not_available' });

    const participant = await signupParticipant(app);
    expect((await buyOnStorefront(app, participant, eventId)).statusCode).toBe(404);
  });

  it('é irreversível: não edita, não republica, não cancela de novo; página sem formulário de edição', async () => {
    const eventId = await publishedEvent(app, orgA, { name: 'Irreversível', capacity: 5 });
    await cancel(orgA, eventId);

    const page = await app.inject({ url: `/organizer/events/${eventId}`, headers: { cookie: orgA } });
    expect(page.body).toContain('data-status="cancelled"');
    expect(page.body).not.toContain('id="edit-form"');
    expect(page.body).not.toContain('id="cancel-form"');
    expect(page.body).toContain('O cancelamento é irreversível');

    const edit = await editAs(app, orgA, eventId, { name: 'Outro', venue: 'X', startsAt: localDate(10), capacity: 10, price: '1,00' });
    expect(edit.statusCode).toBe(409);
    expect(edit.body).toContain('Evento cancelado não pode ser editado');

    const publish = await app.inject({ method: 'POST', url: `/organizer/events/${eventId}/publish`, headers: { cookie: orgA } });
    expect(publish.statusCode).toBe(409);
    expect((await cancel(orgA, eventId)).statusCode).toBe(409);

    const { rows } = await pool.query('SELECT name, capacity, status FROM events WHERE id = $1', [eventId]);
    expect(rows[0]).toEqual({ name: 'Irreversível', capacity: 5, status: 'cancelled' });
  });

  it('só evento publicado é cancelável; outro organizador recebe 404', async () => {
    const draft = await createEventAs(app, orgA);
    const draftCancel = await cancel(orgA, draft);
    expect(draftCancel.statusCode).toBe(409);
    expect(draftCancel.body).toContain('Só evento publicado pode ser cancelado');

    const eventId = await publishedEvent(app, orgA, { name: 'Do A' });
    const byB = await cancel(orgB, eventId);
    expect(byB.statusCode).toBe(404);
    expect(byB.body).not.toContain('Do A');
    const { rows } = await pool.query('SELECT status FROM events WHERE id IN ($1, $2) ORDER BY id', [draft, eventId]);
    expect(rows.map((r) => r.status).sort()).toEqual(['draft', 'published']);
  });

  it('check-in de ingresso de evento cancelado resulta em Evento cancelado (XF-14)', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 3 });
    const bought = (await apiBuy(eventId, '4000000000000001')).json() as { code: string };
    await processDuePayments();
    await cancel(orgA, eventId);
    expect(await checkIn(eventId, bought.code)).toBe('Evento cancelado');
    expect(await checkIn(eventId, 'ZZZZZZZZ')).toBe('Ingresso inválido para este evento');
  });

  it('cancelamento concorrente com compras: nenhum ingresso fica pendente/confirmado depois', async () => {
    for (let round = 0; round < 5; round++) {
      const eventId = await publishedEvent(app, orgA, { capacity: 10 });
      const purchases = Array.from({ length: 15 }, () =>
        purchaseTicket({ eventId, buyerEmail: 'c@example.com', userId: null, cardNumber: '4000000000000003', channel: 'partner' }),
      );
      const [cancelResponse] = await Promise.all([cancel(orgA, eventId), ...purchases]);
      expect(cancelResponse.statusCode).toBe(303);
      await deliverLateResponses(eventId);
      const { rows } = await pool.query<{ n: number }>(
        "SELECT count(*) AS n FROM tickets WHERE event_id = $1 AND status IN ('pending','confirmed')",
        [eventId],
      );
      expect(rows[0]!.n).toBe(0);
    }
  });
});
