# Arquitetura e convenções compartilhadas

Documento de referência para todas as specs. Decisões que valem para mais de uma feature ficam aqui; cada `spec.md` cita as que usa.

## Stack

- **Runtime**: Node.js 22 LTS + TypeScript (ESM), dentro de container.
- **HTTP**: Fastify 5 (`@fastify/formbody`, `@fastify/cookie`). Páginas HTML renderizadas no servidor com template strings tipadas e escape obrigatório (`src/lib/html.ts`), sem framework de front.
- **Banco**: PostgreSQL 17 via `pg`. Migrações SQL versionadas em `src/db/migrations/NNN_nome.sql`, aplicadas na subida pelo migrador próprio (`src/db/migrate.ts`, tabela `schema_migrations`).
- **Testes**: Vitest contra PostgreSQL real (container do compose de gates), usando `app.inject()` para HTTP. Arquivos de teste rodam em série (`fileParallelism: false`); cada arquivo limpa as tabelas que usa.
- **Lint**: ESLint 9 + typescript-eslint (flat config). **Typecheck**: `tsc --noEmit`.

## Processos

Um único serviço `app` (porta 3000) atende a interface web e a API de parceiros, e roda no mesmo processo o worker do gateway simulado. Na subida: `migrate → seed → worker.start() → listen`.

## Layout do código

```
src/
  server.ts              entrypoint (migrate, seed, worker, listen)
  app.ts                 buildApp(deps): registra plugins, rotas e seções de gestão
  config.ts              leitura de env com defaults do modo padrão
  db/                    pool, migrate, migrations/*.sql, tx helper
  lib/                   html, format (moeda/data), ids, password, http errors
  auth/                  F01 — usuários, sessão, guardas, rotas de conta
  seed.ts                F01 — seed idempotente
  events/                F02 — repositório, validação, rotas do organizador, seções de gestão
  tickets/               F03 — ingressos, compra, vagas, gateway simulado + worker, vitrine, meus ingressos
  partner/               F04 — API de parceiros
  checkin/               F05 — check-in
  cancellation/          F06 — cancelamento
  panel/                 F07 — painel
test/                    testes (*.test.ts) e helpers
```

## Página de gestão extensível

`src/events/management-sections.ts` expõe `ManagementSection { id, order, render(ctx) }`. F02 registra edição/publicação; F05, F06 e F07 registram as próprias seções em `app.ts`, cada uma no seu arquivo. Isso reduz conflito entre features paralelas a uma linha de registro.

## Concorrência (R07)

Toda operação que lê ou altera vagas de um evento abre transação e trava a linha do evento com `SELECT … FOR UPDATE`: compra, edição de lotação e cancelamento. Dentro da trava, a contagem de vagas ocupadas (`pending + confirmed`) é exata, porque toda transação concorrente que poderia mudar essa contagem espera a trava. A resposta do gateway e o check-in não mudam vagas ocupadas para cima, então não precisam da trava do evento.

## Gateway assíncrono (R06, R08, R11)

A compra grava o ingresso `pending` e, na mesma transação, uma `payment_attempts` com o resultado e o instante `respond_at` sorteados pelo gateway simulado (final do cartão). A rota responde imediatamente. O worker consulta a cada 250 ms as tentativas vencidas (`FOR UPDATE SKIP LOCKED`) e aplica `UPDATE tickets SET status = $resultado WHERE id = $id AND status = 'pending'`. Ingresso que já não está pendente (cancelado pelo cancelamento do evento) não muda: a resposta tardia é descartada. Como a resposta fica persistida, reiniciar o app não perde pagamentos.

`GATEWAY_DELAY_SCALE` (padrão `1`) multiplica os atrasos; os testes usam `0.01`. O modo padrão segue a tabela do brief.

## Convenções de dados

- IDs: `usr_`, `evt_`, `tkt_` + 12 caracteres base32 minúsculos.
- Código do ingresso: 8 caracteres de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, único (índice), comparado em maiúsculas.
- Dinheiro: centavos inteiros. Entrada aceita `100`, `100,00`, `100.00`, `1.234,56`. Exibição `R$ 1.234,56`.
- Datas: `timestamptz`. Formulários usam `datetime-local`, interpretado em `America/Sao_Paulo` (UTC−03:00). A API devolve ISO 8601 com `-03:00`.

## Configuração (modo padrão)

| Variável | Padrão | Uso |
|---|---|---|
| `DATABASE_URL` | `postgres://catraca:catraca@db:5432/catraca` | banco |
| `PORT` | `3000` | HTTP |
| `PARTNER_API_KEY` | `catraca-partner-key-dev` | chave da API de parceiros |
| `GATEWAY_DELAY_SCALE` | `1` | escala dos atrasos do gateway simulado |
| `SESSION_SECRET` | valor de desenvolvimento | assinatura do cookie de sessão |
