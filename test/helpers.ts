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

/** "YYYY-MM-DDTHH:MM" (fuso do produto) daqui a `days` dias, às 21:00. Negativo = passado. */
export function localDate(days: number): string {
  const d = new Date(Date.now() + days * 86_400_000 - 3 * 3_600_000);
  return `${d.toISOString().slice(0, 10)}T21:00`;
}

export interface EventFormData {
  name?: string;
  venue?: string;
  startsAt?: string;
  capacity?: number | string;
  price?: string;
}

/** Cria um evento (rascunho) como o organizador do cookie e devolve o id. */
export async function createEventAs(app: FastifyInstance, cookie: string, data: EventFormData = {}): Promise<string> {
  const response = await app.inject({
    method: 'POST',
    url: '/organizer/events',
    headers: { ...FORM_HEADERS, cookie },
    payload: form({
      name: data.name ?? 'Jazz no Porão',
      venue: data.venue ?? 'Bar do Zé',
      startsAt: data.startsAt ?? localDate(30),
      capacity: data.capacity ?? 2,
      price: data.price ?? '100,00',
    }),
  });
  if (response.statusCode !== 303) throw new Error(`Criação falhou: ${response.statusCode} ${response.body}`);
  const match = /\/organizer\/events\/(evt_[a-z2-7]+)/.exec(response.headers.location as string);
  return match![1]!;
}

export async function publishAs(app: FastifyInstance, cookie: string, eventId: string): Promise<void> {
  const response = await app.inject({ method: 'POST', url: `/organizer/events/${eventId}/publish`, headers: { cookie } });
  if (response.statusCode !== 303) throw new Error(`Publicação falhou: ${response.statusCode}`);
}

/** Cria e publica um evento; devolve o id. */
export async function publishedEvent(app: FastifyInstance, cookie: string, data: EventFormData = {}): Promise<string> {
  const id = await createEventAs(app, cookie, data);
  await publishAs(app, cookie, id);
  return id;
}

export async function editAs(app: FastifyInstance, cookie: string, eventId: string, data: Required<EventFormData>) {
  return app.inject({
    method: 'POST',
    url: `/organizer/events/${eventId}`,
    headers: { ...FORM_HEADERS, cookie },
    payload: form(data),
  });
}

/** Compra pela vitrine como o participante do cookie. */
export async function buyOnStorefront(app: FastifyInstance, cookie: string, eventId: string, cardNumber = '4000000000000001') {
  return app.inject({
    method: 'POST',
    url: `/events/${eventId}/purchase`,
    headers: { ...FORM_HEADERS, cookie },
    payload: form({ cardNumber }),
  });
}
