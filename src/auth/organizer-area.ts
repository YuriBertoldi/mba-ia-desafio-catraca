import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireOrganizer } from './guards.js';

/**
 * Área do organizador (prefixo `/organizer`). Toda rota registrada aqui passa por `requireOrganizer`
 * (R13): visitante → /login, participante → 403. As features registram suas rotas via `routes`.
 */
export function organizerArea(routes: FastifyPluginAsync[]): FastifyPluginAsync {
  return async (app: FastifyInstance) => {
    app.addHook('preHandler', requireOrganizer);
    for (const register of routes) await app.register(register);
  };
}
