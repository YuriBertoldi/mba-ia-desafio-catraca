# F01 — Plano

1. **Projeto Node/TS**: `package.json` (scripts `up`, `down`, `gates`, `check`, `build`, `start`, `test`, `lint`, `typecheck`), `tsconfig.json`, ESLint flat config, Vitest config.
2. **Harness Docker**: `Dockerfile` multi-stage, `compose.yaml` (`db` + `app` com healthcheck), `compose.gates.yaml`, `scripts/up.mjs`, `scripts/down.mjs`, `scripts/gates.mjs`, `.dockerignore`, `.gitignore`.
3. **Banco**: `src/db/pool.ts`, `src/db/migrate.ts`, `001_users_sessions.sql`.
4. **Libs**: `src/lib/html.ts`, `format.ts`, `ids.ts`, `password.ts`, `src/config.ts`.
5. **Contas**: `src/auth/users.ts`, `session.ts`, `guards.ts`, `routes.ts` (signup, login, logout), layout.
6. **Seed** idempotente e `src/server.ts` (migrate → seed → listen), `GET /healthz`.
7. **Testes**: senha, migração idempotente, seed idempotente, cadastro/login/logout, guardas.
8. **Harness para agentes**: `AGENTS.md` com comandos, regras e mapa; `CLAUDE.md` apontando para ele.
9. **Gates verdes** e verificação manual de `up` → `down` → `up`.
