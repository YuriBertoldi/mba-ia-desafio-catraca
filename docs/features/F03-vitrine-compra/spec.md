# F03 — Vitrine, compra e gateway simulado

PRD: `AC-F03-01` … `AC-F03-09`, cross `XF-02`, `XF-03`, `XF-04`, `XF-05`. Provê `P-F03-1` … `P-F03-6`. Consome `P-F01-3/4/5`, `P-F02-1/2/5`.

## Decisões técnicas

### Modelo (`003_tickets.sql`)
- `tickets(id text pk, event_id fk events, user_id fk users null, buyer_email, code text unique, channel check in ('web','partner'), status check in ('pending','confirmed','declined','cancelled','refunded') default 'pending', price_cents int, checked_in_at timestamptz null, created_at, updated_at)`. Índice `(event_id, status)`.
- `payment_attempts(id bigserial, ticket_id fk unique, card_last4, result check in ('approved','declined'), respond_at timestamptz, processed_at timestamptz null)`. Índice parcial em `respond_at WHERE processed_at IS NULL`.
- `price_cents` do ingresso é copiado do evento **no momento da compra** (R03: mudança de preço só vale para compras posteriores).
- `checked_in_at` já existe aqui para que F05 e F07 (mesma ou posteriores waves) leiam/escrevam sem migração própria.

### Vagas (`src/tickets/seats.ts`) — R05
`occupiedSeats(client, eventId)` = `count(*) WHERE status IN ('pending','confirmed')`. `seatSummary(event)` → `{occupied, available}` com `available = event.status === 'cancelled' ? 0 : max(capacity - occupied, 0)`. `seatSummaries(eventIds)` em uma consulta para a vitrine.

### Compra (`src/tickets/purchase.ts`) — R06, R07
`purchaseTicket({eventId, buyerEmail, userId, cardNumber, channel})`:
1. `cardNumber` precisa casar `^\d{16}$` → senão `invalid_card` (sem tocar no banco).
2. Transação: `SELECT * FROM events WHERE id = $1 FOR UPDATE`.
3. Inexistente ou `status <> 'published'` → `event_not_available`.
4. `occupiedSeats >= capacity` → `sold_out`.
5. `INSERT tickets (pending, price_cents = events.price_cents, code)` e `INSERT payment_attempts` com a decisão do gateway.
6. Commit e retorno imediato (não espera o gateway).

A trava da linha do evento serializa compras, edição de lotação e cancelamento do mesmo evento; por isso as vagas ocupadas nunca passam da lotação, nem com compras simultâneas. Prova: teste com 30 compras simultâneas em 10 eventos de lotação 5 (pool com 20 conexões).

Código do ingresso: 8 caracteres do alfabeto sem ambíguos; colisão no índice único → nova tentativa (até 5).

### Gateway simulado (`src/tickets/gateway.ts`) — R08
Interface `PaymentGateway.decide(cardNumber) → {result, delayMs}`. Simulado: final `0001` aprovado 2–5 s (sorteado em 2,0–4,5 s, para que, somado ao intervalo de 100 ms do worker, o ingresso esteja confirmado em até 5 s da compra); `0002` recusado 2–5 s; `0003` aprovado 30–40 s; `0004` recusado 30–40 s; outro final recusado 2–5 s. Atraso sorteado uniformemente × `GATEWAY_DELAY_SCALE`.

### Worker (`src/tickets/payment-worker.ts`)
Laço a cada 100 ms: em transação, `SELECT … FROM payment_attempts WHERE processed_at IS NULL AND respond_at <= now() FOR UPDATE SKIP LOCKED LIMIT 50`; para cada uma, `UPDATE tickets SET status = ('confirmed'|'declined') WHERE id = $1 AND status = 'pending'` e `processed_at = now()`. A condição `status = 'pending'` faz a resposta tardia não alterar ingresso cancelado/estornado (R11, usado por F06). Recusa libera a vaga porque `declined` não conta como ocupada. `start()`/`stop()` para o servidor e para testes; `runOnce()` para testes determinísticos.

### Interface
| Rota | Efeito |
|---|---|
| `GET /` | vitrine: eventos à venda (nome, data, local, preço, vagas disponíveis). Sem vaga → `Ingressos esgotados` no lugar do botão |
| `GET /events/:id` | página do evento à venda; rascunho/cancelado → 404. Com vaga e participante logado: formulário com número do cartão. Visitante: link para entrar |
| `POST /events/:id/purchase` | `requireParticipant`; `cardNumber` → sucesso 303 para `/my-tickets`; `sold_out` → 409 com `Ingressos esgotados`; cartão inválido → 422 `O número do cartão precisa ter 16 dígitos`; evento indisponível → 404 |
| `GET /my-tickets` | `requireParticipant`; tabela evento, data, status (rótulo pt-BR), código, check-in; só ingressos com `user_id` do usuário |

Rótulos: `pending` pendente, `confirmed` confirmado, `declined` recusado, `cancelled` cancelado, `refunded` estornado.

### Regra de lotação mínima (R03) no gancho de F02
Validador registrado em `beforeEventUpdate`: se `input.capacity < occupiedSeats(client, event.id)` → `A lotação não pode ser menor que as vagas ocupadas (N)`. Roda dentro da transação com o evento travado.

## Fora desta feature
API de parceiros, check-in, cancelamento, painel.
