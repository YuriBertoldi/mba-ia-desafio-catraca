import type { FastifyInstance } from 'fastify';
import { requireParticipant } from './auth/guards.js';
import { html } from './lib/html.js';
import { sendHtml } from './lib/http.js';
import { layout } from './lib/layout.js';

/**
 * Páginas de destino do participante criadas em F01 para que o login e o logout tenham para onde ir.
 * F03 substitui o conteúdo (vitrine e "Meus ingressos").
 */
export async function homeRoutes(app: FastifyInstance): Promise<void> {
  app.get('/', async (request, reply) =>
    sendHtml(
      reply,
      layout({ title: 'Vitrine', user: request.user, body: html`<h1>Eventos à venda</h1><p>Nenhum evento à venda no momento.</p>` }),
    ),
  );

  app.get('/my-tickets', { preHandler: requireParticipant }, async (request, reply) =>
    sendHtml(
      reply,
      layout({ title: 'Meus ingressos', user: request.user, body: html`<h1>Meus ingressos</h1><p>Você ainda não tem ingressos.</p>` }),
    ),
  );
}
