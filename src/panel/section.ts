import { registerManagementSection } from '../events/management-sections.js';
import { formatMoney } from '../lib/format.js';
import { html } from '../lib/html.js';
import { eventPanel } from './service.js';

/** Painel na página de gestão (P-F07-1). Cada valor tem `data-metric` para leitura por scripts. */
export function registerPanelSection(): void {
  registerManagementSection({
    id: 'panel',
    order: 20,
    render: async ({ event }) => {
      const panel = await eventPanel(event);
      const metrics: Array<[string, string, string | number]> = [
        ['confirmed', 'Confirmados', panel.confirmed],
        ['pending', 'Pendentes', panel.pending],
        ['checkins', 'Check-ins', panel.checkins],
        ['available', 'Vagas disponíveis', panel.available],
        ['revenue', 'Receita', formatMoney(panel.revenueCents)],
        ['refunded', 'Estornados', panel.refunded],
      ];
      return html`<h2>Painel</h2>
        <dl id="panel">${metrics.map(
          ([key, label, value]) => html`<div><dt>${label}</dt><dd data-metric="${key}">${value}</dd></div>`,
        )}</dl>
        <p>Recarregue a página para ver os números atualizados.</p>`;
    },
  });
}
