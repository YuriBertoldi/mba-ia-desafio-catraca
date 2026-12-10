#!/usr/bin/env bash
# Fluxo do avaliador (passos 2–16 do brief) automatizado com curl, contra um ambiente já no ar.
# Uso: npm run up && bash scripts/evaluator-flow.sh
# Variáveis: WEB (padrão http://localhost:3000), API (padrão $WEB), KEY (padrão catraca-partner-key-dev).
# Sai com código 0 só se todas as verificações passarem. Leva ~2 minutos (espera os cartões lentos).
set -uo pipefail

WEB=${WEB:-http://localhost:3000}
API=${API:-$WEB}
KEY=${KEY:-catraca-partner-key-dev}
PASS_SEED=catraca123
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

FAILS=0
ok()   { printf '  \033[32mOK\033[0m   %s\n' "$1"; }
fail() { printf '  \033[31mFALHA\033[0m %s\n' "$1"; FAILS=$((FAILS + 1)); }
check() { if [ "$2" = "$3" ]; then ok "$1 ($3)"; else fail "$1: esperado [$3], obtido [$2]"; fi; }
contains() { if grep -qF -- "$3" <<<"$2"; then ok "$1"; else fail "$1: não encontrou [$3]"; fi; }
absent()   { if grep -qF -- "$3" <<<"$2"; then fail "$1: encontrou [$3]"; else ok "$1"; fi; }
step() { printf '\n\033[1m%s\033[0m\n' "$1"; }
now() { date +%s; }

date_in_days() { # dias → YYYY-MM-DDT21:00 (GNU date ou BSD date)
  date -d "+$1 days" +%Y-%m-%dT21:00 2>/dev/null || date -v"$( [ "$1" -ge 0 ] && echo + )$1"d +%Y-%m-%dT21:00
}
login() { curl -s -c "$TMP/$1.jar" -o /dev/null -X POST "$WEB/login" --data-urlencode "email=$2" --data-urlencode "password=$PASS_SEED"; }
web() { local jar=$1; shift; curl -s -b "$TMP/$jar.jar" -c "$TMP/$jar.jar" "$@"; }
create_event() { # jar nome lotação preço dias → id
  web "$1" -o /dev/null -w '%{redirect_url}' -X POST "$WEB/organizer/events" \
    --data-urlencode "name=$2" --data-urlencode "venue=Bar do Teste" --data-urlencode "startsAt=$(date_in_days "$5")" \
    --data-urlencode "capacity=$3" --data-urlencode "price=$4" | sed -E 's#.*/organizer/events/([^?]+).*#\1#'
}
publish() { web "$1" -o /dev/null -X POST "$WEB/organizer/events/$2/publish"; }
api_list() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/events"; }
api_buy() { # evento cartão → "corpo status"
  curl -s -w ' %{http_code}' -X POST "$API/api/partner/events/$1/purchases" -H "X-Api-Key: $KEY" \
    -H 'Content-Type: application/json' -d "{\"buyerEmail\":\"flow$RANDOM@example.com\",\"cardNumber\":\"$2\"}"
}
api_ticket() { curl -s -H "X-Api-Key: $KEY" "$API/api/partner/tickets/$1"; }
json() { node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const v=JSON.parse(s.trim().replace(/ \d{3}$/,""));const r=new Function("v","return "+process.argv[1])(v);console.log(r===undefined?"":r)})' "$1"; }
event_in_list() { api_list | json "JSON.stringify((v.find(e=>e.id==='$1')||null))"; }
status_of() { api_ticket "$1" | json 'v.status'; }
wait_status() { # ticket status segundos
  local end=$(( $(now) + $3 )) s
  while [ "$(now)" -le "$end" ]; do s=$(status_of "$1"); [ "$s" = "$2" ] && { echo "$s"; return; }; sleep 0.5; done
  status_of "$1"
}
checkin() { web "$1" -X POST "$WEB/organizer/events/$2/check-in" --data-urlencode "code=$3" | grep -o '<p id="checkin-result">[^<]*' | sed 's/.*>//'; }
panel() { web "$1" "$WEB/organizer/events/$2" | grep -o 'data-metric="[a-z]*">[^<]*' | sed 's/data-metric="//;s/">/=/' | tr '\n' ' ' | sed 's/ $//'; }

step "Contas da seed"
login A org.a@catraca.local; login B org.b@catraca.local; login P participante@catraca.local
check "organizador A entra" "$(web A -o /dev/null -w '%{http_code}' "$WEB/organizer/events")" 200

step "2. E1 em rascunho fora da vitrine e da API"
E1=$(create_event A "Jazz no Porão $RANDOM" 2 "100,00" 31)
absent "vitrine sem E1" "$(curl -s "$WEB/")" "$E1"
check "API sem E1" "$(event_in_list "$E1")" "null"

step "3. Data de ontem é rejeitada"
check "criação com data de ontem" "$(web A -o /dev/null -w '%{http_code}' -X POST "$WEB/organizer/events" --data-urlencode 'name=Ontem' --data-urlencode 'venue=Bar' --data-urlencode "startsAt=$(date_in_days -1)" --data-urlencode 'capacity=2' --data-urlencode 'price=10')" 422

