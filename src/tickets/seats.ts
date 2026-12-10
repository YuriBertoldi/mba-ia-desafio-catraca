import { pool, type DbClient } from '../db/pool.js';
import type { CatracaEvent } from '../events/repository.js';

export interface SeatSummary {
  occupied: number;
  available: number;
}

/** Vagas ocupadas = pendentes + confirmados (R05). Exata quando chamada com o evento travado. */
export async function occupiedSeats(db: DbClient, eventId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    "SELECT count(*) AS n FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')",
    [eventId],
  );
  return rows[0]!.n;
}

export function toSeatSummary(event: Pick<CatracaEvent, 'capacity' | 'status'>, occupied: number): SeatSummary {
  return {
    occupied,
    available: event.status === 'cancelled' ? 0 : Math.max(event.capacity - occupied, 0),
  };
}

export async function seatSummary(
  event: Pick<CatracaEvent, 'id' | 'capacity' | 'status'>,
  db: DbClient = pool,
): Promise<SeatSummary> {
  return toSeatSummary(event, await occupiedSeats(db, event.id));
}

/** Resumo de vagas de vários eventos em uma consulta (vitrine e listagem da API). */
export async function seatSummaries(
  events: ReadonlyArray<Pick<CatracaEvent, 'id' | 'capacity' | 'status'>>,
  db: DbClient = pool,
): Promise<Map<string, SeatSummary>> {
  const result = new Map<string, SeatSummary>();
  if (events.length === 0) return result;
  const { rows } = await db.query<{ event_id: string; n: number }>(
    `SELECT event_id, count(*) AS n FROM tickets
      WHERE event_id = ANY($1) AND status IN ('pending', 'confirmed') GROUP BY event_id`,
    [events.map((e) => e.id)],
  );
  const occupied = new Map(rows.map((r) => [r.event_id, r.n]));
  for (const event of events) result.set(event.id, toSeatSummary(event, occupied.get(event.id) ?? 0));
  return result;
}
