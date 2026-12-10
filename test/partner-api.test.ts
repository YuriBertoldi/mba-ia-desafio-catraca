import type { FastifyInstance, InjectOptions } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { config } from '../src/config.js';
import { pool } from '../src/db/pool.js';
import { createSimulatedGateway } from '../src/tickets/gateway.js';
import { processDuePayments } from '../src/tickets/payment-worker.js';
import { setPaymentGateway } from '../src/tickets/purchase.js';
import {
  buyOnStorefront,
  createEventAs,
  freshApp,
  login,
  publishAs,
  publishedEvent,
  SEED,
  signupParticipant,
} from './helpers.js';

let app: FastifyInstance;
let orgA: string;

const KEY = { 'x-api-key': config.partnerApiKey };
const VALID_BODY = { buyerEmail: 't2@example.com', cardNumber: '4000000000000004' };

function partner(options: InjectOptions) {
  return app.inject({ ...options, headers: { ...KEY, ...options.headers } });
}

function buyViaApi(eventId: string, payload: unknown = VALID_BODY) {
  return partner({ method: 'POST', url: `/api/partner/events/${eventId}/purchases`, payload: payload as object });
}

async function listedEvent(eventId: string) {
  const response = await partner({ method: 'GET', url: '/api/partner/events' });
  expect(response.statusCode).toBe(200);
  return (response.json() as Array<Record<string, unknown>>).find((e) => e.id === eventId);
}

beforeAll(async () => {
  app = await freshApp();
  orgA = await login(app, SEED.orgA);
});

afterAll(async () => {
  setPaymentGateway(createSimulatedGateway());
  await app.close();
});

beforeEach(() => {
  setPaymentGateway({ decide: (card) => ({ result: card.endsWith('0001') ? 'approved' : 'declined', delayMs: 0 }) });
});

const PARTNER_ROUTES = [
  { method: 'GET', url: '/api/partner/events' },
  { method: 'POST', url: '/api/partner/events/x/purchases', payload: {} },
  { method: 'GET', url: '/api/partner/tickets/x' },
] as const;

describe('autenticação da API de parceiros (AC-F04-01)', () => {
  it.each([
    ['sem X-Api-Key', {}],
    ['com chave errada', { 'x-api-key': 'errada' }],
  ])('as três rotas respondem 401 unauthorized %s', async (_label, headers) => {
    for (const route of PARTNER_ROUTES) {
      const response = await app.inject({ ...route, headers });
      expect({ url: route.url, status: response.statusCode }).toEqual({ url: route.url, status: 401 });
      expect(response.headers['content-type']).toContain('application/json');
      expect(response.json()).toEqual({ error: 'unauthorized' });
    }
  });

  it('chave inválida responde 401 antes de validar o corpo', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/partner/events/x/purchases',
      headers: { 'x-api-key': 'errada', 'content-type': 'text/plain' },
      payload: 'not json',
    });
    expect(response.statusCode).toBe(401);
    expect(response.json()).toEqual({ error: 'unauthorized' });
  });
});

describe('listagem de eventos (AC-F04-02, XF-06)', () => {
  it('rascunho fica fora e a compra dele responde 404; publicado aparece com exatamente os campos do contrato', async () => {
    const eventId = await createEventAs(app, orgA, { name: 'Show da API', capacity: 2, price: '100,00' });
    expect(await listedEvent(eventId)).toBeUndefined();

    const draftPurchase = await buyViaApi(eventId);
    expect(draftPurchase.statusCode).toBe(404);
    expect(draftPurchase.json()).toEqual({ error: 'event_not_available' });

    await publishAs(app, orgA, eventId);
    const item = await listedEvent(eventId);
    expect(Object.keys(item!).sort()).toEqual(['availableSeats', 'id', 'name', 'priceCents', 'startsAt']);
    expect(item).toMatchObject({ id: eventId, name: 'Show da API', priceCents: 10000, availableSeats: 2 });
    expect(item!.startsAt).toMatch(/^\d{4}-\d{2}-\d{2}T21:00:00-03:00$/);
  });
});

