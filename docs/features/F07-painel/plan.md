# F07 — Plano

1. `src/panel/service.ts` (consulta agregada + `seatSummary`).
2. Testes do serviço: cada número com ingressos em todos os status; receita com preços diferentes (2×100 + 1×150 = 350); estornados fora da receita; check-in conta só confirmados; evento cancelado com vagas 0.
3. `src/panel/section.ts` registrada em `app.ts`.
4. Teste HTTP ponta a ponta: vitrine + API + mudança de preço + check-in de ingresso da API + cancelamento refletidos no painel.
5. Gates verdes.
