import { describe, expect, it } from 'vitest';
import { MESSAGES, validateEventInput } from '../src/events/validation.js';

const now = new Date('2026-12-10T12:00:00-03:00');
const valid = { name: 'Show', venue: 'Bar', startsAt: '2027-01-10T21:00', capacity: '2', price: '100,00' };

describe('validateEventInput (R01)', () => {
  it('aceita um evento válido e converte o preço para centavos', () => {
    const result = validateEventInput(valid, now);
    expect(result).toEqual({
      ok: true,
      value: { name: 'Show', venue: 'Bar', startsAt: new Date('2027-01-11T00:00:00Z'), capacity: 2, priceCents: 10000 },
    });
  });

  it.each([
    [{ startsAt: '2026-12-09T21:00' }, 'startsAt', MESSAGES.startsAtPast],
    [{ startsAt: '2026-12-10T12:00' }, 'startsAt', MESSAGES.startsAtPast],
    [{ startsAt: '' }, 'startsAt', MESSAGES.startsAtInvalid],
    [{ capacity: '0' }, 'capacity', MESSAGES.capacity],
    [{ capacity: '2.5' }, 'capacity', MESSAGES.capacity],
    [{ capacity: '-1' }, 'capacity', MESSAGES.capacity],
    [{ price: '0' }, 'price', MESSAGES.price],
    [{ price: '0,00' }, 'price', MESSAGES.price],
    [{ price: 'grátis' }, 'price', MESSAGES.price],
    [{ name: '  ' }, 'name', MESSAGES.name],
    [{ venue: '' }, 'venue', MESSAGES.venue],
  ])('rejeita %o', (override, key, message) => {
    const result = validateEventInput({ ...valid, ...override }, now);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[key]).toBe(message);
  });
});
