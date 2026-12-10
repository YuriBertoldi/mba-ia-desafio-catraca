# F02 — Contrato de avaliação

## Pré-requisitos
- Ambiente no ar com `npm run up`. `BASE=http://localhost:3000`.
- Sessões via cookie jar do curl: `login(){ curl -s -c $1 -o /dev/null -X POST $BASE/login -d "email=$2&password=catraca123"; }`; `login a.jar org.a@catraca.local`, `login b.jar org.b@catraca.local`, `login p.jar participante@catraca.local`.
- Datas: `FUT=$(date -d '+30 days' +%Y-%m-%dT21:00)` (macOS: `date -v+30d +%Y-%m-%dT21:00`); `PAST=$(date -d 'yesterday' +%Y-%m-%dT21:00)`.

## Itens

| ID | Verificação | Esperado |
|---|---|---|
| C-F02-01 | `curl -s -b a.jar -o /dev/null -w '%{http_code} %{redirect_url}' -X POST $BASE/organizer/events -d "name=E1&venue=Bar&startsAt=$FUT&capacity=2&price=100,00"` | `303` para `/organizer/events/evt_…`; a página de gestão mostra status `Rascunho` |
| C-F02-02 | Mesmo POST com `startsAt=$PAST` | `422` com `A data de início precisa estar no futuro`; o evento não aparece na lista |
| C-F02-03 | POST com `capacity=0`, com `price=0`, sem `name` | `422` com mensagem para cada campo |
| C-F02-04 | `GET` da URL de gestão (com `a.jar`) | `200` com nome, local, data, lotação, preço, formulário de edição e botão Publicar |
| C-F02-05 | `POST /organizer/events/<id>/publish` com `a.jar`; `GET` da gestão | `303`; status `Publicado`; botão Publicar some |
| C-F02-06 | Editar com `startsAt=$PAST` | `422` com a mensagem de data no futuro; dados não mudam |
| C-F02-07 | Editar sem vendas: `capacity=3&price=150,00` | `303`; gestão mostra lotação 3 e `R$ 150,00` |
| C-F02-08 | `GET /organizer/events` com `b.jar` | lista não contém o evento de A |
| C-F02-09 | `GET` da URL de gestão do evento de A com `b.jar`; `POST` de edição e de publicação com `b.jar` | `404` com `Evento não encontrado` e nenhum dado do evento (nome, local, números); edições `404` e o evento não muda |
| C-F02-10 | `GET /organizer/events` sem cookie e com `p.jar` | `303` → `/login`; `403` |
| C-F02-11 | `npm run gates` | passa; inclui os testes `test/events*.test.ts` |

## Mapeamento critério → itens

| Critério | Itens |
|---|---|
| AC-F02-01 | C-F02-01, C-F02-03 |
| AC-F02-02 | C-F02-02, C-F02-06 |
| AC-F02-03 | C-F02-01, C-F02-05 |
| AC-F02-04 | C-F02-04, C-F02-05 |
| AC-F02-05 | C-F02-08 |
| AC-F02-06 | C-F02-09 |
| AC-F02-07 | C-F02-07 |
| XF-01 | C-F02-01 (org A da seed opera a área), C-F02-10 |
| (gates) | C-F02-11 |
