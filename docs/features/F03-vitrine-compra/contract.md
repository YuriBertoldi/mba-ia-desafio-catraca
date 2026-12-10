# F03 — Contrato de avaliação

## Pré-requisitos
- Ambiente no ar com `npm run up` (modo padrão, `GATEWAY_DELAY_SCALE=1`). `BASE=http://localhost:3000`.
- Helpers de F02 (`login`, `FUT`). Criar evento: `mk(){ curl -s -b a.jar -o /dev/null -w '%{redirect_url}' -X POST $BASE/organizer/events -d "name=$1&venue=Bar&startsAt=$FUT&capacity=$2&price=$3" | sed 's#.*/##; s#?.*##'; }`; publicar: `curl -s -b a.jar -o /dev/null -X POST $BASE/organizer/events/$ID/publish`.
- Participante novo: `curl -s -c n.jar -o /dev/null -X POST $BASE/signup -d "name=Nova&email=nova$RANDOM@ex.com&password=senhaforte"`.
- Compra web: `curl -s -b n.jar -o /dev/null -w '%{http_code}' -X POST $BASE/events/$ID/purchase -d cardNumber=4000000000000001`.

## Itens

| ID | Verificação | Esperado |
|---|---|---|
| C-F03-01 | Criar evento (rascunho) e `curl -s $BASE/` | nome do rascunho ausente; `GET /events/$ID` → 404 |
| C-F03-02 | Publicar e `curl -s $BASE/` | evento presente com `2 vagas disponíveis` (lotação 2) e preço |
| C-F03-03 | Compra web com cartão `…0001`, medir tempo; `GET /my-tickets` imediatamente e depois de 5 s | POST `303` em < 1 s; primeiro `pendente`, depois de ≤ 5 s `confirmado`; linha mostra nome do evento e código de 8 caracteres |
| C-F03-04 | Comprar com `…0002` em evento de lotação 1; vitrine logo após a compra; vitrine após 6 s | logo após: `Ingressos esgotados` (pendente ocupa vaga); após a recusa: status `recusado` em "Meus ingressos" e a vitrine volta a mostrar 1 vaga |
| C-F03-05 | Com o evento sem vaga, `GET /` e `POST /events/$ID/purchase` | vitrine mostra `Ingressos esgotados` no lugar da compra; POST `409` com `Ingressos esgotados` |
| C-F03-06 | Compra com `cardNumber=123`; contar ingressos de "Meus ingressos" antes e depois | `422` com `O número do cartão precisa ter 16 dígitos`; nenhum ingresso novo |
| C-F03-07 | `POST /events/$ID/purchase` sem cookie | `303` para `/login`; nenhum ingresso |
| C-F03-08 | Dois participantes compram; cada um abre "Meus ingressos" | cada um vê só o próprio ingresso |
| C-F03-09 | Evento de lotação 2 com 2 compras (pendentes ou confirmadas): editar com `capacity=1` (lotação 0 não entra aqui: já é barrada pela validação de R01 em F02) | `422` com `A lotação não pode ser menor que as vagas ocupadas`; aumentar para 3 → `303` |
| C-F03-10 | Comprar (preço R$ 100), editar preço para R$ 150, comprar de novo; `docker compose exec -T db psql -U catraca -c "select price_cents from tickets where event_id='$ID' order by created_at"` | `10000` depois `15000` |
| C-F03-11 | 30 compras web simultâneas em evento novo de lotação 5: `seq 30 \| xargs -P 30 -I{} curl -s -b n.jar -o /dev/null -w '%{http_code}\n' -X POST $BASE/events/$ID/purchase -d cardNumber=4000000000000001 \| sort \| uniq -c` (2 rodadas, eventos novos) | exatamente 5 `303` e 25 `409` em cada rodada |
| C-F03-12 | `npm run gates` | passa; inclui `test/purchase-concurrency.test.ts` (30×10) e testes do worker |

## Mapeamento critério → itens

| Critério | Itens |
|---|---|
| AC-F03-01 | C-F03-01, C-F03-02 |
| AC-F03-02 | C-F03-03 |
| AC-F03-03 | C-F03-04 |
| AC-F03-04 | C-F03-04 |
| AC-F03-05 | C-F03-05 |
| AC-F03-06 | C-F03-11, C-F03-12 |
| AC-F03-07 | C-F03-06 |
| AC-F03-08 | C-F03-03, C-F03-08 |
| AC-F03-09 | C-F03-07 |
| XF-02 | C-F03-03, C-F03-08 |
| XF-03 | C-F03-01, C-F03-02 |
| XF-04 | C-F03-09 |
| XF-05 | C-F03-10 |
