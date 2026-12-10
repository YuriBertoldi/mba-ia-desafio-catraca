import { pool, type DbClient } from '../db/pool.js';
import { findOwnedEvent } from '../events/repository.js';
import { findTicketByCode } from '../tickets/repository.js';

/** Mensagens de R10, texto exato, na ordem em que são avaliadas. */
export const CHECKIN_MESSAGES = {
  invalid: 'Ingresso inválido para este evento',
  eventCancelled: 'Evento cancelado',
  notConfirmed: 'Ingresso não confirmado',
  alreadyUsed: 'Ingresso já utilizado',
  allowed: 'Entrada liberada',
} as const;

export type CheckInMessage = (typeof CHECKIN_MESSAGES)[keyof typeof CHECKIN_MESSAGES];

/** Código como digitado na portaria → forma armazenada (sem espaços nas pontas, maiúsculas). */
export function normalizeTicketCode(rawCode: string): string {
  return rawCode.trim().toUpperCase();
}

/**
 * Check-in de um ingresso no evento do organizador (P-F05-1, R10).
 * Devolve `null` se o evento não existe ou é de outro organizador (R13); senão, uma das mensagens de R10,
 * avaliadas na ordem da lista. A marcação usa `UPDATE` condicional: duas tentativas simultâneas do mesmo
 * código resultam em uma `Entrada liberada` e uma `Ingresso já utilizado`.
 */
export async function checkIn(
  organizerId: string,
  eventId: string,
  rawCode: string,
  db: DbClient = pool,
): Promise<CheckInMessage | null> {
  const code = normalizeTicketCode(rawCode);
  // Se o UPDATE não marcar a linha (corrida com outro check-in ou com o cancelamento), a lista é
  // reavaliada com o estado atual, que então cai em uma das mensagens anteriores.
  for (;;) {
    const event = await findOwnedEvent(organizerId, eventId, db);
    if (!event) return null;

    const ticket = code === '' ? null : await findTicketByCode(event.id, code, db);
    if (!ticket) return CHECKIN_MESSAGES.invalid;
    if (event.status === 'cancelled') return CHECKIN_MESSAGES.eventCancelled;
    if (ticket.status !== 'confirmed') return CHECKIN_MESSAGES.notConfirmed;
    if (ticket.checkedInAt !== null) return CHECKIN_MESSAGES.alreadyUsed;

    const { rowCount } = await db.query(
      `UPDATE tickets SET checked_in_at = now()
        WHERE id = $1 AND status = 'confirmed' AND checked_in_at IS NULL
          AND EXISTS (SELECT 1 FROM events WHERE id = $2 AND status <> 'cancelled')`,
      [ticket.id, event.id],
    );
    if (rowCount === 1) return CHECKIN_MESSAGES.allowed;
  }
}
