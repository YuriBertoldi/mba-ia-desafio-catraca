import { withTransaction } from '../db/tx.js';

/**
 * Aplica as respostas vencidas do gateway (R08). Só muda ingresso ainda `pending`: resposta que
 * chegue depois do cancelamento do evento não altera `cancelled`/`refunded` (R11).
 * Devolve quantas respostas foram processadas.
 */
export async function processDuePayments(limit = 100): Promise<number> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<{ id: string; ticket_id: string; result: 'approved' | 'declined' }>(
      `SELECT id, ticket_id, result FROM payment_attempts
        WHERE processed_at IS NULL AND respond_at <= now()
        ORDER BY respond_at
        LIMIT $1
        FOR UPDATE SKIP LOCKED`,
      [limit],
    );
    for (const attempt of rows) {
      await client.query(
        `UPDATE tickets SET status = $2, updated_at = now() WHERE id = $1 AND status = 'pending'`,
        [attempt.ticket_id, attempt.result === 'approved' ? 'confirmed' : 'declined'],
      );
      await client.query('UPDATE payment_attempts SET processed_at = now() WHERE id = $1', [attempt.id]);
    }
    return rows.length;
  });
}

export interface PaymentWorker {
  stop(): Promise<void>;
}

/** Laço do worker: processa respostas vencidas a cada `intervalMs`, sem sobreposição. */
export function startPaymentWorker(opts: { intervalMs?: number; onError?: (error: unknown) => void } = {}): PaymentWorker {
  const intervalMs = opts.intervalMs ?? 100;
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> = Promise.resolve();

  const tick = () => {
    running = (async () => {
      try {
        while (!stopped && (await processDuePayments()) > 0) {
          // continua enquanto houver lote cheio de respostas vencidas
        }
      } catch (error) {
        opts.onError?.(error);
      }
      if (!stopped) timer = setTimeout(tick, intervalMs);
    })();
  };
  tick();

  return {
    async stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      await running;
    },
  };
}
