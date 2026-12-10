# F05 — Plano

1. `src/checkin/service.ts` com a lista de R10 na ordem e `UPDATE` condicional.
2. Testes unitários/integração do serviço: cada uma das cinco mensagens; precedência (código de outro evento em evento cancelado → inválido; pendente em evento cancelado → `Evento cancelado`; confirmado já usado → `Ingresso já utilizado`); código em minúsculas com espaços; dois check-ins simultâneos → um liberado e um já utilizado.
3. `src/checkin/section.ts` (seção de gestão) e `src/checkin/routes.ts`; registro em `app.ts`.
4. Teste HTTP: organizador dono faz check-in pela página; outro organizador recebe 404.
5. Gates verdes.
