import { pool, type DbClient } from '../db/pool.js';
import { newId } from '../lib/ids.js';
import type { EventInput } from './validation.js';

export type EventStatus = 'draft' | 'published' | 'cancelled';

export interface CatracaEvent {
  id: string;
  organizerId: string;
  name: string;
  venue: string;
  startsAt: Date;
  capacity: number;
  priceCents: number;
  status: EventStatus;
  publishedAt: Date | null;
  cancelledAt: Date | null;
}

const COLUMNS = `id, organizer_id AS "organizerId", name, venue, starts_at AS "startsAt", capacity,
  price_cents AS "priceCents", status, published_at AS "publishedAt", cancelled_at AS "cancelledAt"`;

export async function createEvent(organizerId: string, input: EventInput, db: DbClient = pool): Promise<CatracaEvent> {
  const { rows } = await db.query<CatracaEvent>(
    `INSERT INTO events (id, organizer_id, name, venue, starts_at, capacity, price_cents)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${COLUMNS}`,
    [newId('evt'), organizerId, input.name, input.venue, input.startsAt, input.capacity, input.priceCents],
  );
  return rows[0]!;
}

export async function listOwnedEvents(organizerId: string, db: DbClient = pool): Promise<CatracaEvent[]> {
  const { rows } = await db.query<CatracaEvent>(
    `SELECT ${COLUMNS} FROM events WHERE organizer_id = $1 ORDER BY starts_at, created_at`,
    [organizerId],
  );
  return rows;
}

/** Evento do organizador, ou `null` se não existe ou é de outro organizador (R13). */
export async function findOwnedEvent(
  organizerId: string,
  eventId: string,
  db: DbClient = pool,
  opts: { forUpdate?: boolean } = {},
): Promise<CatracaEvent | null> {
  const { rows } = await db.query<CatracaEvent>(
    `SELECT ${COLUMNS} FROM events WHERE id = $1 AND organizer_id = $2${opts.forUpdate ? ' FOR UPDATE' : ''}`,
    [eventId, organizerId],
  );
  return rows[0] ?? null;
}

export async function findEventById(eventId: string, db: DbClient = pool): Promise<CatracaEvent | null> {
  const { rows } = await db.query<CatracaEvent>(`SELECT ${COLUMNS} FROM events WHERE id = $1`, [eventId]);
  return rows[0] ?? null;
}

/** Eventos à venda: publicados e não cancelados (R02). */
export async function listOnSale(db: DbClient = pool): Promise<CatracaEvent[]> {
  const { rows } = await db.query<CatracaEvent>(
    `SELECT ${COLUMNS} FROM events WHERE status = 'published' ORDER BY starts_at, created_at`,
  );
  return rows;
}

export async function findOnSale(eventId: string, db: DbClient = pool): Promise<CatracaEvent | null> {
  const { rows } = await db.query<CatracaEvent>(
    `SELECT ${COLUMNS} FROM events WHERE id = $1 AND status = 'published'`,
    [eventId],
  );
  return rows[0] ?? null;
}

export async function updateEventRow(db: DbClient, eventId: string, input: EventInput): Promise<CatracaEvent> {
  const { rows } = await db.query<CatracaEvent>(
    `UPDATE events SET name = $2, venue = $3, starts_at = $4, capacity = $5, price_cents = $6, updated_at = now()
      WHERE id = $1 RETURNING ${COLUMNS}`,
    [eventId, input.name, input.venue, input.startsAt, input.capacity, input.priceCents],
  );
  return rows[0]!;
}

/** Publica um rascunho do organizador. `false` se não é dele ou não está em rascunho. */
export async function publishEvent(organizerId: string, eventId: string, db: DbClient = pool): Promise<boolean> {
  const { rowCount } = await db.query(
    `UPDATE events SET status = 'published', published_at = now(), updated_at = now()
      WHERE id = $1 AND organizer_id = $2 AND status = 'draft'`,
    [eventId, organizerId],
  );
  return rowCount === 1;
}
