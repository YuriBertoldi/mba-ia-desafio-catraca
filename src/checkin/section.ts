import { registerManagementSection, type ManagementContext } from '../events/management-sections.js';
import { html } from '../lib/html.js';

/** Estado da requisição usado pela seção: mensagem de R10 do check-in recém-feito. */
export interface CheckInState {
  checkinResult?: string;
}

function checkInSection({ event, state }: ManagementContext) {
  const { checkinResult } = state as CheckInState;
  return html`<h2>Check-in</h2>
    <form method="post" action="/organizer/events/${event.id}/check-in" id="checkin-form">
      <label>Código do ingresso <input name="code" autocomplete="off" required maxlength="32" autofocus></label>
      <button type="submit">Validar entrada</button>
    </form>
    ${checkinResult ? html`<p id="checkin-result">${checkinResult}</p>` : ''}`;
}

/** Seção de check-in da página de gestão (P-F05-1). Disponível em qualquer status do evento (R10). */
export function registerCheckInSection(): void {
  registerManagementSection({ id: 'checkin', order: 30, render: checkInSection });
}
