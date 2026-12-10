import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { User } from '../auth/users.js';
import { formatDateTime, formatMoney } from '../lib/format.js';
import { html } from '../lib/html.js';
import { field, sendHtml } from '../lib/http.js';
import { errorPage, layout } from '../lib/layout.js';
import { updateOwnedEvent } from './hooks.js';
import { renderManagementPage, STATUS_LABELS } from './management-sections.js';
import { createEvent, findOwnedEvent, listOwnedEvents, publishEvent, type CatracaEvent } from './repository.js';
import { eventFormFields } from './sections.js';
import { validateEventInput, type RawEventForm } from './validation.js';

type IdParams = { Params: { id: string } };

function readForm(body: unknown): RawEventForm {
  return {
    name: field(body, 'name'),
    venue: field(body, 'venue'),
    startsAt: field(body, 'startsAt'),
    capacity: field(body, 'capacity'),
    price: field(body, 'price'),
  };
}

export function notFoundEvent(reply: FastifyReply, user: User | null) {
  return sendHtml(reply, errorPage(user, 'Evento não encontrado', 'Evento não encontrado'), 404);
}

/** Renderiza a página de gestão do evento com o estado da requisição (erros, resultados de ações). */
export async function sendManagementPage(
  reply: FastifyReply,
  request: FastifyRequest,
  event: CatracaEvent,
  opts: { state?: Record<string, unknown>; status?: number; flash?: string | null } = {},
) {
  const page = await renderManagementPage({
    event,
    user: request.user!,
    state: opts.state ?? {},
    flash: opts.flash ?? null,
  });
  return sendHtml(reply, page, opts.status ?? 200);
}

const FLASHES: Record<string, string> = {
  created: 'Evento criado como rascunho',
  saved: 'Alterações salvas',
  published: 'Evento publicado',
  cancelled: 'Evento cancelado',
};

function newEventPage(user: User, values: RawEventForm, errors: Record<string, string> = {}) {
  return layout({
    title: 'Novo evento',
    user,
    body: html`<h1>Novo evento</h1>
      <form method="post" action="/organizer/events" id="new-event-form">
        ${eventFormFields(values, errors)}
        <button type="submit">Criar rascunho</button>
      </form>`,
  });
}

/** Rotas do organizador para eventos. Registradas sob `/organizer`, que já exige organizador. */
export async function organizerEventRoutes(app: FastifyInstance): Promise<void> {
  app.get('/events', async (request, reply) => {
    const events = await listOwnedEvents(request.user!.id);
    return sendHtml(
      reply,
      layout({
        title: 'Seus eventos',
        user: request.user,
        body: html`<h1>Seus eventos</h1>
          <p><a href="/organizer/events/new">Criar evento</a></p>
          ${events.length === 0
            ? html`<p>Você ainda não criou eventos.</p>`
            : html`<table id="organizer-events">
                <thead><tr><th>Evento</th><th>Início</th><th>Status</th><th>Preço</th></tr></thead>
                <tbody>${events.map(
                  (e) => html`<tr data-event-id="${e.id}">
                    <td><a href="/organizer/events/${e.id}">${e.name}</a></td>
                    <td>${formatDateTime(e.startsAt)}</td>
                    <td>${STATUS_LABELS[e.status]}</td>
                    <td>${formatMoney(e.priceCents)}</td>
                  </tr>`,
                )}</tbody>
              </table>`}`,
      }),
    );
  });

  app.get('/events/new', async (request, reply) =>
    sendHtml(reply, newEventPage(request.user!, { name: '', venue: '', startsAt: '', capacity: '', price: '' })),
  );

  app.post('/events', async (request, reply) => {
    const form = readForm(request.body);
    const result = validateEventInput(form, new Date());
    if (!result.ok) return sendHtml(reply, newEventPage(request.user!, form, result.errors), 422);
    const event = await createEvent(request.user!.id, result.value);
    return reply.redirect(`/organizer/events/${event.id}?ok=created`, 303);
  });

  app.get<IdParams & { Querystring: { ok?: string } }>('/events/:id', async (request, reply) => {
    const event = await findOwnedEvent(request.user!.id, request.params.id);
    if (!event) return notFoundEvent(reply, request.user);
    return sendManagementPage(reply, request, event, { flash: FLASHES[request.query.ok ?? ''] ?? null });
  });

  app.post<IdParams>('/events/:id', async (request, reply) => {
    const organizerId = request.user!.id;
    const event = await findOwnedEvent(organizerId, request.params.id);
    if (!event) return notFoundEvent(reply, request.user);

    const form = readForm(request.body);
    const validation = validateEventInput(form, new Date());
    if (!validation.ok) {
      return sendManagementPage(reply, request, event, {
        status: 422,
        state: { editForm: form, editErrors: validation.errors },
      });
    }
    const result = await updateOwnedEvent(organizerId, event.id, validation.value);
    if (result.ok) return reply.redirect(`/organizer/events/${event.id}?ok=saved`, 303);
    if (result.reason === 'not_found') return notFoundEvent(reply, request.user);
    const current = (await findOwnedEvent(organizerId, event.id)) ?? event;
    if (result.reason === 'not_editable') {
      return sendManagementPage(reply, request, current, { status: 409, flash: result.message });
    }
    return sendManagementPage(reply, request, current, {
      status: 422,
      state: { editForm: form, editMessage: result.message },
    });
  });

  app.post<IdParams>('/events/:id/publish', async (request, reply) => {
    const organizerId = request.user!.id;
    const event = await findOwnedEvent(organizerId, request.params.id);
    if (!event) return notFoundEvent(reply, request.user);
    if (!(await publishEvent(organizerId, event.id))) {
      return sendManagementPage(reply, request, event, {
        status: 409,
        flash: event.status === 'cancelled' ? 'Evento cancelado não pode ser republicado' : 'O evento já está publicado',
      });
    }
    return reply.redirect(`/organizer/events/${event.id}?ok=published`, 303);
  });
}
