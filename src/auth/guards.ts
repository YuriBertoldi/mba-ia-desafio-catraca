import type { FastifyReply, FastifyRequest } from 'fastify';
import { sendHtml } from '../lib/http.js';
import { errorPage } from '../lib/layout.js';

/** Visitante → /login; participante → 403. Organizador segue. */
export async function requireOrganizer(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!request.user) {
    await reply.redirect('/login', 303);
    return;
  }
  if (request.user.role !== 'organizer') {
    await sendHtml(reply, errorPage(request.user, 'Acesso restrito', 'Acesso restrito a organizadores'), 403);
  }
}

/** Visitante → /login; organizador → 403. Participante segue. */
export async function requireParticipant(request: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!request.user) {
    await reply.redirect('/login', 303);
    return;
  }
  if (request.user.role !== 'participant') {
    await sendHtml(reply, errorPage(request.user, 'Acesso restrito', 'Acesso restrito a participantes'), 403);
  }
}
