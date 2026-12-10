# F02 — Plano

1. Migração `002_events.sql`.
2. `validation.ts` (puro) + testes unitários de R01 (passado, lotação 0, preço 0, formatos de preço).
3. `repository.ts` e `hooks.ts` (`beforeEventUpdate`) com `updateOwnedEvent` transacional.
4. `management-sections.ts` + seções `details`, `edit`, `publish`.
5. Rotas `/organizer/events*` com `requireOrganizer` e escopo por dono.
6. Testes de integração: criar/editar/publicar, data passada na criação e edição, lista só do dono, 404 para outro organizador, participante 403.
7. Gates verdes.
