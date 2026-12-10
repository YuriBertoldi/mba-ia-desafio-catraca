import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { freshApp } from './helpers.js';

let app: FastifyInstance;

beforeAll(async () => {
  app = await freshApp();
});

afterAll(async () => {
  await app.close();
});

const PARTNER_ROUTES = [
  { method: 'GET', url: '/api/partner/events' },
  { method: 'POST', url: '/api/partner/events/x/purchases', payload: {} },
  { method: 'GET', url: '/api/partner/tickets/x' },
] as const;

describe('autenticação da API de parceiros (AC-F04-01)', () => {
  it.each([
    ['sem X-Api-Key', {}],
    ['com chave errada', { 'x-api-key': 'errada' }],
  ])('as três rotas respondem 401 unauthorized %s', async (_label, headers) => {
    for (const route of PARTNER_ROUTES) {
      const response = await app.inject({ ...route, headers });
      expect({ url: route.url, status: response.statusCode }).toEqual({ url: route.url, status: 401 });
      expect(response.headers['content-type']).toContain('application/json');
      expect(response.json()).toEqual({ error: 'unauthorized' });
    }
  });
});
