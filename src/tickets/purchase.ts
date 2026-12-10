import type pg from 'pg';
import { withTransaction } from '../db/tx.js';
import { newId, newTicketCode } from '../lib/ids.js';
import { CARD_NUMBER_PATTERN, createSimulatedGateway, type PaymentGateway } from './gateway.js';
import { occupiedSeats } from './seats.js';
import { TICKET_COLUMNS, type Channel, type Ticket } from './types.js';

export interface PurchaseRequest {
  eventId: string;
  buyerEmail: string;
  userId: string | null;
  cardNumber: string;
  channel: Channel;
}

export type PurchaseResult =
  | { ok: true; ticket: Ticket }
  | { ok: false; error: 'invalid_card' | 'event_not_available' | 'sold_out' };

let gateway: PaymentGateway = createSimulatedGateway();

/** Troca o gateway (testes). */
export function setPaymentGateway(next: PaymentGateway): void {
  gateway = next;
}

async function insertTicket(client: pg.PoolClient, req: PurchaseRequest, priceCents: number): Promise<Ticket> {
  for (let attempt = 1; ; attempt++) {
    await client.query('SAVEPOINT ticket_code');
    try {
      const { rows } = await client.query<Ticket>(
        `INSERT INTO tickets (id, event_id, user_id, buyer_email, code, channel, price_cents)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${TICKET_COLUMNS}`,
        [newId('tkt'), req.eventId, req.userId, req.buyerEmail, newTicketCode(), req.channel, priceCents],
      );
      await client.query('RELEASE SAVEPOINT ticket_code');
      return rows[0]!;
    } catch (error) {
      await client.query('ROLLBACK TO SAVEPOINT ticket_code');
      // Colisão de código (índice único): tenta outro código.
      if ((error as { code?: string }).code !== '23505' || attempt >= 5) throw error;
    }
  }
}

/**
 * Compra de um ingresso (R06, R07), pela vitrine ou pela API de parceiros.
 *
 * A linha do evento é travada com FOR UPDATE: compras, edição de lotação e cancelamento do mesmo
 * evento ficam serializados, e a contagem de vagas ocupadas feita dentro da trava é exata.
 * Por isso as vagas ocupadas nunca passam da lotação, mesmo com compras simultâneas.
 * A resposta do gateway é agendada na mesma transação e aplicada depois pelo worker: a compra
 * responde sem esperar o gateway.
 */
export async function purchaseTicket(req: PurchaseRequest): Promise<PurchaseResult> {
  if (!CARD_NUMBER_PATTERN.test(req.cardNumber)) return { ok: false, error: 'invalid_card' };

  return withTransaction(async (client) => {
    const { rows } = await client.query<{ capacity: number; price_cents: number; status: string }>(
      'SELECT capacity, price_cents, status FROM events WHERE id = $1 FOR UPDATE',
      [req.eventId],
    );
    const event = rows[0];
    if (!event || event.status !== 'published') return { ok: false, error: 'event_not_available' } as const;
    if ((await occupiedSeats(client, req.eventId)) >= event.capacity) return { ok: false, error: 'sold_out' } as const;

    const ticket = await insertTicket(client, req, event.price_cents);
    const decision = gateway.decide(req.cardNumber);
    await client.query(
      `INSERT INTO payment_attempts (ticket_id, card_last4, result, respond_at)
       VALUES ($1, $2, $3, now() + make_interval(secs => $4::double precision / 1000))`,
      [ticket.id, req.cardNumber.slice(-4), decision.result, decision.delayMs],
    );
    return { ok: true, ticket } as const;
  });
}
