import { formatDateTime, formatMoney, toDateTimeLocal } from '../lib/format.js';
import { html } from '../lib/html.js';
import { registerManagementSection, STATUS_LABELS, type ManagementContext } from './management-sections.js';
import type { RawEventForm } from './validation.js';

function centsToInput(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
}

export function eventFormFields(values: RawEventForm, errors: Record<string, string> = {}) {
  const err = (key: string) => (errors[key] ? html`<span class="error" data-error="${key}">${errors[key]}</span>` : '');
  return html`
    <label>Nome <input name="name" value="${values.name}" required maxlength="120"> ${err('name')}</label>
    <label>Data e hora de início <input name="startsAt" type="datetime-local" value="${values.startsAt}" required> ${err('startsAt')}</label>
    <label>Local <input name="venue" value="${values.venue}" required maxlength="120"> ${err('venue')}</label>
    <label>Lotação <input name="capacity" type="number" min="1" step="1" value="${values.capacity}" required> ${err('capacity')}</label>
    <label>Preço (R$) <input name="price" inputmode="decimal" value="${values.price}" placeholder="100,00" required> ${err('price')}</label>`;
}

function detailsSection({ event }: ManagementContext) {
  return html`<h2>Dados do evento</h2>
    <p>Status: <strong id="event-status" data-status="${event.status}">${STATUS_LABELS[event.status]}</strong></p>
    <ul>
      <li>Início: ${formatDateTime(event.startsAt)}</li>
      <li>Local: ${event.venue}</li>
      <li>Lotação: <span id="event-capacity">${event.capacity}</span></li>
      <li>Preço: <span id="event-price">${formatMoney(event.priceCents)}</span></li>
    </ul>`;
}

function editSection({ event, state }: ManagementContext) {
  if (event.status === 'cancelled') {
    return html`<h2>Editar</h2><p>Este evento foi cancelado e não pode ser editado.</p>`;
  }
  const values = (state.editForm as RawEventForm | undefined) ?? {
    name: event.name,
    venue: event.venue,
    startsAt: toDateTimeLocal(event.startsAt),
    capacity: String(event.capacity),
    price: centsToInput(event.priceCents),
  };
  const errors = (state.editErrors as Record<string, string> | undefined) ?? {};
  const message = state.editMessage as string | undefined;
  return html`<h2>Editar</h2>
    ${message ? html`<p class="error" id="edit-error">${message}</p>` : ''}
    <form method="post" action="/organizer/events/${event.id}" id="edit-form">
      ${eventFormFields(values, errors)}
      <button type="submit">Salvar alterações</button>
    </form>`;
}

function publishSection({ event }: ManagementContext) {
  if (event.status !== 'draft') return null;
  return html`<h2>Publicação</h2>
    <p>O evento está em rascunho: não aparece na vitrine nem na API de parceiros.</p>
    <form method="post" action="/organizer/events/${event.id}/publish"><button type="submit">Publicar</button></form>`;
}

export function registerEventSections(): void {
  registerManagementSection({ id: 'details', order: 10, render: detailsSection });
  registerManagementSection({ id: 'edit', order: 50, render: editSection });
  registerManagementSection({ id: 'publish', order: 60, render: publishSection });
}