describe('compra pela API (AC-F04-03, AC-F04-04, XF-07)', () => {
  it('responde 202 pendente e ocupa vaga vista pela listagem e pela vitrine; sem vaga → 409 sold_out', async () => {
    const eventId = await publishedEvent(app, orgA, { name: 'Lota pela API', capacity: 2 });

    const first = await buyViaApi(eventId);
    expect(first.statusCode).toBe(202);
    const body = first.json() as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['code', 'status', 'ticketId']);
    expect(body.ticketId).toMatch(/^tkt_/);
    expect(body.code).toMatch(/^[A-Z0-9]{8}$/);
    expect(body.status).toBe('pending');
    expect((await listedEvent(eventId))!.availableSeats).toBe(1);

    const { rows } = await pool.query<{ channel: string; user_id: string | null; buyer_email: string }>(
      'SELECT channel, user_id, buyer_email FROM tickets WHERE id = $1',
      [body.ticketId],
    );
    expect(rows[0]).toEqual({ channel: 'partner', user_id: null, buyer_email: 't2@example.com' });

    expect((await buyViaApi(eventId, { ...VALID_BODY, buyerEmail: 'outro@example.com' })).statusCode).toBe(202);
    const soldOut = await buyViaApi(eventId);
    expect(soldOut.statusCode).toBe(409);
    expect(soldOut.json()).toEqual({ error: 'sold_out' });
    expect((await listedEvent(eventId))!.availableSeats).toBe(0);

    expect((await app.inject(`/events/${eventId}`)).body).toContain('Ingressos esgotados');
    const participant = await signupParticipant(app, 'Ana');
    expect((await buyOnStorefront(app, participant, eventId)).statusCode).toBe(409);
  });

  it('corpo inválido responde 422 invalid_request, inclusive em evento inexistente (validação antes da existência)', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 2 });
    const invalidBodies: Array<{ label: string; options: InjectOptions }> = [
      { label: 'cartão curto', options: { payload: { ...VALID_BODY, cardNumber: '123' } } },
      { label: 'cartão com letras', options: { payload: { ...VALID_BODY, cardNumber: '400000000000000a' } } },
      { label: 'cartão numérico', options: { payload: { ...VALID_BODY, cardNumber: 4000000000000004 } } },
      { label: 'sem buyerEmail', options: { payload: { cardNumber: VALID_BODY.cardNumber } } },
      { label: 'sem cardNumber', options: { payload: { buyerEmail: VALID_BODY.buyerEmail } } },
      { label: 'e-mail mal formado', options: { payload: { ...VALID_BODY, buyerEmail: 'x' } } },
      { label: 'objeto vazio', options: { payload: {} } },
      { label: 'array', options: { payload: [VALID_BODY] } },
      {
        label: 'JSON malformado',
        options: { headers: { 'content-type': 'application/json' }, payload: 'not json' },
      },
      { label: 'corpo vazio com JSON', options: { headers: { 'content-type': 'application/json' }, payload: '' } },
      { label: 'sem corpo', options: {} },
      { label: 'text/plain', options: { headers: { 'content-type': 'text/plain' }, payload: 'not json' } },
      {
        label: 'formulário',
        options: {
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          payload: 'buyerEmail=t2%40example.com&cardNumber=4000000000000004',
        },
      },
    ];
    for (const target of [eventId, 'nao-existe']) {
      for (const { label, options } of invalidBodies) {
        const response = await partner({ method: 'POST', url: `/api/partner/events/${target}/purchases`, ...options });
        expect({ target, label, status: response.statusCode }).toEqual({ target, label, status: 422 });
        expect(response.headers['content-type']).toContain('application/json');
        expect(response.json()).toEqual({ error: 'invalid_request' });
      }
    }
    expect((await listedEvent(eventId))!.availableSeats).toBe(2);
  });

  it('corpo válido em evento inexistente responde 404 event_not_available', async () => {
    const response = await buyViaApi('nao-existe');
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'event_not_available' });
  });

  it('rota desconhecida sob /api/partner responde JSON', async () => {
    const response = await partner({ method: 'GET', url: '/api/partner/nada' });
    expect(response.statusCode).toBe(404);
    expect(response.headers['content-type']).toContain('application/json');
  });
});

