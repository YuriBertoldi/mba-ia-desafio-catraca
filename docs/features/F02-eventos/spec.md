# F02 — Eventos do organizador

PRD: `AC-F02-01` … `AC-F02-07`, cross `XF-01`. Provê `P-F02-1` … `P-F02-5`. Consome `P-F01-3`, `P-F01-4`, `P-F01-5`.

## Decisões técnicas

### Modelo (`002_events.sql`)
`events(id text pk, organizer_id fk users, name, venue, starts_at timestamptz, capacity int check (capacity >= 1), price_cents int check (price_cents > 0), status text check in ('draft','published','cancelled') default 'draft', published_at, cancelled_at, created_at, updated_at)`. Índice em `(organizer_id)` e em `(status)`.

O valor `cancelled` já existe no CHECK desde F02 para que features da mesma wave possam ler o status sem depender da migração de F06; só F06 escreve esse valor.

### Validação (`src/events/validation.ts`)
Função pura `validateEventInput(form, now)` → `{ok, value}` ou `{ok:false, errors}`:
- `name` e `venue`: obrigatórios, até 120 caracteres.
- `startsAt`: `datetime-local` (`YYYY-MM-DDTHH:MM`), interpretado em UTC−03:00; precisa ser **posterior a agora** (R01) — na criação e na edição.
- `capacity`: inteiro ≥ 1 (R01).
- `price`: reais (`100`, `100,00`, `1.234,56`) > 0 → centavos (R01).

### Repositório (`src/events/repository.ts`)
- `createEvent(organizerId, input)` → status `draft` (R02).
- `listOwnedEvents(organizerId)`, `findOwnedEvent(organizerId, id)` → `null` se o evento é de outro organizador (R13).
- `listOnSale()` → `status = 'published'` (cancelado e rascunho ficam de fora) ordenado por `starts_at` (R02).
- `findOnSale(id)`.
- `updateEvent(client, id, input)` e `publishEvent(organizerId, id)` (só de `draft`).

### Gancho de edição (`P-F02-5`)
`updateOwnedEvent(organizerId, id, input)` abre transação, trava o evento (`SELECT … FOR UPDATE`), executa os validadores registrados em `beforeEventUpdate` (lista em `src/events/hooks.ts`; cada um recebe `{client, event, input}` e devolve mensagem de erro ou `null`) e só então grava. Evento que não está em `draft` ou `published` não é editável (`Evento cancelado não pode ser editado` — mensagem usada por F06).

### Rotas (prefixo `/organizer`, guarda `requireOrganizer`)
| Rota | Efeito |
|---|---|
| `GET /organizer/events` | lista os eventos do organizador logado (nome, data, status, link para gestão) |
| `GET /organizer/events/new` | formulário |
| `POST /organizer/events` | cria → 303 para `/organizer/events/:id`; inválido → 422 com mensagens |
| `GET /organizer/events/:id` | página de gestão (R04); evento de outro dono ou inexistente → 404 `Evento não encontrado`, sem nenhum dado |
| `POST /organizer/events/:id` | edita → 303; inválido → 422 com mensagens e o painel de seções |
| `POST /organizer/events/:id/publish` | publica rascunho → 303 |

### Página de gestão (`src/events/management-sections.ts`)
Registro de seções `{id, order, render(ctx)}` com `ctx = {event, user, flash, client?}`; `render` é assíncrono e devolve HTML. F02 registra `details` (status, dados), `edit` (formulário, oculto se cancelado) e `publish` (botão, só em rascunho). Mensagens de ação aparecem em `<div id="flash">`.

## Fora desta feature
Vagas, compras, check-in, cancelamento, painel.