step "4. Publicar E1"
publish A "$E1"
contains "vitrine com E1" "$(curl -s "$WEB/")" "$E1"
check "API: E1 availableSeats/priceCents" "$(event_in_list "$E1" | json '`${v.availableSeats}/${v.priceCents}`')" "2/10000"

step "5. Participante novo compra na vitrine (cartão 0001)"
curl -s -c "$TMP/N.jar" -o /dev/null -X POST "$WEB/signup" --data-urlencode 'name=Nova Pessoa' --data-urlencode "email=nova$RANDOM$RANDOM@example.com" --data-urlencode 'password=senhaforte'
check "compra web" "$(web N -o /dev/null -w '%{http_code}' -X POST "$WEB/events/$E1/purchase" -d cardNumber=4000000000000001)" 303
contains "Meus ingressos: pendente" "$(web N "$WEB/my-tickets")" 'data-status="pending"'
C1=""; end=$(( $(now) + 5 ))
while [ "$(now)" -le "$end" ]; do
  page=$(web N "$WEB/my-tickets")
  if grep -q 'data-status="confirmed"' <<<"$page"; then C1=$(grep -o '<code data-code>[A-Z0-9]*' <<<"$page" | sed 's/.*>//' | head -1); break; fi
  sleep 0.5
done
if [ -n "$C1" ]; then ok "confirmado em até 5 s (C1=$C1)"; else fail "não confirmou em 5 s"; fi

step "6. Compra pela API com cartão 0004"
T6_START=$(now)
R=$(api_buy "$E1" 4000000000000004)
check "API 202 pending" "$(json '`${v.status}`' <<<"$R") ${R##* }" "pending 202"
T2=$(json 'v.ticketId' <<<"$R"); C2=$(json 'v.code' <<<"$R")
check "E1 availableSeats" "$(event_in_list "$E1" | json 'v.availableSeats')" 0

step "7. Esgotado (antes de 30 s)"
R=$(api_buy "$E1" 4000000000000001)
check "API sold_out" "$R" '{"error":"sold_out"} 409'
contains "vitrine: Ingressos esgotados (participante)" "$(web N "$WEB/events/$E1")" "Ingressos esgotados"
check "ainda dentro de 30 s do passo 6" "$(( $(now) - T6_START < 30 ))" 1

step "8. Após 45 s, T2 recusado e vaga liberada"
sleep $(( 45 - ($(now) - T6_START) > 0 ? 45 - ($(now) - T6_START) : 0 ))
check "T2" "$(status_of "$T2")" declined
check "E1 availableSeats" "$(event_in_list "$E1" | json 'v.availableSeats')" 1
T3=$(api_buy "$E1" 4000000000000001 | json 'v.ticketId')
check "T3 confirmado em até 5 s" "$(wait_status "$T3" confirmed 5)" confirmed

step "9. Lotação e preço"
edit() { web A -o /dev/null -w '%{http_code}' -X POST "$WEB/organizer/events/$E1" --data-urlencode 'name=Jazz no Porão' --data-urlencode 'venue=Bar do Teste' --data-urlencode "startsAt=$(date_in_days 31)" --data-urlencode "capacity=$1" --data-urlencode "price=$2"; }
check "reduzir lotação para 1" "$(edit 1 '100,00')" 422
check "preço 150 e lotação 3" "$(edit 3 '150,00')" 303
T4=$(api_buy "$E1" 4000000000000001 | json 'v.ticketId')
check "T4 confirmado" "$(wait_status "$T4" confirmed 6)" confirmed
check "painel E1" "$(panel A "$E1")" "confirmed=3 pending=0 checkins=0 available=0 revenue=R\$ 350,00 refunded=0"

step "10. Check-in"
check "C1" "$(checkin A "$E1" "$C1")" "Entrada liberada"
check "C1 de novo" "$(checkin A "$E1" "$C1")" "Ingresso já utilizado"
check "C2" "$(checkin A "$E1" "$C2")" "Ingresso não confirmado"
check "ZZZZZZZZ" "$(checkin A "$E1" ZZZZZZZZ)" "Ingresso inválido para este evento"
check "painel E1 check-ins" "$(panel A "$E1" | grep -o 'checkins=[0-9]*')" "checkins=1"
E1_NAME=$(web A "$WEB/organizer/events/$E1" | grep -o '<h1>[^<]*' | head -1 | sed 's/<h1>//')

