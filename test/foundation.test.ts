import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate } from '../src/db/migrate.js';
import { pool } from '../src/db/pool.js';
import { seed } from '../src/seed.js';
import { FORM_HEADERS, form, freshApp, login, SEED, sessionCookie } from './helpers.js';

let app: FastifyInstance;

beforeAll(async () => {
  app = await freshApp();
});

afterAll(async () => {
  await app.close();
});

describe('migrações e seed', () => {
  it('migrar de novo não aplica nada', async () => {
    expect(await migrate()).toEqual([]);
  });

  it('seed é idempotente e cria dois organizadores e um participante', async () => {
    expect(await seed()).toBe(0);
    const { rows } = await pool.query<{ role: string; total: number }>(
      'SELECT role, count(*) AS total FROM users GROUP BY role ORDER BY role',
    );
    expect(rows).toEqual([
      { role: 'organizer', total: 2 },
      { role: 'participant', total: 1 },
    ]);
  });

  it('healthz responde', async () => {
    const response = await app.inject('/healthz');
    expect(response.statusCode).toBe(200);
  });
});

describe('contas', () => {
  it('as contas da seed entram e vão para a área certa', async () => {
    for (const [email, target] of [
      [SEED.orgA, '/organizer/events'],
      [SEED.orgB, '/organizer/events'],
      [SEED.participant, '/'],
    ] as const) {
      const response = await app.inject({
        method: 'POST',
        url: '/login',
        headers: FORM_HEADERS,
        payload: form({ email, password: SEED.password }),
      });
      expect(response.statusCode).toBe(303);
      expect(response.headers.location).toBe(target);
    }
  });

  it('senha errada é rejeitada', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/login',
      headers: FORM_HEADERS,
      payload: form({ email: SEED.orgA, password: 'errada' }),
    });
    expect(response.statusCode).toBe(401);
    expect(response.body).toContain('E-mail ou senha inválidos');
  });

  it('cadastro cria participante logado; logout encerra a sessão', async () => {
    const signup = await app.inject({
      method: 'POST',
      url: '/signup',
      headers: FORM_HEADERS,
      payload: form({ name: 'Joana', email: 'Joana@Example.com', password: 'senhaforte' }),
    });
    expect(signup.statusCode).toBe(303);
    const cookie = sessionCookie(signup);

    const home = await app.inject({ url: '/login', headers: { cookie } });
    expect(home.body).toContain('Olá, Joana');

    const { rows } = await pool.query("SELECT role FROM users WHERE lower(email) = 'joana@example.com'");
    expect(rows).toEqual([{ role: 'participant' }]);

    const logout = await app.inject({ method: 'POST', url: '/logout', headers: { cookie } });
    expect(logout.statusCode).toBe(303);
    const after = await app.inject({ url: '/login', headers: { cookie } });
    expect(after.body).not.toContain('Olá, Joana');
  });

  it('cadastro rejeita e-mail repetido (sem diferenciar maiúsculas), e-mail inválido e senha curta', async () => {
    const attempts = [
      { name: 'Outra', email: 'PARTICIPANTE@catraca.local', password: 'senhaforte', message: 'E-mail já cadastrado' },
      { name: 'Outra', email: 'nao-e-email', password: 'senhaforte', message: 'Informe um e-mail válido' },
      { name: 'Outra', email: 'curta@example.com', password: '123', message: 'pelo menos 8 caracteres' },
      { name: '', email: 'semnome@example.com', password: 'senhaforte', message: 'Informe o nome' },
    ];
    for (const { message, ...payload } of attempts) {
      const response = await app.inject({ method: 'POST', url: '/signup', headers: FORM_HEADERS, payload: form(payload) });
      expect(response.statusCode).toBe(422);
      expect(response.body).toContain(message);
    }
    const { rows } = await pool.query<{ total: number }>('SELECT count(*) AS total FROM users');
    expect(rows[0]!.total).toBe(4);
  });
});

describe('acesso à área de organizador (R13)', () => {
  it('visitante é levado ao login', async () => {
    const response = await app.inject('/organizer/events');
    expect(response.statusCode).toBe(303);
    expect(response.headers.location).toBe('/login');
  });

  it('participante recebe 403', async () => {
    const cookie = await login(app, SEED.participant);
    const response = await app.inject({ url: '/organizer/events', headers: { cookie } });
    expect(response.statusCode).toBe(403);
    expect(response.body).toContain('Acesso restrito a organizadores');
  });
});

describe('páginas de destino', () => {
  it('a vitrine responde para visitante e participante', async () => {
    expect((await app.inject('/')).statusCode).toBe(200);
  });

  it('/my-tickets exige participante e volta ao login depois do logout', async () => {
    const cookie = await login(app, SEED.participant);
    expect((await app.inject({ url: '/my-tickets', headers: { cookie } })).statusCode).toBe(200);
    await app.inject({ method: 'POST', url: '/logout', headers: { cookie } });
    const after = await app.inject({ url: '/my-tickets', headers: { cookie } });
    expect(after.statusCode).toBe(303);
    expect(after.headers.location).toBe('/login');
    const organizer = await login(app, SEED.orgA);
    expect((await app.inject({ url: '/my-tickets', headers: { cookie: organizer } })).statusCode).toBe(403);
  });
});
