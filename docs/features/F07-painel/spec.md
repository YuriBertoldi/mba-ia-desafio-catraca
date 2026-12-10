# F07 — Painel do evento

PRD: `AC-F07-01`, `AC-F07-02`, cross `XF-15`, `XF-16`, `XF-17`. Provê `P-F07-1`. Consome `P-F02-3`, `P-F03-1/3`, `P-F04-1`, `P-F05-1`, `P-F06-1`.

## Decisões técnicas

### Serviço (`src/panel/service.ts`)
`eventPanel(event)` com **uma** consulta agregada sobre `tickets` do evento (todos os canais, vitrine e API):

| Número | Definição (R12) | SQL |
|---|---|---|
| Confirmados | confirmados, inclusive com check-in | `count(*) FILTER (WHERE status='confirmed')` |
| Pendentes | pendentes | `count(*) FILTER (WHERE status='pending')` |
| Check-ins | confirmados com check-in | `count(*) FILTER (WHERE status='confirmed' AND checked_in_at IS NOT NULL)` |
| Vagas disponíveis | R05 | `seatSummary(event).available` (0 se cancelado) |
| Receita | soma do preço pago dos confirmados | `coalesce(sum(price_cents) FILTER (WHERE status='confirmed'),0)` |
| Estornados | estornados | `count(*) FILTER (WHERE status='refunded')` |

- Receita usa `tickets.price_cents` (preço vigente na compra, gravado por F03), nunca o preço atual do evento. Estornados, cancelados e recusados não entram na receita.
- Check-ins conta só confirmados: um ingresso estornado após check-in deixa de contar (é estornado, não confirmado).

### Interface
Seção de gestão `panel` (`src/panel/section.ts`, `order` 20) com `<dl id="panel">` e um item por número, cada valor com `data-metric`:
`<dd data-metric="confirmed">3</dd>`, `pending`, `checkins`, `available`, `revenue` (`R$ 350,00`), `refunded`. Rótulos: Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita, Estornados.

## Fora desta feature
Painel consolidado entre eventos; atualização em tempo real (recarregar basta).
