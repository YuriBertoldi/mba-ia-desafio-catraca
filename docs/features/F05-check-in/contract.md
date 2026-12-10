# F05 — Contrato de avaliação

## Pré-requisitos
- Ambiente no ar com `npm run up`. `BASE=http://localhost:3000`.
- Helpers de F02/F03 (`login`, `FUT`, `mk`, publicar, participante novo `n.jar`).
- Check-in: `ci(){ curl -s -b $1 -X POST $BASE/organizer/events/$2/check-in --data-urlencode "code=$3" | grep -o '<p id="checkin-result">[^<]*' | sed 's/.*>//'; }`.
- Para obter códigos: "Meus ingressos" do participante, ou `docker compose exec -T db psql -U catraca -tAc "select code,status from tickets where event_id='$ID'"`.

## Itens

| ID | Verificação | Esperado |
|---|---|---|
| C-F05-01 | Evento E publicado de A, lotação 3. Participante compra com `…0001`, espera 5 s (confirmado, código C1). `ci a.jar $E C1` | `Entrada liberada` |
| C-F05-02 | `ci a.jar $E C1` de novo | `Ingresso já utilizado` |
| C-F05-03 | Compra com `…0004` (pendente, código C2); `ci a.jar $E C2` | `Ingresso não confirmado` |
| C-F05-04 | Compra com `…0002`, espera 6 s (recusado, C3); `ci a.jar $E C3` | `Ingresso não confirmado` |
| C-F05-05 | `ci a.jar $E ZZZZZZZZ` | `Ingresso inválido para este evento` |
| C-F05-06 | Outro evento E' de A com ingresso confirmado C4; `ci a.jar $E C4` | `Ingresso inválido para este evento` |
| C-F05-07 | Ingresso confirmado ainda não usado (C5): `ci a.jar $E " $(echo $C5 \| tr A-Z a-z) "` (minúsculas e espaços nas pontas) | `Entrada liberada` |
| C-F05-08 | A página de gestão `GET /organizer/events/$E` com `a.jar` contém o formulário de check-in (`name="code"`) | presente |
| C-F05-09 | `POST /organizer/events/$E/check-in` com `b.jar` (outro organizador) usando um código válido de E; depois `ci a.jar $E` com esse código | B recebe `404` sem dados do evento; para A o ingresso continua liberável (`Entrada liberada`) |
| C-F05-10 | Evento cancelado com ingresso que estava confirmado — preparado com `docker compose exec -T db psql -U catraca -c "update events set status='cancelled' where id='$E2'; update tickets set status='refunded' where event_id='$E2' and status='confirmed'"`; `ci a.jar $E2 <código>`; e código de outro evento em E2 | `Evento cancelado`; código de outro evento → `Ingresso inválido para este evento` (ordem da lista) |
| C-F05-11 | `npm run gates` | passa; inclui `test/checkin*.test.ts` com o teste de check-ins simultâneos |

## Mapeamento critério → itens

| Critério | Itens |
|---|---|
| AC-F05-01 | C-F05-01, C-F05-02, C-F05-03, C-F05-05, C-F05-10 |
| AC-F05-02 | C-F05-07, C-F05-11 |
| XF-10 | C-F05-06, C-F05-08, C-F05-09 |
| XF-11 | C-F05-01, C-F05-02, C-F05-03, C-F05-04 |
