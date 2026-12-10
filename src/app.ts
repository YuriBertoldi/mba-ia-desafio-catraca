import Fastify, { type FastifyInstance, type FastifyPluginAsync } from 'fastify';
import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import { authRoutes } from './auth/routes.js';
import { homeRoutes } from './home.js';
import { organizerArea } from './auth/organizer-area.js';
import { findSessionUser, SESSION_COOKIE } from './auth/session.js';
import type { User } from './auth/users.js';
import { pool } from './db/pool.js';
import { sendHtml } from './lib/http.js';
import { html } from './lib/html.js';
import { errorPage, layout } from './lib/layout.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: User | null;
  }
}

export interface AppOptions {
  logger?: boolean;
}

/** Rotas da área do organizador, todas protegidas por `requireOrganizer`. */
const organizerRoutes: FastifyPluginAsync[] = [
  async (area) => {
    area.get('/events', async (request, reply) =>
      sendHtml(reply, layout({ title: 'Seus eventos', user: request.user, body: html`<h1>Seus eventos</h1>` })),
    );
  },
];

export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false });

  await app.register(cookie);
  await app.register(formbody);

  app.decorateRequest('user', null);
  app.addHook('onRequest', async (request) => {
    const token = request.cookies[SESSION_COOKIE];
    request.user = token ? await findSessionUser(token) : null;
  });

  app.get('/healthz', async () => {
    await pool.query('SELECT 1');
    return { status: 'ok' };
  });

  await app.register(authRoutes);
  await app.register(homeRoutes);
  await app.register(organizerArea(organizerRoutes), { prefix: '/organizer' });

  app.setNotFoundHandler((request, reply) =>
    sendHtml(reply, errorPage(request.user, 'Página não encontrada', 'Página não encontrada'), 404),
  );
  app.setErrorHandler((error, request, reply) => {
    request.log.error(error);
    return sendHtml(reply, errorPage(request.user, 'Erro', 'Algo deu errado. Tente novamente.'), 500);
  });

  return app;
}
