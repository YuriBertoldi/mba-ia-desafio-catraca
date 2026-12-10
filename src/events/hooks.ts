import type pg from 'pg';
import { withTransaction } from '../db/tx.js';
import { findOwnedEvent, updateEventRow, type CatracaEvent } from './repository.js';
import type { EventInput } from './validation.js';

/** Validador de edição registrado por outras features (P-F02-5). Devolve mensagem de erro ou null. */
export type BeforeEventUpdate = (ctx: {
  client: pg.PoolClient;
  event: CatracaEvent;
  input: EventInput;
}) => Promise<string | null>;

const beforeEventUpdate: BeforeEventUpdate[] = [];

export function registerBeforeEventUpdate(validator: BeforeEventUpdate): void {
  if (!beforeEventUpdate.includes(validator)) beforeEventUpdate.push(validator);
}

export const NOT_EDITABLE_MESSAGE = 'Evento cancelado não pode ser editado';

export type UpdateResult =
  | { ok: true; event: CatracaEvent }
  | { ok: false; reason: 'not_found' }
  | { ok: false; reason: 'not_editable' | 'rejected'; message: string };

/**
 * Edita um evento do organizador em transação, com a linha do evento travada (FOR UPDATE).
 * A trava serializa a edição com compras e cancelamento do mesmo evento.
 */
export async function updateOwnedEvent(organizerId: string, eventId: string, input: EventInput): Promise<UpdateResult> {
  return withTransaction(async (client) => {
    const event = await findOwnedEvent(organizerId, eventId, client, { forUpdate: true });
    if (!event) return { ok: false, reason: 'not_found' };
    if (event.status === 'cancelled') return { ok: false, reason: 'not_editable', message: NOT_EDITABLE_MESSAGE };
    for (const validator of beforeEventUpdate) {
      const message = await validator({ client, event, input });
      if (message) return { ok: false, reason: 'rejected', message };
    }
    return { ok: true, event: await updateEventRow(client, eventId, input) };
  });
}
