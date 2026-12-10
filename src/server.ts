import { buildApp } from './app.js';
import { config } from './config.js';
import { migrate } from './db/migrate.js';
import { closePool } from './db/pool.js';
import { seed } from './seed.js';
import { startPaymentWorker } from './tickets/payment-worker.js';

async function main(): Promise<void> {
  const applied = await migrate();
  const seeded = await seed();
  const app = await buildApp({ logger: true });
  app.log.info({ applied, seeded }, 'migrações e seed aplicadas');

  const worker = startPaymentWorker({ onError: (error) => app.log.error(error, 'falha no worker do gateway') });

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'encerrando');
    await worker.stop();
    await app.close();
    await closePool();
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  await app.listen({ host: '0.0.0.0', port: config.port });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
