function numberFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`Variável ${name} inválida: ${raw}`);
  }
  return value;
}

/** Configuração lida do ambiente. Os padrões são o modo padrão do produto (gateway simulado). */
export const config = {
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://catraca:catraca@localhost:5432/catraca',
  port: numberFromEnv('PORT', 3000),
  partnerApiKey: process.env.PARTNER_API_KEY ?? 'catraca-partner-key-dev',
  gatewayDelayScale: numberFromEnv('GATEWAY_DELAY_SCALE', 1),
};
