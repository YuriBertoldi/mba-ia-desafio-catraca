import type { FastifyInstance } from 'fastify';
import { requireParticipant } from '../auth/guards.js';
import type { User } from '../auth/users.js';
import { findOnSale, listOnSale, type CatracaEvent } from '../events/repository.js';
import { formatDateTime, formatMoney } from '../lib/format.js';
import { html, type SafeHtml } from '../lib/html.js';
import { field, sendHtml } from '../lib/http.js';
import { errorPage, layout } from '../lib/layout.js';
import { purchaseTicket } from './purchase.js';
import { listUserTickets } from './repository.js';
import { seatSummaries, seatSummary } from './seats.js';
import { TICKET_STATUS_LABELS } from './types.js';

export const SOLD_OUT = 'Ingressos esgotados';
export const INVALID_CARD = 'O número do cartão precisa ter 16 dígitos';

function seatsText(available: number) {
  return available === 1 ? '1 vaga disponível' : `${available} vagas disponíveis`;
}

function buyBlock(user: User | null, event: CatracaEvent, available: number, error?: string): SafeHtml {
  if (available <= 0) return html`<p class="sold-out" id="sold-out">${SOLD_OUT}</p>`;
  if (!user) return html`<p><a href="/login">Entre</a> ou <a href="/signup">crie sua conta</a> para comprar.</p>`;
  if (user.role !== 'participant') return html`<p>Compras são feitas por participantes.</p>`;
  return html`${error ? html`<p class="error" id="purchase-error">${error}</p>` : ''}
    <form method="post" action="/events/${event.id}/purchase" id="purchase-form">
      <label>Número do cartão (16 dígitos)
        <input name="cardNumber" inputmode="numeric" pattern="[0-9]{16}" maxlength="16" required placeholder="4000000000000001">
      </label>
      <button type="submit">Comprar 1 ingresso por ${formatMoney(event.priceCents)}</button>
    </form>`;
}

async function eventPage(user: User | null, event: CatracaEvent, opts: { error?: string } = {}): Promise<SafeHtml> {
  const { available } = await seatSummary(event);
  return layout({
    title: event.name,
    user,
    body: html`<h1>${event.name}</h1>
      <ul>
        <li>Início: ${formatDateTime(event.startsAt)}</li>
        <li>Local: ${event.venue}</li>
        <li>Preço: ${formatMoney(event.priceCents)}</li>
        <li id="available-seats" data-available="${available}">${seatsText(available)}</li>
      </ul>
      ${buyBlock(user, event, available, opts.error)}`,
  });
}

export async function storefrontRoutes(app: FastifyInstance): Promise<void> {
  /** Vitrine: só eventos publicados e não cancelados (R02), com vagas disponíveis (R05). */
  app.get('/', async (request, reply) => {
    const events = await listOnSale();
    const seats = await seatSummaries(events);
    return sendHtml(
      reply,
      layout({
        title: 'Vitrine',
        user: request.user,
        body: html`<h1>Eventos à venda</h1>
          ${events.length === 0
            ? html`<p>Nenhum evento à venda no momento.</p>`
            : html`<ul id="storefront">${events.map((event) => {
                const available = seats.get(event.id)?.available ?? 0;
                return html`<li data-event-id="${event.id}">
                  <h2><a href="/events/${event.id}">${event.name}</a></h2>
                  <p>${formatDateTime(event.startsAt)} · ${event.venue} · ${formatMoney(event.priceCents)}</p>
                  ${available > 0
                    ? html`<p>${seatsText(available)} · <a href="/events/${event.id}">Comprar</a></p>`
                    : html`<p class="sold-out">${SOLD_OUT}</p>`}
                </li>`;
              })}</ul>`}`,
      }),
    );
  });

  app.get<{ Params: { id: string } }>('/events/:id', async (request, reply) => {
    const event = await findOnSale(request.params.id);
    if (!event) return sendHtml(reply, errorPage(request.user, 'Evento não encontrado', 'Evento não encontrado'), 404);
    return sendHtml(reply, await eventPage(request.user, event));
  });

  app.post<{ Params: { id: string } }>(
    '/events/:id/purchase',
    { preHandler: requireParticipant },
    async (request, reply) => {
      const user = request.user!;
      const result = await purchaseTicket({
        eventId: request.params.id,
        buyerEmail: user.email,
        userId: user.id,
        cardNumber: field(request.body, 'cardNumber').replace(/\s/g, ''),
        channel: 'web',
      });
      if (result.ok) return reply.redirect('/my-tickets?ok=purchased', 303);

      const event = await findOnSale(request.params.id);
      if (result.error === 'event_not_available' || !event) {
        return sendHtml(reply, errorPage(user, 'Evento não encontrado', 'Evento não encontrado'), 404);
      }
      if (result.error === 'sold_out') return sendHtml(reply, await eventPage(user, event), 409);
      return sendHtml(reply, await eventPage(user, event, { error: INVALID_CARD }), 422);
    },
  );

  /** "Meus ingressos": evento, status e código de cada ingresso do participante (R09). */
  app.get<{ Querystring: { ok?: string } }>('/my-tickets', { preHandler: requireParticipant }, async (request, reply) => {
    const tickets = await listUserTickets(request.user!.id);
    return sendHtml(
      reply,
      layout({
        title: 'Meus ingressos',
        user: request.user,
        flash: request.query.ok === 'purchased' ? 'Compra registrada. O pagamento está sendo processado.' : null,
        body: html`<h1>Meus ingressos</h1>
          ${tickets.length === 0
            ? html`<p>Você ainda não tem ingressos.</p>`
            : html`<table id="my-tickets">
                <thead><tr><th>Evento</th><th>Início</th><th>Status</th><th>Código</th><th>Check-in</th></tr></thead>
                <tbody>${tickets.map(
                  (t) => html`<tr data-ticket-id="${t.id}">
                    <td>${t.eventName}</td>
                    <td>${formatDateTime(t.eventStartsAt)}</td>
                    <td data-status="${t.status}">${TICKET_STATUS_LABELS[t.status]}</td>
                    <td><code data-code>${t.code}</code></td>
                    <td>${t.checkedInAt ? 'realizado' : '—'}</td>
                  </tr>`,
                )}</tbody>
              </table>
              <p>Recarregue a página para ver o status atualizado.</p>`}`,
      }),
    );
  });
}
