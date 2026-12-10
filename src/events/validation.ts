import { parseDateTimeLocal, parseMoneyToCents } from '../lib/format.js';

export interface EventInput {
  name: string;
  venue: string;
  startsAt: Date;
  capacity: number;
  priceCents: number;
}

export interface RawEventForm {
  name: string;
  venue: string;
  startsAt: string;
  capacity: string;
  price: string;
}

export type ValidationResult = { ok: true; value: EventInput } | { ok: false; errors: Record<string, string> };

export const MESSAGES = {
  name: 'Informe o nome do evento',
  venue: 'Informe o local',
  startsAtInvalid: 'Informe a data e hora de início',
  startsAtPast: 'A data de início precisa estar no futuro',
  capacity: 'A lotação precisa ser um número inteiro maior ou igual a 1',
  price: 'O preço precisa ser maior que zero (em reais, ex.: 100,00)',
} as const;

const MAX_TEXT = 120;

/** Valida o formulário de evento (R01). Pura: `now` é injetado. */
export function validateEventInput(form: RawEventForm, now: Date): ValidationResult {
  const errors: Record<string, string> = {};

  const name = form.name.trim();
  if (!name || name.length > MAX_TEXT) errors.name = MESSAGES.name;

  const venue = form.venue.trim();
  if (!venue || venue.length > MAX_TEXT) errors.venue = MESSAGES.venue;

  const startsAt = parseDateTimeLocal(form.startsAt);
  if (!startsAt) errors.startsAt = MESSAGES.startsAtInvalid;
  else if (startsAt.getTime() <= now.getTime()) errors.startsAt = MESSAGES.startsAtPast;

  const capacityText = form.capacity.trim();
  const capacity = /^\d+$/.test(capacityText) ? Number(capacityText) : NaN;
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 1_000_000) errors.capacity = MESSAGES.capacity;

  const priceCents = parseMoneyToCents(form.price);
  if (priceCents === null || priceCents <= 0 || priceCents > 2_000_000_000) errors.price = MESSAGES.price;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { name, venue, startsAt: startsAt!, capacity, priceCents: priceCents! } };
}
