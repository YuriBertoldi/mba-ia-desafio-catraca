import type { User } from '../auth/users.js';
import { html, type SafeHtml } from '../lib/html.js';
import { layout } from '../lib/layout.js';
import type { CatracaEvent } from './repository.js';

/** Contexto entregue a cada seção da página de gestão. `state` carrega dados da requisição (erros, resultados). */
export interface ManagementContext {
  event: CatracaEvent;
  user: User;
  state: Record<string, unknown>;
}

export interface ManagementSection {
  id: string;
  order: number;
  render(ctx: ManagementContext): Promise<SafeHtml | null> | SafeHtml | null;
}

const sections: ManagementSection[] = [];

/** Registra (ou substitui, pelo id) uma seção da página de gestão (P-F02-3). */
export function registerManagementSection(section: ManagementSection): void {
  const index = sections.findIndex((s) => s.id === section.id);
  if (index >= 0) sections[index] = section;
  else sections.push(section);
  sections.sort((a, b) => a.order - b.order);
}

export const STATUS_LABELS: Record<CatracaEvent['status'], string> = {
  draft: 'Rascunho',
  published: 'Publicado',
  cancelled: 'Cancelado',
};

export async function renderManagementPage(
  ctx: ManagementContext & { flash?: string | null },
): Promise<SafeHtml> {
  const rendered: SafeHtml[] = [];
  for (const section of sections) {
    const out = await section.render(ctx);
    if (out) rendered.push(html`<section id="section-${section.id}">${out}</section>`);
  }
  return layout({
    title: `Gestão · ${ctx.event.name}`,
    user: ctx.user,
    flash: ctx.flash ?? null,
    body: html`<p><a href="/organizer/events">← Seus eventos</a></p>
      <h1>${ctx.event.name}</h1>
      ${rendered}`,
  });
}