describe('consulta de ingresso (AC-F04-05, XF-09)', () => {
  it('ingresso da API reflete a recusa do gateway e libera a vaga', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 2 });
    const { ticketId, code } = (await buyViaApi(eventId)).json() as { ticketId: string; code: string };

    const pending = await partner({ method: 'GET', url: `/api/partner/tickets/${ticketId}` });
    expect(pending.statusCode).toBe(200);
    expect(pending.json()).toEqual({ ticketId, code, eventId, status: 'pending', checkedIn: false });

    await processDuePayments();
    const declined = await partner({ method: 'GET', url: `/api/partner/tickets/${ticketId}` });
    expect(declined.json()).toEqual({ ticketId, code, eventId, status: 'declined', checkedIn: false });
    expect((await listedEvent(eventId))!.availableSeats).toBe(2);
  });

  it('ingresso comprado na vitrine é consultável e reflete a confirmação; checkedIn segue checked_in_at', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 2 });
    const participant = await signupParticipant(app, 'Bia');
    expect((await buyOnStorefront(app, participant, eventId, '4000000000000001')).statusCode).toBe(303);
    const { rows } = await pool.query<{ id: string; code: string }>(
      "SELECT id, code FROM tickets WHERE event_id = $1 AND channel = 'web'",
      [eventId],
    );
    const { id: ticketId, code } = rows[0]!;

    const pending = await partner({ method: 'GET', url: `/api/partner/tickets/${ticketId}` });
    expect(pending.json()).toEqual({ ticketId, code, eventId, status: 'pending', checkedIn: false });

    await processDuePayments();
    const confirmed = await partner({ method: 'GET', url: `/api/partner/tickets/${ticketId}` });
    expect(confirmed.json()).toEqual({ ticketId, code, eventId, status: 'confirmed', checkedIn: false });

    await pool.query('UPDATE tickets SET checked_in_at = now() WHERE id = $1', [ticketId]);
    const checkedIn = await partner({ method: 'GET', url: `/api/partner/tickets/${ticketId}` });
    expect(checkedIn.json()).toMatchObject({ status: 'confirmed', checkedIn: true });
  });

  it('ingresso inexistente responde 404 ticket_not_found', async () => {
    const response = await partner({ method: 'GET', url: '/api/partner/tickets/tkt_inexistente' });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'ticket_not_found' });
  });
});

describe('compras simultâneas pela API (XF-08)', () => {
  it('30 compras simultâneas em evento novo de lotação 5 → 5×202 e 25×409, em duas rodadas', async () => {
    setPaymentGateway({ decide: () => ({ result: 'approved', delayMs: 60_000 }) });
    for (let round = 1; round <= 2; round++) {
      const eventId = await publishedEvent(app, orgA, { name: `Carga ${round}`, capacity: 5, price: '10,00' });
      const responses = await Promise.all(
        Array.from({ length: 30 }, (_, i) =>
          buyViaApi(eventId, { buyerEmail: `carga${i}@example.com`, cardNumber: '4000000000000001' }),
        ),
      );
      const counts = { accepted: 0, soldOut: 0, other: 0 };
      for (const response of responses) {
        if (response.statusCode === 202) counts.accepted++;
        else if (response.statusCode === 409 && response.json().error === 'sold_out') counts.soldOut++;
        else counts.other++;
      }
      expect({ round, ...counts }).toEqual({ round, accepted: 5, soldOut: 25, other: 0 });
      expect((await listedEvent(eventId))!.availableSeats).toBe(0);
    }
  });
});
