import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkIn, CHECKIN_MESSAGES } from '../src/checkin/service.js';
import { pool } from '../src/db/pool.js';
import { createSimulatedGateway, type GatewayDecision } from '../src/tickets/gateway.js';
import { processDuePayments } from '../src/tickets/payment-worker.js';
import { purchaseTicket, setPaymentGateway } from '../src/tickets/purchase.js';
import { freshApp, login, publishedEvent, SEED } from './helpers.js';

let app: FastifyInstance;
let orgA: string;
let orgAId: string;

beforeAll(async () => {
  app = await freshApp();
  orgA = await login(app, SEED.orgA);
  const { rows } = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [SEED.orgA]);
  orgAId = rows[0]!.id;
});

afterAll(async () => {
  setPaymentGateway(createSimulatedGateway());
  await app.close();
});

let nextDecision: GatewayDecision;
beforeEach(() => {
  nextDecision = { result: 'approved', delayMs: 0 };
  setPaymentGateway({ decide: () => nextDecision });
});

/** Compra um ingresso e aplica a resposta do gateway já vencida; devolve o código. */
async function ticketWith(eventId: string, decision: GatewayDecision): Promise<string> {
  nextDecision = decision;
  const result = await purchaseTicket({
    eventId,
    buyerEmail: 'portaria@example.com',
    userId: null,
    cardNumber: '4000000000000001',
    channel: 'web',
  });
  if (!result.ok) throw new Error(result.error);
  await processDuePayments();
  return result.ticket.code;
}

const confirmed = (eventId: string) => ticketWith(eventId, { result: 'approved', delayMs: 0 });
const declined = (eventId: string) => ticketWith(eventId, { result: 'declined', delayMs: 0 });
const pending = (eventId: string) => ticketWith(eventId, { result: 'approved', delayMs: 60_000 });

async function cancelEvent(eventId: string): Promise<void> {
  await pool.query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [eventId]);
  await pool.query("UPDATE tickets SET status = 'refunded' WHERE event_id = $1 AND status = 'confirmed'", [eventId]);
  await pool.query("UPDATE tickets SET status = 'cancelled' WHERE event_id = $1 AND status = 'pending'", [eventId]);
}

describe('serviço de check-in (R10)', () => {
  it('confirmado → Entrada liberada e marca checked_in_at; de novo → Ingresso já utilizado', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 5 });
    const code = await confirmed(eventId);
    expect(await checkIn(orgAId, eventId, code)).toBe(CHECKIN_MESSAGES.allowed);
    const { rows } = await pool.query('SELECT checked_in_at FROM tickets WHERE code = $1', [code]);
    expect(rows[0].checked_in_at).toBeInstanceOf(Date);
    expect(await checkIn(orgAId, eventId, code)).toBe('Ingresso já utilizado');
  });

  it('pendente e recusado → Ingresso não confirmado', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 5 });
    expect(await checkIn(orgAId, eventId, await pending(eventId))).toBe('Ingresso não confirmado');
    expect(await checkIn(orgAId, eventId, await declined(eventId))).toBe('Ingresso não confirmado');
  });

  it('código inexistente, vazio ou de outro evento → Ingresso inválido para este evento', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 5 });
    const otherEventId = await publishedEvent(app, orgA, { capacity: 5 });
    const otherCode = await confirmed(otherEventId);
    expect(await checkIn(orgAId, eventId, 'ZZZZZZZZ')).toBe('Ingresso inválido para este evento');
    expect(await checkIn(orgAId, eventId, '   ')).toBe('Ingresso inválido para este evento');
    expect(await checkIn(orgAId, eventId, otherCode)).toBe('Ingresso inválido para este evento');
    expect(await checkIn(orgAId, otherEventId, otherCode)).toBe('Entrada liberada');
  });

  it('aceita o código em minúsculas e com espaços nas pontas', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 5 });
    const code = await confirmed(eventId);
    expect(await checkIn(orgAId, eventId, `  ${code.toLowerCase()} \t`)).toBe('Entrada liberada');
    expect(await checkIn(orgAId, eventId, code)).toBe('Ingresso já utilizado');
  });

  it('segue a ordem da lista em evento cancelado', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 5 });
    const otherCode = await confirmed(await publishedEvent(app, orgA, { capacity: 5 }));
    const wasConfirmed = await confirmed(eventId);
    const wasPending = await pending(eventId);
    const wasUsed = await confirmed(eventId);
    expect(await checkIn(orgAId, eventId, wasUsed)).toBe('Entrada liberada');
    await cancelEvent(eventId);

    expect(await checkIn(orgAId, eventId, otherCode)).toBe('Ingresso inválido para este evento');
    expect(await checkIn(orgAId, eventId, wasConfirmed)).toBe('Evento cancelado');
    expect(await checkIn(orgAId, eventId, wasPending)).toBe('Evento cancelado');
    expect(await checkIn(orgAId, eventId, wasUsed)).toBe('Evento cancelado');
  });

  it('dois check-ins simultâneos do mesmo código: um liberado e um já utilizado', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 5 });
    for (let round = 0; round < 5; round++) {
      const code = await confirmed(eventId);
      const results = await Promise.all([checkIn(orgAId, eventId, code), checkIn(orgAId, eventId, code.toLowerCase())]);
      expect(results.sort()).toEqual(['Entrada liberada', 'Ingresso já utilizado']);
    }
  });

  it('evento de outro organizador → null (sem mensagem)', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 5 });
    const code = await confirmed(eventId);
    const { rows } = await pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [SEED.orgB]);
    expect(await checkIn(rows[0]!.id, eventId, code)).toBeNull();
    expect(await checkIn(orgAId, eventId, code)).toBe('Entrada liberada');
  });
});
