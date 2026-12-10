# F04 — Contrato de avaliação

## Pré-requisitos
- Ambiente no ar com `npm run up`. `API=http://localhost:3000`, `KEY=catraca-partner-key-dev`.
- Helpers de F02/F03 (`login`, `FUT`, `mk`, publicar, participante novo `n.jar`).

## Itens

| ID | Verificação | Esperado |
|---|---|---|
| C-F04-01 | As três rotas sem cabeçalho: `curl -s -w ' %{http_code}' $API/api/partner/events`; `curl -s -w ' %{http_code}' -X POST $API/api/partner/events/x/purchases -H 'Content-Type: application/json' -d '{}'`; `curl -s -w ' %{http_code}' $API/api/partner/tickets/x` — e de novo com `-H 'X-Api-Key: errada'` | as seis respostas `{"error":"unauthorized"} 401` |
| C-F04-02 | Criar evento lotação 2, R$ 100,00 (rascunho); `curl -s -H "X-Api-Key: $KEY" $API/api/partner/events` | evento ausente |
| C-F04-03 | Comprar o rascunho pela API com corpo válido | `404 {"error":"event_not_available"}` |
| C-F04-04 | Publicar; listar | item `{"id":"evt_…","name":…,"startsAt":"…-03:00","priceCents":10000,"availableSeats":2}` com exatamente esses campos |
| C-F04-05 | `POST $API/api/partner/events/$ID/purchases` com `{"buyerEmail":"t2@example.com","cardNumber":"4000000000000004"}` | `202 {"ticketId":"tkt_…","code":"XXXXXXXX","status":"pending"}`; listagem passa a `availableSeats` 1 |
| C-F04-06 | Corpos inválidos: `cardNumber":"123"`, sem `buyerEmail`, `buyerEmail":"x"`, corpo `not json` — inclusive em evento inexistente (`/events/nao-existe/purchases`) | sempre `422 {"error":"invalid_request"}` (validação antes da existência) |
| C-F04-07 | Corpo válido em evento inexistente | `404 {"error":"event_not_available"}` |
| C-F04-08 | Lotar o evento (segunda compra) e comprar de novo pela API; `curl -s $BASE/` (vitrine) e `POST /events/$ID/purchase` com `n.jar` | API `409 {"error":"sold_out"}`; vitrine `Ingressos esgotados`; compra web `409` |
| C-F04-09 | `GET $API/api/partner/tickets/$T` do ingresso `…0004` logo após a compra e depois de 45 s | `{"ticketId","code","eventId","status":"pending","checkedIn":false}` → depois `"status":"declined"`; listagem volta a ter 1 vaga |
| C-F04-10 | Ingresso comprado na vitrine (cartão `…0001`): pegar o código em "Meus ingressos", achar o id com `docker compose exec -T db psql -U catraca -tAc "select id from tickets where code='<CODE>'"` e consultar pela API após 5 s | `200` com `"status":"confirmed"` e o mesmo `code` |
| C-F04-11 | `GET $API/api/partner/tickets/tkt_inexistente` | `404 {"error":"ticket_not_found"}` |
| C-F04-12 | Duas rodadas, cada uma em evento novo de lotação 5: `seq 30 \| xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/api/partner/events/$E/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' \| sort \| uniq -c` | `5 202` e `25 409` em cada rodada |
| C-F04-13 | `npm run gates` | passa; inclui `test/partner-api.test.ts` |

## Mapeamento critério → itens

| Critério | Itens |
|---|---|
| AC-F04-01 | C-F04-01 |
| AC-F04-02 | C-F04-04 |
| AC-F04-03 | C-F04-05 |
| AC-F04-04 | C-F04-06, C-F04-07, C-F04-08 |
| AC-F04-05 | C-F04-09, C-F04-11 |
| XF-06 | C-F04-02, C-F04-03, C-F04-04 |
| XF-07 | C-F04-05, C-F04-08 |
| XF-08 | C-F04-12 |
| XF-09 | C-F04-09, C-F04-10 |
| (gates) | C-F04-13 |
