import Fastify, { type FastifyInstance, type FastifyPluginAsync } from 'fastify';
import cookie from '@fastify/cookie';
import formbody from '@fastify/formbody';
import { authRoutes } from './auth/routes.js';
import { storefrontRoutes } from './tickets/storefront-routes.js';
import { registerCapacityRule } from './tickets/capacity-rule.js';
import { organizerArea } from './auth/organizer-area.js';
import { findSessionUser, SESSION_COOKIE } from './auth/session.js';
import type { User } from './auth/users.js';
import { pool } from './db/pool.js';
import { sendHtml } from './lib/http.js';
import { errorPage } from './lib/layout.js';
import { organizerEventRoutes } from './events/routes.js';
import { registerEventSections } from './events/sections.js';
import { partnerRoutes } from './partner/routes.js';
import { organizerCheckInRoutes } from './checkin/routes.js';
import { registerCheckInSection } from './checkin/section.js';
import { organizerCancellationRoutes } from './cancellation/routes.js';
import { registerCancellationSection } from './cancellation/section.js';
import { registerPanelSection } from './panel/section.js';

declare module 'fastify' {
  interface FastifyRequest {
    user: User | null;
  }
}

export interface AppOptions {
  logger?: boolean;
}

/** Rotas da área do organizador, todas protegidas por `requireOrganizer`. */
const organizerRoutes: FastifyPluginAsync[] = [organizerEventRoutes, organizerCheckInRoutes, organizerCancellationRoutes];

export async function buildApp(options: AppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? false });
  registerEventSections();
  registerCheckInSection();
  registerCancellationSection();
  registerPanelSection();
  registerCapacityRule();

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
  await app.register(storefrontRoutes);
  await app.register(organizerArea(organizerRoutes), { prefix: '/organizer' });
  await app.register(partnerRoutes, { prefix: '/api/partner' });

  app.setNotFoundHandler((request, reply) =>
    sendHtml(reply, errorPage(request.user, 'Página não encontrada', 'Página não encontrada'), 404),
  );
  app.setErrorHandler((error, request, reply) => {
    request.log.error(error);
    return sendHtml(reply, errorPage(request.user, 'Erro', 'Algo deu errado. Tente novamente.'), 500);
  });

  return app;
}
