import { withTransaction } from '../db/tx.js';
import { findOwnedEvent } from '../events/repository.js';

export const ONLY_PUBLISHED_MESSAGE = 'Só evento publicado pode ser cancelado';

export type CancelResult =
  | { ok: true; refunded: number; cancelled: number }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'invalid_state'; message: string };

/**
 * Cancela um evento publicado do organizador (R11). Irreversível.
 *
 * Trava a linha do evento (a mesma trava da compra e da edição), marca o evento como cancelado e,
 * na mesma transação, passa confirmados → `refunded` e pendentes → `cancelled`. Uma compra concorrente
 * espera a trava e, depois dela, vê o evento cancelado (`event_not_available`). Respostas do gateway que
 * cheguem depois não mudam esses ingressos: o worker só aplica resultado a ingresso `pending`.
 */
export async function cancelEvent(organizerId: string, eventId: string): Promise<CancelResult> {
  return withTransaction(async (client) => {
    const event = await findOwnedEvent(organizerId, eventId, client, { forUpdate: true });
    if (!event) return { ok: false, reason: 'not_found' } as const;
    if (event.status !== 'published') {
      return { ok: false, reason: 'invalid_state', message: ONLY_PUBLISHED_MESSAGE } as const;
    }
    await client.query(
      "UPDATE events SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = $1",
      [event.id],
    );
    const refunded = await client.query(
      "UPDATE tickets SET status = 'refunded', updated_at = now() WHERE event_id = $1 AND status = 'confirmed'",
      [event.id],
    );
    const cancelled = await client.query(
      "UPDATE tickets SET status = 'cancelled', updated_at = now() WHERE event_id = $1 AND status = 'pending'",
      [event.id],
    );
    return { ok: true, refunded: refunded.rowCount ?? 0, cancelled: cancelled.rowCount ?? 0 } as const;
  });
}
