# F07 — Contrato de avaliação

## Pré-requisitos
- Ambiente no ar com `npm run up` (modo padrão). `BASE=API=http://localhost:3000`, `KEY=catraca-partner-key-dev`.
- Helpers de F02–F06 (`login`, `FUT`, `mk`, publicar, `ci`, `buy`, `st`, participante novo `n.jar`).
- Ler o painel: `panel(){ curl -s -b a.jar $BASE/organizer/events/$1 | grep -o 'data-metric="[a-z]*">[^<]*' | sed 's/data-metric="//;s/">/=/'; }`.

## Itens

| ID | Verificação | Esperado |
|---|---|---|
| C-F07-01 | E1 publicado (lotação 2, R$ 100). Compra web `…0001` (C1, confirma) e API `…0004` (T2, pendente); `panel $E1` | `confirmed=1 pending=1 checkins=0 available=0 revenue=R$ 100,00 refunded=0` |
| C-F07-02 | Após 45 s (T2 `declined`): compra API `…0001` (T3); aguardar confirmação; editar `price=150,00&capacity=3`; compra API `…0001` (T4); aguardar; `panel $E1` | `confirmed=3 pending=0 checkins=0 available=0 revenue=R$ 350,00 refunded=0` |
| C-F07-03 | `ci a.jar $E1 C1`; `panel $E1` | `Entrada liberada`; `checkins=1`, `confirmed=3` |
| C-F07-04 | Código de T3 (ingresso da API): `st $T3` para pegar `code`; `ci a.jar $E1 <code>`; `panel $E1`; `st $T3` | `Entrada liberada`; `checkins=2`; API mostra `"checkedIn":true` |
| C-F07-05 | E3 (lotação 5, R$ 50): `buy …0003` (T5), `buy …0001` (T6); esperar T6 confirmado; cancelar; esperar 10 s; `panel $E3`; de novo após 45 s | `confirmed=0 pending=0 checkins=0 available=0 revenue=R$ 0,00 refunded=1` nas duas leituras |
| C-F07-06 | E4 (lotação 5, R$ 10): rajada de 30 compras API (`…0001`); após 10 s `panel $E4` | `confirmed=5 available=0 revenue=R$ 50,00` |
| C-F07-07 | `GET /organizer/events/$E1` com `b.jar` | `404`, nenhum número do painel |
| C-F07-08 | `npm run gates` | passa; inclui `test/panel.test.ts` |

## Mapeamento critério → itens

| Critério | Itens |
|---|---|
| AC-F07-01 | C-F07-01, C-F07-02, C-F07-03, C-F07-05, C-F07-06, C-F07-08 |
| AC-F07-02 | C-F07-02, C-F07-05 |
| XF-15 | C-F07-04 |
| XF-16 | C-F07-01, C-F07-02, C-F07-06 |
| XF-17 | C-F07-05 |
| (acesso) | C-F07-07 |
