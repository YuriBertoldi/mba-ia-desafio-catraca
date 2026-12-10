# F04 — API de parceiros

PRD: `AC-F04-01` … `AC-F04-05`, cross `XF-06`, `XF-07`, `XF-08`, `XF-09`. Provê `P-F04-1`. Consome `P-F02-2`, `P-F03-1`, `P-F03-2`, `P-F03-3`. Wave W4 (paralela com F05).

## Decisões técnicas

- Plugin Fastify `src/partner/routes.ts` registrado com prefixo `/api/partner` e escopo encapsulado.
- **Autenticação**: hook `onRequest` do escopo compara `X-Api-Key` com `config.partnerApiKey` usando `timingSafeEqual` (tamanhos diferentes → inválida). Ausente/inválida → `401 {"error":"unauthorized"}`. Como `onRequest` roda antes do parse do corpo, a chave é verificada antes de qualquer validação.
- **Parse de corpo**: o escopo substitui o parser de `application/json` para não lançar erro; JSON inválido, corpo ausente ou content-type diferente viram corpo vazio e caem em `422 invalid_request`. `setErrorHandler` do escopo devolve JSON (`500 {"error":"internal_error"}`) e nunca HTML.
- **Validação da compra** (ordem do brief, depois da chave):
  1. `buyerEmail` string com formato de e-mail (`^[^\s@]+@[^\s@]+\.[^\s@]+$`) e `cardNumber` string `^\d{16}$` → senão `422 {"error":"invalid_request"}`.
  2. `purchaseTicket(...)` de F03 com `channel='partner'`, `userId=null` → `event_not_available` → `404 {"error":"event_not_available"}` (inexistente, rascunho ou cancelado); `sold_out` → `409 {"error":"sold_out"}`.
  3. Sucesso → `202 {"ticketId","code","status":"pending"}`.
- **Listagem** `GET /events` → `200 [{id, name, startsAt, priceCents, availableSeats}]` a partir de `listOnSale()` + `seatSummaries()`. `startsAt` em ISO 8601 com offset `-03:00` (`formatIsoSaoPaulo`).
- **Consulta** `GET /tickets/:ticketId` → `200 {ticketId, code, eventId, status, checkedIn}` de qualquer canal; inexistente → `404 {"error":"ticket_not_found"}`. `checkedIn = checked_in_at IS NOT NULL`.
- Não há rate limit no MVP (a rajada de 30 compras do brief precisa chegar inteira à regra de lotação).
- 404 para rota desconhecida dentro do prefixo também em JSON.

## Fora desta feature
Mudanças em vagas/compra (são de F03). Check-in e cancelamento.
