import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pool } from '../src/db/pool.js';
import { createSimulatedGateway } from '../src/tickets/gateway.js';
import { processDuePayments } from '../src/tickets/payment-worker.js';
import { setPaymentGateway } from '../src/tickets/purchase.js';
import {
  buyOnStorefront,
  createEventAs,
  editAs,
  freshApp,
  localDate,
  login,
  publishAs,
  publishedEvent,
  SEED,
  signupParticipant,
} from './helpers.js';

let app: FastifyInstance;
let orgA: string;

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

describe('vitrine (R02, R05)', () => {
  it('rascunho fica fora da vitrine e sem página; publicado aparece com vagas = lotação', async () => {
    const id = await createEventAs(app, orgA, { name: 'Show Rascunho XYZ', capacity: 2 });
    expect((await app.inject('/')).body).not.toContain('Show Rascunho XYZ');
    expect((await app.inject(`/events/${id}`)).statusCode).toBe(404);

    await publishAs(app, orgA, id);
    const home = await app.inject('/');
    expect(home.body).toContain('Show Rascunho XYZ');
    expect(home.body).toContain('2 vagas disponíveis');
    expect((await app.inject(`/events/${id}`)).statusCode).toBe(200);
  });
});

describe('compra pela vitrine (R06, R07, R08, R09)', () => {
  it('conta criada no cadastro compra; ingresso aparece pendente e depois confirmado em Meus ingressos', async () => {
    const eventId = await publishedEvent(app, orgA, { name: 'Jazz no Porão', capacity: 2 });
    const participant = await signupParticipant(app, 'Ana');
    const purchase = await buyOnStorefront(app, participant, eventId, '4000000000000001');
    expect(purchase.statusCode).toBe(303);
    expect(purchase.headers.location).toBe('/my-tickets?ok=purchased');

    const pending = await app.inject({ url: '/my-tickets', headers: { cookie: participant } });
    expect(pending.body).toContain('Jazz no Porão');
    expect(pending.body).toContain('data-status="pending"');
    expect(pending.body).toContain('pendente');
    const code = /<code data-code>([A-Z0-9]{8})<\/code>/.exec(pending.body)?.[1];
    expect(code).toBeDefined();

    await processDuePayments();
    const confirmed = await app.inject({ url: '/my-tickets', headers: { cookie: participant } });
    expect(confirmed.body).toContain('data-status="confirmed"');
    expect(confirmed.body).toContain('confirmado');
    expect(confirmed.body).toContain(code!);
  });

  it('cada participante vê só os próprios ingressos', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 5 });
    const ana = await signupParticipant(app, 'Ana');
    const bia = await signupParticipant(app, 'Bia');
    await buyOnStorefront(app, ana, eventId);
    const anaPage = (await app.inject({ url: '/my-tickets', headers: { cookie: ana } })).body;
    const biaPage = (await app.inject({ url: '/my-tickets', headers: { cookie: bia } })).body;
    expect(anaPage.match(/data-ticket-id/g)?.length).toBe(1);
    expect(biaPage).toContain('Você ainda não tem ingressos');
  });

  it('sem vaga: vitrine e página do evento mostram Ingressos esgotados e a tentativa responde 409', async () => {
    const eventId = await publishedEvent(app, orgA, { name: 'Lotado', capacity: 1 });
    const p1 = await signupParticipant(app);
    const p2 = await signupParticipant(app);
    expect((await buyOnStorefront(app, p1, eventId)).statusCode).toBe(303);

    const home = (await app.inject({ url: '/', headers: { cookie: p2 } })).body;
    expect(home).toContain('Ingressos esgotados');
    const page = await app.inject({ url: `/events/${eventId}`, headers: { cookie: p2 } });
    expect(page.body).toContain('Ingressos esgotados');
    expect(page.body).not.toContain('id="purchase-form"');

    const attempt = await buyOnStorefront(app, p2, eventId);
    expect(attempt.statusCode).toBe(409);
    expect(attempt.body).toContain('Ingressos esgotados');
  });

  it('recusa libera a vaga na vitrine', async () => {
    const eventId = await publishedEvent(app, orgA, { name: 'Libera', capacity: 1 });
    const p1 = await signupParticipant(app);
    await buyOnStorefront(app, p1, eventId, '4000000000000002');
    expect((await app.inject(`/events/${eventId}`)).body).toContain('Ingressos esgotados');
    await processDuePayments();
    expect((await app.inject(`/events/${eventId}`)).body).toContain('1 vaga disponível');
    expect((await app.inject({ url: '/my-tickets', headers: { cookie: p1 } })).body).toContain('recusado');
  });

  it('cartão inválido é rejeitado sem criar ingresso; visitante é levado ao login', async () => {
    const eventId = await publishedEvent(app, orgA);
    const p = await signupParticipant(app);
    const invalid = await buyOnStorefront(app, p, eventId, '123');
    expect(invalid.statusCode).toBe(422);
    expect(invalid.body).toContain('O número do cartão precisa ter 16 dígitos');

    const visitor = await app.inject({ method: 'POST', url: `/events/${eventId}/purchase`, payload: { cardNumber: '4000000000000001' } });
    expect(visitor.statusCode).toBe(303);
    expect(visitor.headers.location).toBe('/login');

    const { rows } = await pool.query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [eventId]);
    expect(rows[0].n).toBe(0);
  });
});

describe('integração com a edição de eventos (R03)', () => {
  it('reduzir a lotação abaixo das vagas ocupadas é rejeitado; aumentar é aceito', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 2, price: '100,00' });
    const p = await signupParticipant(app);
    setPaymentGateway({ decide: () => ({ result: 'approved', delayMs: 60_000 }) });
    await buyOnStorefront(app, p, eventId);
    await buyOnStorefront(app, p, eventId);

    const base = { name: 'Evento', venue: 'Bar', startsAt: localDate(30), price: '100,00' };
    const reduce = await editAs(app, orgA, eventId, { ...base, capacity: 1 });
    expect(reduce.statusCode).toBe(422);
    expect(reduce.body).toContain('A lotação não pode ser menor que as vagas ocupadas (2)');

    const increase = await editAs(app, orgA, eventId, { ...base, capacity: 3 });
    expect(increase.statusCode).toBe(303);
  });

  it('mudança de preço vale só para compras posteriores', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 5, price: '100,00' });
    const p = await signupParticipant(app);
    await buyOnStorefront(app, p, eventId);
    await editAs(app, orgA, eventId, { name: 'Evento', venue: 'Bar', startsAt: localDate(30), capacity: 5, price: '150,00' });
    await buyOnStorefront(app, p, eventId);
    const { rows } = await pool.query('SELECT price_cents FROM tickets WHERE event_id = $1 ORDER BY created_at', [eventId]);
    expect(rows.map((r) => r.price_cents)).toEqual([10000, 15000]);
  });
});
