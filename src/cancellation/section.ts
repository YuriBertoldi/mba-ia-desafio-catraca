import { registerManagementSection } from '../events/management-sections.js';
import { formatDateTime } from '../lib/format.js';
import { html } from '../lib/html.js';

/** Seção de cancelamento na página de gestão (P-F06-1). */
export function registerCancellationSection(): void {
  registerManagementSection({
    id: 'cancel',
    order: 90,
    render: ({ event }) => {
      if (event.status === 'cancelled') {
        return html`<h2>Cancelamento</h2>
          <p id="cancelled-notice">Evento cancelado${event.cancelledAt ? ` em ${formatDateTime(event.cancelledAt)}` : ''}. O cancelamento é irreversível.</p>`;
      }
      if (event.status !== 'published') return null;
      return html`<h2>Cancelamento</h2>
        <p>Cancelar tira o evento da vitrine e da API, estorna os ingressos confirmados e cancela os pendentes. Não pode ser desfeito.</p>
        <form method="post" action="/organizer/events/${event.id}/cancel" id="cancel-form"
          onsubmit="return confirm('Cancelar o evento? Esta ação é irreversível.')">
          <button type="submit">Cancelar evento</button>
        </form>`;
    },
  });
}
