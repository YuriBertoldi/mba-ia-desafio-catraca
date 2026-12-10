import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/app.js';
import { pool } from '../src/db/pool.js';
import { SESSION_COOKIE } from '../src/auth/session.js';
import { seed, SEED_PASSWORD } from '../src/seed.js';

/** Apaga os dados de todas as tabelas do domínio (mantém o histórico de migrações). */
export async function resetDb(): Promise<void> {
  const { rows } = await pool.query<{ tablename: string }>(
    "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'schema_migrations'",
  );
  if (rows.length === 0) return;
  await pool.query(`TRUNCATE ${rows.map((r) => `"${r.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`);
}

export async function freshApp(): Promise<FastifyInstance> {
  await resetDb();
  await seed();
  const app = await buildApp();
  await app.ready();
  return app;
}

export const SEED = {
  orgA: 'org.a@catraca.local',
  orgB: 'org.b@catraca.local',
  participant: 'participante@catraca.local',
  password: SEED_PASSWORD,
} as const;

export function form(data: Record<string, string | number>): string {
  return new URLSearchParams(Object.entries(data).map(([k, v]): [string, string] => [k, String(v)])).toString();
}

export const FORM_HEADERS = { 'content-type': 'application/x-www-form-urlencoded' } as const;

export function sessionCookie(response: LightMyRequestResponse): string {
  const cookie = response.cookies.find((c) => c.name === SESSION_COOKIE);
  if (!cookie) throw new Error(`Sem cookie de sessão (status ${response.statusCode})`);
  return `${SESSION_COOKIE}=${cookie.value}`;
}

export async function login(app: FastifyInstance, email: string, password: string = SEED_PASSWORD): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/login',
    headers: FORM_HEADERS,
    payload: form({ email, password }),
  });
  return sessionCookie(response);
}

let signupCounter = 0;
export async function signupParticipant(app: FastifyInstance, name = 'Participante Teste'): Promise<string> {
  signupCounter++;
  const response = await app.inject({
    method: 'POST',
    url: '/signup',
    headers: FORM_HEADERS,
    payload: form({ name, email: `p${Date.now()}${signupCounter}@example.com`, password: 'senhaforte' }),
  });
  return sessionCookie(response);
}
