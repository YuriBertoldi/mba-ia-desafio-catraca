# F01 — Fundação: harness, banco, seed, contas e acesso

PRD: `AC-F01-01` … `AC-F01-07`. Provê `P-F01-1` … `P-F01-5`. Consome: nada. Convenções gerais em `docs/architecture.md`.

## Decisões técnicas

### Harness
- `npm run up` → `node scripts/up.mjs`: `docker compose up -d --build --wait`. O serviço `app` tem healthcheck em `GET /healthz`; `--wait` só retorna quando o app (já migrado e com seed) responde. Os scripts usam só Node sem dependências, então funcionam em clone limpo sem `npm install` no host.
- `npm run down` → `docker compose down --remove-orphans`. Remove os containers e a rede; o volume do banco fica (a seed é idempotente). `npm run down -- --volumes` apaga também os dados.
- `npm run gates` → `node scripts/gates.mjs`: sobe `compose.gates.yaml` (banco efêmero sem porta publicada + container `gates` que roda `npm run check` = typecheck, lint e testes) com `--exit-code-from gates`, e sempre derruba com `down -v` no fim. O nome do projeto compose dos gates é derivado do diretório, então worktrees paralelas não colidem.
- Imagem única (`Dockerfile`, `node:22-alpine`), multi-stage: `deps` → `build` (`tsc`) → `runtime`. O compose de gates usa o estágio `deps` com o código-fonte.

### Banco
- Pool `pg` único (`src/db/pool.ts`), helper `withTransaction(fn)`.
- Migrador: lê `src/db/migrations/*.sql` em ordem, aplica cada uma em transação e registra em `schema_migrations(version)`. Advisory lock (`pg_advisory_lock`) evita corrida entre processos.
- Migração `001_users_sessions.sql`: `users(id, name, email unique (lower), password_hash, role check in ('participant','organizer'), created_at)`, `sessions(token pk, user_id fk, expires_at)`.

### Contas e sessão
- Senha com `crypto.scrypt` (N=16384, sal aleatório de 16 bytes), formato `scrypt$salt$hash`; comparação com `timingSafeEqual`.
- Sessão: token aleatório de 32 bytes em cookie `catraca_session` (`httpOnly`, `sameSite=lax`, `path=/`), validade de 7 dias, guardado em `sessions`. Logout apaga a linha e o cookie.
- `request.user` é preenchido por um hook `onRequest` para rotas HTML.
- Cadastro (`POST /signup`): nome obrigatório, e-mail válido e único (sem distinção de maiúsculas), senha ≥ 8 caracteres. Sempre cria `participant`. Erro → 422 com o formulário e a mensagem.
- Login (`POST /login`): credenciais inválidas → 401 com `E-mail ou senha inválidos`. Sucesso → 303 para `/organizer/events` (organizador) ou `/` (participante).

### Guardas
- `requireOrganizer`: visitante → 303 para `/login`; participante → 403 com `Acesso restrito a organizadores`. Aplicado a todo o prefixo `/organizer`.
- `requireParticipant`: visitante → 303 para `/login`; organizador → 403.

### Seed (`src/seed.ts`)
`INSERT … ON CONFLICT (email) DO NOTHING` para:

| Conta | E-mail | Senha | Papel |
|---|---|---|---|
| Organizador A | `org.a@catraca.local` | `catraca123` | organizer |
| Organizador B | `org.b@catraca.local` | `catraca123` | organizer |
| Participante | `participante@catraca.local` | `catraca123` | participant |

### Layout
`layout({title, user, body, flash})` com cabeçalho (Vitrine, Meus ingressos / Área do organizador conforme o papel, Entrar/Cadastrar ou Sair). `html` tagged template escapa toda interpolação; `raw()` marca HTML confiável.

## Fora desta feature
Eventos, ingressos e qualquer regra de negócio do brief além de R13 (acesso por papel).
