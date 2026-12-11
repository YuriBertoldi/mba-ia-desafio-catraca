# Catraca — MVP construído em modo agente

Venda de ingressos para eventos pequenos (shows em bar, workshops, meetups). Este repositório é o MVP construído do zero a partir do brief da fundadora (`docs/brief.md`, regras R01–R13). Ele foi especificado em um PRD com features conectadas, implementado por agentes em waves (uma delas em paralelo, integrada por PRs) e cada feature foi aprovada por um avaliador independente, que não foi quem a implementou.

## Como rodar

**Pré-requisitos:** Docker (com Compose v2), Git e Node.js LTS. Não é preciso `npm install` no host: os comandos só chamam o Docker.

| Ação | Comando |
|---|---|
| Subir tudo (banco, app, migrações e seed) | `npm run up` |
| Derrubar tudo que a subida iniciou | `npm run down` (`npm run down -- --volumes` apaga também os dados) |
| Gates: typecheck, lint e testes automatizados contra PostgreSQL real | `npm run gates` |
| Fluxo do avaliador (passos 2–16 do brief), com o produto no ar | `bash scripts/evaluator-flow.sh` |

`npm run up` termina só quando o app está saudável, já com a seed carregada. `npm run gates` sobe um ambiente próprio e efêmero (projeto compose `<pasta>-gates`, sem portas publicadas), que não conflita com o produto no ar, e o derruba no fim.

O modo padrão usa o **gateway de pagamento simulado** do brief (cartão final `0001` aprova em 2–5 s, `0002` recusa em 2–5 s, `0003` aprova em 30–40 s, `0004` recusa em 30–40 s, outro final recusa em 2–5 s). Não há nenhuma chave de pagamento real.

## Endereços

| | Endereço |
|---|---|
| Produto (`$WEB`) | http://localhost:3000 |
| API de parceiros (`$API`) | http://localhost:3000 (rotas sob `/api/partner`, ex.: `$API/api/partner/events`) |

Páginas principais: vitrine `/`, cadastro `/signup`, login `/login`, Meus ingressos `/my-tickets`, área do organizador `/organizer/events`, página de gestão do evento `/organizer/events/{id}`.

## Credenciais

Senha de todas as contas da seed: `catraca123`.

| Conta | E-mail |
|---|---|
| Organizador A | `org.a@catraca.local` |
| Organizador B | `org.b@catraca.local` |
| Participante da seed | `participante@catraca.local` |

**Chave de parceiro (`$KEY`):** `catraca-partner-key-dev`, enviada no cabeçalho `X-Api-Key`.

```bash
curl -s -H "X-Api-Key: catraca-partner-key-dev" http://localhost:3000/api/partner/events
```

## Mapa dos artefatos

| Artefato | Caminho |
|---|---|
| Porta de entrada dos agentes (comandos, regras, mapa) | [`AGENTS.md`](AGENTS.md) (o [`CLAUDE.md`](CLAUDE.md) aponta para ele) |
| Brief (fonte das regras R01–R13) | [`docs/brief.md`](docs/brief.md) |
| PRD: features com ID, provê/consome, grafo, waves, critérios por feature e cross-feature, rastreio R01–R13, fora de escopo | [`docs/prd.md`](docs/prd.md) |
| Arquitetura e convenções compartilhadas | [`docs/architecture.md`](docs/architecture.md) |
| Prompt do avaliador independente | [`docs/evaluator-prompt.md`](docs/evaluator-prompt.md) |
| Estado do projeto (status e relatório mais recente por feature) | [`docs/state.json`](docs/state.json) |
| Fluxo do avaliador automatizado | [`scripts/evaluator-flow.sh`](scripts/evaluator-flow.sh) |

Pastas das features. Cada uma tem `spec.md`, `plan.md`, `contract.md` e `evaluations/`, com um relatório por avaliação, nunca alterado depois de commitado.

