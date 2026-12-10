import { pool, type DbClient } from '../db/pool.js';
import { TICKET_COLUMNS, type Ticket, type TicketStatus } from './types.js';

export interface UserTicketRow {
  id: string;
  code: string;
  status: TicketStatus;
  checkedInAt: Date | null;
  eventName: string;
  eventStartsAt: Date;
  priceCents: number;
}

/** Ingressos comprados pelo participante na vitrine (R09). */
export async function listUserTickets(userId: string, db: DbClient = pool): Promise<UserTicketRow[]> {
  const { rows } = await db.query<UserTicketRow>(
    `SELECT t.id, t.code, t.status, t.checked_in_at AS "checkedInAt", t.price_cents AS "priceCents",
            e.name AS "eventName", e.starts_at AS "eventStartsAt"
       FROM tickets t JOIN events e ON e.id = t.event_id
      WHERE t.user_id = $1
      ORDER BY t.created_at DESC, t.id`,
    [userId],
  );
  return rows;
}

export async function findTicketById(ticketId: string, db: DbClient = pool): Promise<Ticket | null> {
  const { rows } = await db.query<Ticket>(`SELECT ${TICKET_COLUMNS} FROM tickets WHERE id = $1`, [ticketId]);
  return rows[0] ?? null;
}

export async function findTicketByCode(eventId: string, code: string, db: DbClient = pool): Promise<Ticket | null> {
  const { rows } = await db.query<Ticket>(
    `SELECT ${TICKET_COLUMNS} FROM tickets WHERE event_id = $1 AND code = $2`,
    [eventId, code],
  );
  return rows[0] ?? null;
}
