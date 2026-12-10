import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { pool } from '../src/db/pool.js';
import type { GatewayDecision } from '../src/tickets/gateway.js';
import { createSimulatedGateway } from '../src/tickets/gateway.js';
import { processDuePayments, startPaymentWorker } from '../src/tickets/payment-worker.js';
import { purchaseTicket, setPaymentGateway } from '../src/tickets/purchase.js';
import { seatSummary } from '../src/tickets/seats.js';
import { findEventById } from '../src/events/repository.js';
import { freshApp, login, publishedEvent, SEED } from './helpers.js';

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

let nextDecision: GatewayDecision;
beforeEach(() => {
  nextDecision = { result: 'approved', delayMs: 0 };
  setPaymentGateway({ decide: () => nextDecision });
});

async function buy(eventId: string, card = '4000000000000001') {
  const result = await purchaseTicket({ eventId, buyerEmail: 'a@example.com', userId: null, cardNumber: card, channel: 'partner' });
  if (!result.ok) throw new Error(result.error);
  return result.ticket;
}

async function statusOf(ticketId: string) {
  const { rows } = await pool.query<{ status: string }>('SELECT status FROM tickets WHERE id = $1', [ticketId]);
  return rows[0]!.status;
}

async function available(eventId: string) {
  return (await seatSummary((await findEventById(eventId))!)).available;
}

describe('compra e resposta do gateway (R05, R06, R08)', () => {
  it('a compra nasce pendente e ocupa vaga até a resposta', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 1 });
    nextDecision = { result: 'approved', delayMs: 60_000 };
    const ticket = await buy(eventId);
    expect(ticket.status).toBe('pending');
    expect(ticket.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    expect(await available(eventId)).toBe(0);
    expect(await processDuePayments()).toBe(0);
    const second = await purchaseTicket({ eventId, buyerEmail: 'b@example.com', userId: null, cardNumber: '4000000000000001', channel: 'web' });
    expect(second).toEqual({ ok: false, error: 'sold_out' });
  });

  it('aprovação confirma; recusa marca recusado e libera a vaga', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 2 });
    const approved = await buy(eventId);
    nextDecision = { result: 'declined', delayMs: 0 };
    const declined = await buy(eventId, '4000000000000002');
    expect(await available(eventId)).toBe(0);
    await processDuePayments();
    expect(await statusOf(approved.id)).toBe('confirmed');
    expect(await statusOf(declined.id)).toBe('declined');
    expect(await available(eventId)).toBe(1);
  });

  it('resposta do gateway só muda ingresso ainda pendente', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 2 });
    const ticket = await buy(eventId);
    await pool.query("UPDATE tickets SET status = 'cancelled' WHERE id = $1", [ticket.id]);
    await processDuePayments();
    expect(await statusOf(ticket.id)).toBe('cancelled');
    const { rows } = await pool.query('SELECT processed_at FROM payment_attempts WHERE ticket_id = $1', [ticket.id]);
    expect(rows[0].processed_at).not.toBeNull();
  });

  it('rejeita cartão sem 16 dígitos antes de criar ingresso, e evento não publicado', async () => {
    const eventId = await publishedEvent(app, orgA);
    for (const card of ['123', '40000000000000011', '400000000000000a', '']) {
      expect(await purchaseTicket({ eventId, buyerEmail: 'a@example.com', userId: null, cardNumber: card, channel: 'web' })).toEqual({
        ok: false,
        error: 'invalid_card',
      });
    }
    const { rows } = await pool.query('SELECT count(*)::int AS n FROM tickets WHERE event_id = $1', [eventId]);
    expect(rows[0].n).toBe(0);
    expect(await purchaseTicket({ eventId: 'evt_naoexiste', buyerEmail: 'a@example.com', userId: null, cardNumber: '4000000000000001', channel: 'web' })).toEqual({
      ok: false,
      error: 'event_not_available',
    });
  });

  it('o worker em execução aplica as respostas no tempo do gateway (escala de teste)', async () => {
    setPaymentGateway(createSimulatedGateway(0.01));
    const eventId = await publishedEvent(app, orgA, { capacity: 3 });
    const fast = await buy(eventId, '4000000000000001');
    const declined = await buy(eventId, '4000000000000002');
    const worker = startPaymentWorker({ intervalMs: 20 });
    try {
      await new Promise((resolve) => setTimeout(resolve, 600));
    } finally {
      await worker.stop();
    }
    expect(await statusOf(fast.id)).toBe('confirmed');
    expect(await statusOf(declined.id)).toBe('declined');
  });
});
