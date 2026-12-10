import type { FastifyInstance } from 'fastify';
import { notFoundEvent, sendManagementPage } from '../events/routes.js';
import { findOwnedEvent } from '../events/repository.js';
import { cancelEvent } from './service.js';

/** `POST /organizer/events/:id/cancel` (sob `/organizer`, que já exige organizador). */
export async function organizerCancellationRoutes(app: FastifyInstance): Promise<void> {
  app.post<{ Params: { id: string } }>('/events/:id/cancel', async (request, reply) => {
    const organizerId = request.user!.id;
    const result = await cancelEvent(organizerId, request.params.id);
    if (result.ok) return reply.redirect(`/organizer/events/${request.params.id}?ok=cancelled`, 303);
    if (result.reason === 'not_found') return notFoundEvent(reply, request.user);
    const event = await findOwnedEvent(organizerId, request.params.id);
    if (!event) return notFoundEvent(reply, request.user);
    return sendManagementPage(reply, request, event, { status: 409, flash: result.message });
  });
}
