# F04 — Plano

1. `src/partner/routes.ts`: escopo com hook de chave, parser tolerante e handler de erro JSON.
2. `GET /api/partner/events` (listagem com `availableSeats`, `startsAt` com offset).
3. `POST /api/partner/events/:eventId/purchases` com validação na ordem do brief.
4. `GET /api/partner/tickets/:ticketId`.
5. Registro em `app.ts`; `formatIsoSaoPaulo` em `src/lib/format.ts` se ainda não existir.
6. Testes `test/partner-api.test.ts`: 401 nas três rotas (sem chave e chave errada), contrato de campos, ordem dos erros (422 antes de 404 antes de 409), rascunho fora da lista, compra pela API ocupa vaga vista pela vitrine, ticket da vitrine consultável, 30 compras simultâneas × 2 eventos → 5×202 + 25×409.
7. Gates verdes.
