import type { FastifyInstance } from 'fastify';
import { findOwnedEvent } from '../events/repository.js';
import { notFoundEvent, sendManagementPage } from '../events/routes.js';
import { field } from '../lib/http.js';
import type { CheckInState } from './section.js';
import { checkIn } from './service.js';

/** Rota de check-in. Registrada sob `/organizer`, que já exige organizador (R13). */
export async function organizerCheckInRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Params: { id: string } }>('/events/:id/check-in', async (request, reply) => {
    const organizerId = request.user!.id;
    const message = await checkIn(organizerId, request.params.id, field(request.body, 'code'));
    if (message === null) return notFoundEvent(reply, request.user);
    // Relê o evento para a página refletir o status atual.
    const event = await findOwnedEvent(organizerId, request.params.id);
    if (!event) return notFoundEvent(reply, request.user);
    return sendManagementPage(reply, request, event, { state: { checkinResult: message } satisfies CheckInState });
  });
}
