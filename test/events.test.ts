import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../src/db/pool.js';
import {
  createEventAs,
  editAs,
  FORM_HEADERS,
  form,
  freshApp,
  localDate,
  login,
  publishAs,
  SEED,
} from './helpers.js';

let app: FastifyInstance;
let orgA: string;
let orgB: string;
let participant: string;

beforeAll(async () => {
  app = await freshApp();
  orgA = await login(app, SEED.orgA);
  orgB = await login(app, SEED.orgB);
  participant = await login(app, SEED.participant);
});

afterAll(async () => {
  await app.close();
});

const page = (cookie: string, id: string) => app.inject({ url: `/organizer/events/${id}`, headers: { cookie } });

describe('criação (R01, R02)', () => {
  it('cria como rascunho e redireciona para a página de gestão com URL própria (R04)', async () => {
    const id = await createEventAs(app, orgA, { name: 'E1', capacity: 2, price: '100,00' });
    const response = await page(orgA, id);
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('data-status="draft"');
    expect(response.body).toContain('Rascunho');
    expect(response.body).toContain('R$ 100,00');
    expect(response.body).toContain('id="edit-form"');
    expect(response.body).toContain(`/organizer/events/${id}/publish`);
  });

  it('rejeita data no passado e campos inválidos, sem criar evento', async () => {
    const before = await pool.query('SELECT count(*)::int AS n FROM events');
    for (const [payload, message] of [
      [{ startsAt: localDate(-1) }, 'A data de início precisa estar no futuro'],
      [{ capacity: 0 }, 'A lotação precisa ser'],
      [{ price: '0' }, 'O preço precisa ser maior que zero'],
      [{ name: '' }, 'Informe o nome do evento'],
    ] as const) {
      const response = await app.inject({
        method: 'POST',
        url: '/organizer/events',
        headers: { ...FORM_HEADERS, cookie: orgA },
        payload: form(Object.assign({ name: 'X', venue: 'Bar', startsAt: localDate(10), capacity: 2, price: '10' }, payload)),
      });
      expect(response.statusCode).toBe(422);
      expect(response.body).toContain(message);
    }
    const after = await pool.query('SELECT count(*)::int AS n FROM events');
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });
});

describe('publicação e edição', () => {
  it('publica rascunho; publicar de novo é rejeitado', async () => {
    const id = await createEventAs(app, orgA);
    await publishAs(app, orgA, id);
    const response = await page(orgA, id);
    expect(response.body).toContain('data-status="published"');
    expect(response.body).not.toContain(`/organizer/events/${id}/publish`);
    const again = await app.inject({ method: 'POST', url: `/organizer/events/${id}/publish`, headers: { cookie: orgA } });
    expect(again.statusCode).toBe(409);
  });

  it('edição rejeita data no passado e aceita aumentar lotação e mudar preço (R01, R03)', async () => {
    const id = await createEventAs(app, orgA, { capacity: 2, price: '100,00' });
    const past = await editAs(app, orgA, id, { name: 'E', venue: 'Bar', startsAt: localDate(-1), capacity: 2, price: '100,00' });
    expect(past.statusCode).toBe(422);
    expect(past.body).toContain('A data de início precisa estar no futuro');

    const ok = await editAs(app, orgA, id, { name: 'E', venue: 'Bar', startsAt: localDate(20), capacity: 3, price: '150,00' });
    expect(ok.statusCode).toBe(303);
    const { rows } = await pool.query('SELECT capacity, price_cents FROM events WHERE id = $1', [id]);
    expect(rows[0]).toEqual({ capacity: 3, price_cents: 15000 });
  });
});

describe('escopo por organizador (R13)', () => {
  it('a lista mostra só os eventos do organizador logado', async () => {
    const idA = await createEventAs(app, orgA, { name: 'Evento secreto do A' });
    const listB = await app.inject({ url: '/organizer/events', headers: { cookie: orgB } });
    expect(listB.statusCode).toBe(200);
    expect(listB.body).not.toContain(idA);
    expect(listB.body).not.toContain('Evento secreto do A');
    const listA = await app.inject({ url: '/organizer/events', headers: { cookie: orgA } });
    expect(listA.body).toContain('Evento secreto do A');
  });

  it('URL direta de evento de outro organizador responde 404 sem dados, e B não edita nem publica', async () => {
    const idA = await createEventAs(app, orgA, { name: 'Show Privado', venue: 'Porão Secreto', capacity: 7 });
    const response = await page(orgB, idA);
    expect(response.statusCode).toBe(404);
    expect(response.body).toContain('Evento não encontrado');
    expect(response.body).not.toContain('Show Privado');
    expect(response.body).not.toContain('Porão Secreto');

    const edit = await editAs(app, orgB, idA, { name: 'Hack', venue: 'X', startsAt: localDate(5), capacity: 1, price: '1' });
    expect(edit.statusCode).toBe(404);
    const publish = await app.inject({ method: 'POST', url: `/organizer/events/${idA}/publish`, headers: { cookie: orgB } });
    expect(publish.statusCode).toBe(404);
    const { rows } = await pool.query('SELECT name, status FROM events WHERE id = $1', [idA]);
    expect(rows[0]).toEqual({ name: 'Show Privado', status: 'draft' });
  });

  it('participante e visitante não acessam a página de gestão', async () => {
    const idA = await createEventAs(app, orgA);
    expect((await page(participant, idA)).statusCode).toBe(403);
    const visitor = await app.inject(`/organizer/events/${idA}`);
    expect(visitor.statusCode).toBe(303);
    expect(visitor.headers.location).toBe('/login');
  });
});