step "11. Isolamento entre organizadores e papéis"
absent "lista de B sem E1" "$(web B "$WEB/organizer/events")" "$E1"
PAGE_B=$(web B -w '\n%{http_code}' "$WEB/organizer/events/$E1")
check "B na URL de E1" "$(tail -1 <<<"$PAGE_B")" 404
absent "B não vê o nome de E1" "$PAGE_B" "$E1_NAME"
absent "B não vê o painel" "$PAGE_B" 'data-metric'
E2=$(create_event B "Evento do B $RANDOM" 1 "20,00" 32); publish B "$E2"
E2_API=$(event_in_list "$E2" | json 'v.id')
check "E2 na API" "$E2_API" "$E2"
C3=$(api_buy "$E2" 4000000000000001 | json 'v.code')
PAGE_P=$(web P -w '\n%{http_code}' "$WEB/organizer/events/$E1")
check "participante na URL de E1" "$(tail -1 <<<"$PAGE_P")" 403
absent "participante não vê E1" "$PAGE_P" "$E1_NAME"
PAGE_V=$(curl -s -L "$WEB/organizer/events/$E1")
absent "visitante não vê E1" "$PAGE_V" "$E1_NAME"
check "C3 (evento de B) no check-in de E1" "$(checkin A "$E1" "$C3")" "Ingresso inválido para este evento"

step "12–14. Cancelamento"
E3=$(create_event A "Cancelável $RANDOM" 5 "50,00" 33); publish A "$E3"
T5_START=$(now)
T5=$(api_buy "$E3" 4000000000000003 | json 'v.ticketId')
R6=$(api_buy "$E3" 4000000000000001); T6=$(json 'v.ticketId' <<<"$R6"); C6=$(json 'v.code' <<<"$R6")
check "T6 confirmado" "$(wait_status "$T6" confirmed 6)" confirmed
check "cancelar E3 antes de 30 s" "$(( $(now) - T5_START < 30 ))" 1
check "cancelar E3" "$(web A -o /dev/null -w '%{http_code}' -X POST "$WEB/organizer/events/$E3/cancel")" 303
absent "vitrine sem E3" "$(curl -s "$WEB/")" "$E3"
check "API sem E3" "$(event_in_list "$E3")" "null"
check "compra em E3" "$(api_buy "$E3" 4000000000000001)" '{"error":"event_not_available"} 404'
check "T6 estornado em até 10 s" "$(wait_status "$T6" refunded 10)" refunded
check "T5 cancelado em até 10 s" "$(wait_status "$T5" cancelled 10)" cancelled
absent "gestão de E3 sem formulário de edição" "$(web A "$WEB/organizer/events/$E3")" 'id="edit-form"'
sleep $(( 45 - ($(now) - T5_START) > 0 ? 45 - ($(now) - T5_START) : 0 ))
check "T5 após 45 s" "$(status_of "$T5")" cancelled
check "C6 no check-in de E3" "$(checkin A "$E3" "$C6")" "Evento cancelado"
check "painel E3" "$(panel A "$E3")" "confirmed=0 pending=0 checkins=0 available=0 revenue=R\$ 0,00 refunded=1"

step "15. Rajadas de 30 compras simultâneas"
for name in E4 E5; do
  E=$(create_event A "Rajada $name $RANDOM" 5 "10,00" 34); publish A "$E"
  OUT=$(seq 30 | xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/api/partner/events/$E/purchases" \
    -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' | sort | uniq -c | awk '{print $1"x"$2}' | tr '\n' ' ' | sed 's/ $//')
  check "$name: respostas" "$OUT" "5x202 25x409"
  sleep 6
  check "$name: painel" "$(panel A "$E" | grep -o 'confirmed=[0-9]*\|available=[0-9]*' | tr '\n' ' ' | sed 's/ $//')" "confirmed=5 available=0"
done

step "16. Autenticação e erros da API"
for KEYARG in "" "X-Api-Key: errada"; do
  H=(); [ -n "$KEYARG" ] && H=(-H "$KEYARG")
  check "GET events ${KEYARG:-sem chave}" "$(curl -s -w ' %{http_code}' "${H[@]}" "$API/api/partner/events")" '{"error":"unauthorized"} 401'
  check "POST purchases ${KEYARG:-sem chave}" "$(curl -s -w ' %{http_code}' "${H[@]}" -X POST -H 'Content-Type: application/json' -d '{}' "$API/api/partner/events/$E1/purchases")" '{"error":"unauthorized"} 401'
  check "GET ticket ${KEYARG:-sem chave}" "$(curl -s -w ' %{http_code}' "${H[@]}" "$API/api/partner/tickets/$T3")" '{"error":"unauthorized"} 401'
done
check "cartão 123" "$(curl -s -w ' %{http_code}' -X POST "$API/api/partner/events/$E1/purchases" -H "X-Api-Key: $KEY" -H 'Content-Type: application/json' -d '{"buyerEmail":"a@example.com","cardNumber":"123"}')" '{"error":"invalid_request"} 422'
check "ticket inexistente" "$(curl -s -w ' %{http_code}' -H "X-Api-Key: $KEY" "$API/api/partner/tickets/tkt_naoexiste")" '{"error":"ticket_not_found"} 404'

printf '\n'
if [ "$FAILS" -eq 0 ]; then printf '\033[32mFluxo do avaliador: todas as verificações passaram.\033[0m\n'; exit 0; fi
printf '\033[31mFluxo do avaliador: %d verificação(ões) falharam.\033[0m\n' "$FAILS"; exit 1
