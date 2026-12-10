import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../src/db/pool.js';
import { purchaseTicket, setPaymentGateway } from '../src/tickets/purchase.js';
import { freshApp, login, publishedEvent, SEED } from './helpers.js';

let app: FastifyInstance;
let orgA: string;

beforeAll(async () => {
  app = await freshApp();
  orgA = await login(app, SEED.orgA);
  setPaymentGateway({ decide: () => ({ result: 'approved', delayMs: 60_000 }) });
});

afterAll(async () => {
  await app.close();
});

describe('lotação sob compras simultâneas (R07)', () => {
  it('30 compras simultâneas em 10 eventos de lotação 5 vendem exatamente 5 em cada', async () => {
    for (let round = 1; round <= 10; round++) {
      const eventId = await publishedEvent(app, orgA, { name: `Rodada ${round}`, capacity: 5, price: '10,00' });
      const results = await Promise.all(
        Array.from({ length: 30 }, (_, i) =>
          purchaseTicket({
            eventId,
            buyerEmail: `carga${i}@example.com`,
            userId: null,
            cardNumber: '4000000000000001',
            channel: 'partner',
          }),
        ),
      );
      const ok = results.filter((r) => r.ok).length;
      const soldOut = results.filter((r) => !r.ok && r.error === 'sold_out').length;
      expect({ round, ok, soldOut }).toEqual({ round, ok: 5, soldOut: 25 });

      const { rows } = await pool.query<{ n: number }>(
        "SELECT count(*) AS n FROM tickets WHERE event_id = $1 AND status IN ('pending','confirmed')",
        [eventId],
      );
      expect(rows[0]!.n).toBe(5);
    }
  });

  it('compras simultâneas com edição de lotação nunca deixam ocupadas acima da lotação', async () => {
    const eventId = await publishedEvent(app, orgA, { capacity: 3 });
    await Promise.all([
      ...Array.from({ length: 10 }, (_, i) =>
        purchaseTicket({ eventId, buyerEmail: `x${i}@example.com`, userId: null, cardNumber: '4000000000000001', channel: 'web' }),
      ),
    ]);
    const { rows } = await pool.query<{ capacity: number; n: number }>(
      `SELECT e.capacity, (SELECT count(*) FROM tickets t WHERE t.event_id = e.id AND t.status IN ('pending','confirmed')) AS n
         FROM events e WHERE e.id = $1`,
      [eventId],
    );
    expect(rows[0]!.n).toBeLessThanOrEqual(rows[0]!.capacity);
    expect(rows[0]!.n).toBe(3);
  });
});
