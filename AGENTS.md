# AGENTS.md — porta de entrada dos agentes

Catraca: venda de ingressos para eventos pequenos. MVP construído em modo agente a partir do brief (regras R01–R13).
Leia este arquivo inteiro antes de qualquer tarefa.

## Comandos

| Ação | Comando | Observação |
|---|---|---|
| Subir tudo (banco + app, migrações e seed) | `npm run up` | não precisa de `npm install` no host; espera o healthcheck |
| Derrubar tudo que a subida iniciou | `npm run down` | `npm run down -- --volumes` apaga também os dados |
| Gates (typecheck + lint + testes contra PostgreSQL real) | `npm run gates` | roda em containers próprios (`<pasta>-gates`), não conflita com `up` nem com outras worktrees |
| Desenvolvimento rápido no host (opcional) | `npm install` e `npm run check` | exige um PostgreSQL em `DATABASE_URL` |

Endereços: produto e API em `http://localhost:3000` (API de parceiros sob `/api/partner`). Chave de parceiro: `catraca-partner-key-dev`.
Contas da seed (senha `catraca123`): `org.a@catraca.local`, `org.b@catraca.local` (organizadores), `participante@catraca.local`.

## Mapa dos artefatos

| Artefato | Caminho |
|---|---|
| Brief (fonte das regras R01–R13) | `docs/brief.md` |
| PRD (features, provê/consome, grafo, waves, critérios, fora de escopo) | `docs/prd.md` |
| Arquitetura e convenções compartilhadas | `docs/architecture.md` |
| Por feature: spec, plano, contrato, relatórios | `docs/features/Fxx-nome/{spec.md,plan.md,contract.md,evaluations/}` |
| Estado do projeto (status e último relatório por feature) | `docs/state.json` |
| Prompt do avaliador independente | `docs/evaluator-prompt.md` |
| Fluxo do avaliador automatizado (passos 2–16 do brief) | `scripts/evaluator-flow.sh` |

## Fluxo de trabalho por feature

1. Ler `docs/state.json`, o PRD (critérios da feature e cross-feature `XF-nn` em que ela aparece), `docs/architecture.md` e a `spec.md`/`plan.md`/`contract.md` da feature.
2. Trabalhar em `feature/Fxx-nome` a partir da `main` atualizada (worktree quando houver features em paralelo). Seguir o plano em etapas; commits pequenos.
3. Antes de dizer que terminou: `npm run gates` verde e os itens do contrato exercitados contra `npm run up`.
4. Abrir PR para `main`. Atualizar `docs/state.json` para `in_evaluation`.
5. **Quem implementou não avalia.** A avaliação é feita por um agente com contexto novo, usando `docs/evaluator-prompt.md`, contra o `contract.md`, e gera um relatório novo em `evaluations/`. Item reprovado → correção → nova avaliação (novo arquivo).
6. Feature `done` só quando o relatório mais recente aprova todos os itens; `docs/state.json` aponta para ele.

## Regras do projeto

- **Contratos entre features**: use só o que o PRD declara como "Provê" de outra feature. Se precisar de algo que não está lá, pare e atualize PRD/spec primeiro.
- **Vagas e concorrência (R05/R07)**: toda operação que lê ou muda vagas de um evento roda em transação com `SELECT … FROM events … FOR UPDATE` (compra, edição de lotação, cancelamento). Nunca conte vagas fora dessa trava para decidir uma venda.
- **Gateway (R08/R11)**: resultado do gateway só é aplicado com `WHERE status = 'pending'`. Nada além do worker muda `pending` para `confirmed`/`declined`.
- **Escopo do organizador (R13)**: toda rota sob `/organizer/events/:id` resolve o evento com `findOwnedEvent(user.id, id)`; evento de outro dono responde 404 sem dados.
- **Mensagens e rótulos do brief são texto exato** (ex.: `Ingressos esgotados`, mensagens de check-in, códigos de erro da API).
- **HTML**: sempre pelo tag `html` (escapa por padrão). `raw()` só para HTML gerado pelo próprio código.
- **Testes**: contra PostgreSQL real (nada de mock do banco). Cada arquivo de teste começa com `freshApp()`/`resetDb()`. Use `GATEWAY_DELAY_SCALE` baixo nos testes, nunca no modo padrão.
- **Relatórios de avaliação são imutáveis**: nunca edite um arquivo em `evaluations/` depois de commitado; crie outro.
- **Não invente requisitos**: o brief (`docs/brief.md`) e o PRD mandam. Fora de escopo está listado no PRD.
- Commits terminam com a linha `Co-Authored-By` do agente usado.