| Feature | Wave | Pasta | PR |
|---|---|---|---|
| F01 Fundação: harness, banco, seed, contas e acesso | W1 | [`docs/features/F01-fundacao`](docs/features/F01-fundacao) | [#1](https://github.com/YuriBertoldi/mba-ia-desafio-catraca/pull/1) |
| F02 Eventos do organizador | W2 | [`docs/features/F02-eventos`](docs/features/F02-eventos) | [#2](https://github.com/YuriBertoldi/mba-ia-desafio-catraca/pull/2) |
| F03 Vitrine, compra e gateway simulado | W3 | [`docs/features/F03-vitrine-compra`](docs/features/F03-vitrine-compra) | [#3](https://github.com/YuriBertoldi/mba-ia-desafio-catraca/pull/3) |
| F04 API de parceiros | **W4 (paralela)** | [`docs/features/F04-api-parceiros`](docs/features/F04-api-parceiros) | [#5](https://github.com/YuriBertoldi/mba-ia-desafio-catraca/pull/5) |
| F05 Check-in | **W4 (paralela)** | [`docs/features/F05-check-in`](docs/features/F05-check-in) | [#4](https://github.com/YuriBertoldi/mba-ia-desafio-catraca/pull/4) |
| F06 Cancelamento de evento | W5 | [`docs/features/F06-cancelamento`](docs/features/F06-cancelamento) | [#6](https://github.com/YuriBertoldi/mba-ia-desafio-catraca/pull/6) |
| F07 Painel do evento | W6 | [`docs/features/F07-painel`](docs/features/F07-painel) | [#7](https://github.com/YuriBertoldi/mba-ia-desafio-catraca/pull/7) |

### Wave paralela (W4)

F04 (API de parceiros) e F05 (check-in) dependem só de F02 e F03, e não uma da outra. Foram implementadas **ao mesmo tempo**, por dois agentes, cada um em sua git worktree e branch, e integradas à `main` por PR:

- [PR #5 — F04 API de parceiros](https://github.com/YuriBertoldi/mba-ia-desafio-catraca/pull/5): implementação de 07:28:07 a 07:29:28 UTC (10/12/2026); depois, o relatório de avaliação (07:36:39) e o merge da `main` com F05 (07:37:14)
- [PR #4 — F05 Check-in](https://github.com/YuriBertoldi/mba-ia-desafio-catraca/pull/4): implementação de 07:28:02 a 07:29:30 UTC (10/12/2026); depois, o relatório de avaliação (07:33:04)

O primeiro commit de cada PR é anterior ao último commit do outro. O conflito de merge em `src/app.ts`, onde as duas features registram suas rotas, foi resolvido no commit de integração do PR #5, com os gates verdes depois do merge.

## Decisões

### Stack e por quê

- **Node.js 22 + TypeScript + Fastify 5, HTML renderizado no servidor, PostgreSQL 17**, tudo em Docker Compose.
  - Node e Docker são o que a máquina do avaliador tem.
  - Um único runtime simplifica o harness: os scripts de `up`/`down`/`gates` são Node puro, sem dependências.
  - Páginas server-side, com template tipado e escape obrigatório, dão uma interface testável por `curl` e por `app.inject()`, sem build de front.
- **PostgreSQL** porque a regra mais difícil do brief, a lotação sob concorrência (R07), se resolve melhor com transações e travas de linha de um banco relacional de verdade.
- **Testes com Vitest contra PostgreSQL real** (nada de mock do banco), porque as falhas que derrubaram a primeira tentativa aparecem justamente quando as features se encontram no banco.

### Como R07 foi garantida sob concorrência

- Toda operação que lê ou muda vagas de um evento roda em transação e trava a linha do evento com `SELECT … FROM events WHERE id = $1 FOR UPDATE`: compra (vitrine e API), edição de lotação e cancelamento.
- Dentro da trava, a contagem de vagas ocupadas (`pending + confirmed`) é exata, porque qualquer transação que pudesse alterá-la espera a mesma trava. Só então o ingresso é inserido.
- Duas compras simultâneas no mesmo evento ficam serializadas, então as ocupadas nunca passam da lotação. Eventos diferentes não se bloqueiam.

**Como foi provado:**
- `test/purchase-concurrency.test.ts`: 30 compras simultâneas em cada um de 10 eventos de lotação 5, com exatamente 5 vendidas por evento.
- `test/partner-api.test.ts` e `test/panel.test.ts`: rajadas pela API.
- `test/cancellation.test.ts`: cancelamento concorrente com compras.
- `scripts/evaluator-flow.sh`: a rajada do passo 15 em dois eventos novos contra o produto no ar (5×`202` + 25×`409`), repetida em várias execuções e pelos avaliadores de F03, F04 e F07.

### Como a resposta assíncrona do gateway foi implementada

1. A compra grava o ingresso `pending` e, **na mesma transação**, uma linha em `payment_attempts` com o resultado e o instante da resposta (`respond_at`) sorteados pelo gateway simulado conforme o final do cartão. A compra responde na hora (`202` na API, redirecionamento na vitrine), sem esperar o gateway (R06).
2. Um worker no processo do app consulta a cada 100 ms as respostas vencidas (`FOR UPDATE SKIP LOCKED`) e aplica `UPDATE tickets SET status = … WHERE id = … AND status = 'pending'`.
   - Aprovação → `confirmed`. Recusa → `declined`, o que libera a vaga, porque `declined` não ocupa vaga (R08).
   - Ingresso que deixou de estar pendente (cancelado pelo cancelamento do evento) não muda: a resposta tardia é descartada (R11).
3. O cancelamento trava o evento e, na mesma transação, passa confirmados → `refunded` e pendentes → `cancelled`. Isso é síncrono, bem dentro dos 10 s de R11.
4. Como a resposta fica persistida, reiniciar o app não perde pagamentos.

**Atrasos:**
- A faixa rápida é sorteada em 2,0–4,5 s, dentro dos 2–5 s do brief, para que o ingresso esteja confirmado em até 5 s da compra mesmo somando o intervalo do worker.
- `GATEWAY_DELAY_SCALE` (padrão `1`) encurta os atrasos só nos gates.

### Como a avaliação foi isolada do implementador

- Cada feature foi avaliada por um **subagente novo do Claude Code, de contexto vazio** (Agent tool, tipo general-purpose), sem acesso à conversa de quem implementou.
- O avaliador recebia apenas [`docs/evaluator-prompt.md`](docs/evaluator-prompt.md), o ID da feature e o SHA do commit.
- Ele clonava o repositório numa pasta nova, fazia checkout do commit, subia o ambiente com `npm run up` e executava cada item do `contract.md`, com evidência real (saídas de `curl`, `psql`, gates).
- O relatório era gravado como arquivo novo em `evaluations/`; o avaliador não alterava código nem fazia commit.

**Quando houve reprovação:**
- F01: rota de destino inexistente.
- F03: um item do contrato que contradizia R01, e uma margem apertada no prazo de 5 s.

A correção foi feita em novo commit e um **novo** avaliador, também de contexto vazio, gerou um relatório novo. Os relatórios reprovados continuam no repositório, inalterados.

O `docs/state.json` aponta, para cada feature, o relatório mais recente, que aprova todos os itens. Depois do último merge, o fluxo do avaliador completo foi rodado contra a `main` a partir de um clone limpo.

## Estrutura do código

```
src/
  auth/          contas, sessão, guardas de papel, área do organizador (F01)
  events/        eventos, validação R01, página de gestão extensível (F02)
  tickets/       compra com trava, vagas, gateway simulado, worker, vitrine, Meus ingressos (F03)
  partner/       API de parceiros (F04)
  checkin/       check-in (F05)
  cancellation/  cancelamento (F06)
  panel/         painel (F07)
  db/            pool, transações, migrador e migrações SQL
test/            testes de unidade e integração (Vitest + PostgreSQL real)
scripts/         up, down, gates e fluxo do avaliador
```
