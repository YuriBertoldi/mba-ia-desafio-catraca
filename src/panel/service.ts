import { pool, type DbClient } from '../db/pool.js';
import type { CatracaEvent } from '../events/repository.js';
import { toSeatSummary } from '../tickets/seats.js';

export interface EventPanel {
  confirmed: number;
  pending: number;
  checkins: number;
  available: number;
  revenueCents: number;
  refunded: number;
}

/**
 * Painel do evento (R12), sobre todos os ingressos do evento — vitrine e API.
 * Receita usa `tickets.price_cents`, o preço vigente no momento de cada compra (R03).
 * Check-ins conta só confirmados: estornado após check-in deixa de contar.
 */
export async function eventPanel(
  event: Pick<CatracaEvent, 'id' | 'capacity' | 'status'>,
  db: DbClient = pool,
): Promise<EventPanel> {
  const { rows } = await db.query<{
    confirmed: number;
    pending: number;
    checkins: number;
    revenue: number;
    refunded: number;
  }>(
    `SELECT count(*) FILTER (WHERE status = 'confirmed') AS confirmed,
            count(*) FILTER (WHERE status = 'pending') AS pending,
            count(*) FILTER (WHERE status = 'confirmed' AND checked_in_at IS NOT NULL) AS checkins,
            coalesce(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0) AS revenue,
            count(*) FILTER (WHERE status = 'refunded') AS refunded
       FROM tickets WHERE event_id = $1`,
    [event.id],
  );
  const row = rows[0]!;
  return {
    confirmed: row.confirmed,
    pending: row.pending,
    checkins: row.checkins,
    available: toSeatSummary(event, row.confirmed + row.pending).available,
    revenueCents: Number(row.revenue),
    refunded: row.refunded,
  };
}
