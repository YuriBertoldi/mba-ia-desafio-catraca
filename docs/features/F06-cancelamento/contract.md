# F06 — Contrato de avaliação

## Pré-requisitos
- Ambiente no ar com `npm run up` (modo padrão). `BASE=API=http://localhost:3000`, `KEY=catraca-partner-key-dev`.
- Helpers de F02–F05 (`login`, `FUT`, `mk`, publicar, `ci`).
- Compra API: `buy(){ curl -s -X POST "$API/api/partner/events/$1/purchases" -H "X-Api-Key: $KEY" -H 'Content-Type: application/json' -d "{\"buyerEmail\":\"x@example.com\",\"cardNumber\":\"$2\"}"; }`; status: `st(){ curl -s -H "X-Api-Key: $KEY" $API/api/partner/tickets/$1; }`.

## Itens

| ID | Verificação | Esperado |
|---|---|---|
| C-F06-01 | E3 publicado (lotação 5, R$ 50). `buy $E3 4000000000000003` (T5) e logo `buy $E3 4000000000000001` (T6, código C6). Esperar T6 `confirmed` (≤ 5 s). Antes de 30 s da compra de T5: `curl -s -b a.jar -o /dev/null -w '%{http_code}' -X POST $BASE/organizer/events/$E3/cancel` | `303`; gestão mostra `Evento cancelado` |
| C-F06-02 | Até 10 s depois: `st $T6`, `st $T5` | T6 `refunded`, T5 `cancelled` |
| C-F06-03 | Vitrine `curl -s $BASE/` e `curl -s -H "X-Api-Key: $KEY" $API/api/partner/events` | E3 ausente em ambos |
| C-F06-04 | `buy $E3 4000000000000001` com `-w ' %{http_code}'` | `{"error":"event_not_available"} 404` |
| C-F06-05 | Passados 45 s da compra de T5: `st $T5` | continua `cancelled` |
| C-F06-06 | `GET /organizer/events/$E3` com `a.jar`; `POST /organizer/events/$E3` com dados válidos (`capacity=10…`); `POST /organizer/events/$E3/publish`; `POST /organizer/events/$E3/cancel` de novo | página sem formulário de edição; edição rejeitada (`409`/`422` com `Evento cancelado não pode ser editado`) e dados inalterados; republicar e recancelar rejeitados; status continua cancelado |
| C-F06-07 | `ci a.jar $E3 C6` | `Evento cancelado` |
| C-F06-08 | Rascunho de A: `POST …/cancel` | rejeitado (`409` com `Só evento publicado pode ser cancelado`); continua rascunho |
| C-F06-09 | `POST /organizer/events/$E3x/cancel` com `b.jar` em evento publicado de A | `404`; evento de A continua publicado |
| C-F06-10 | `npm run gates` | passa; inclui `test/cancellation.test.ts` com resposta tardia do gateway |

## Mapeamento critério → itens

| Critério | Itens |
|---|---|
| AC-F06-01 | C-F06-01, C-F06-06, C-F06-08, C-F06-09 |
| AC-F06-02 | C-F06-06 |
| XF-12 | C-F06-01, C-F06-02, C-F06-03, C-F06-05, C-F06-10 |
| XF-13 | C-F06-02, C-F06-03, C-F06-04 |
| XF-14 | C-F06-07 |
