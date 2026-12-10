# F01 — Contrato de avaliação

## Pré-requisitos
- Docker em execução, Node.js LTS, Git, `curl`.
- A partir da raiz do repositório no commit avaliado. Nenhum outro container do projeto rodando.
- Variáveis: `BASE=http://localhost:3000`.

## Itens

| ID | Verificação | Esperado |
|---|---|---|
| C-F01-01 | `npm run up` em clone limpo (sem `npm install` prévio); depois `curl -s -o /dev/null -w '%{http_code}' $BASE/healthz` | o comando termina com código 0; healthz `200` |
| C-F01-02 | Login das três contas da seed: `curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -X POST $BASE/login -d 'email=org.a@catraca.local&password=catraca123'` (idem `org.b@…` e `participante@…`) | `303`; organizadores redirecionam para `/organizer/events`, participante para `/` |
| C-F01-03 | `npm run down`; depois `docker ps --filter "label=com.docker.compose.project=$(basename $PWD)" -q` e `curl -s -m 3 $BASE/healthz` | nenhum container listado; curl falha (conexão recusada) |
| C-F01-04 | `npm run up` de novo e repetir C-F01-02 | sobe sem erro; as três contas continuam entrando (seed idempotente) |
| C-F01-05 | `npm run gates` | código de saída 0; saída mostra typecheck, lint e testes do Vitest passando |
| C-F01-06 | Cadastro: `POST $BASE/signup` com `name=Teste&email=novo<n>@ex.com&password=senhaforte` → cookie; `GET $BASE/` com o cookie | `303`; a página mostra o nome do usuário e o botão Sair |
| C-F01-07 | Repetir o cadastro com o mesmo e-mail; e com `password=123` | `422` com mensagem de erro; nenhuma conta criada |
| C-F01-08 | Logout: `POST $BASE/logout` com o cookie; `GET $BASE/my-tickets` com o mesmo cookie | logout `303`; a rota protegida redireciona `303` para `/login` |
| C-F01-09 | `GET $BASE/organizer/events` sem cookie; e com cookie do participante da seed | visitante `303` → `/login`; participante `403` com `Acesso restrito a organizadores` |
| C-F01-10 | `grep -ri "gateway\|stripe\|secret_key" .env* compose.yaml` e subida sem nenhuma variável extra | nenhuma chave de pagamento real é necessária; `compose.yaml` define `GATEWAY_DELAY_SCALE` padrão `1` e nenhuma chave de gateway |
| C-F01-11 | `AGENTS.md` na raiz contém os comandos `npm run up`, `npm run down`, `npm run gates` e o mapa dos artefatos; `CLAUDE.md` aponta para `AGENTS.md` | presente |

## Mapeamento critério → itens

| Critério | Itens |
|---|---|
| AC-F01-01 | C-F01-01, C-F01-02 |
| AC-F01-02 | C-F01-03, C-F01-04 |
| AC-F01-03 | C-F01-05 |
| AC-F01-04 | C-F01-06, C-F01-07, C-F01-08 |
| AC-F01-05 | C-F01-02, C-F01-04 |
| AC-F01-06 | C-F01-09 |
| AC-F01-07 | C-F01-10, C-F01-01 |
| (harness) | C-F01-11 |
