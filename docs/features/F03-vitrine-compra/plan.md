# F03 — Plano

1. Migração `003_tickets.sql` (tickets + payment_attempts).
2. `seats.ts` e `gateway.ts` (decisão pura por final do cartão) + testes unitários da tabela do gateway.
3. `purchase.ts` com trava `FOR UPDATE` + teste de concorrência (30 compras × 10 eventos de lotação 5 → 5 por evento).
4. `payment-worker.ts` com `runOnce/start/stop` + testes: aprovado, recusado libera vaga, resposta só aplica a `pending`.
5. Validador de lotação mínima no `beforeEventUpdate` + teste (reduzir abaixo de ocupadas rejeita; aumentar aceita; preço novo só nas compras seguintes).
6. Vitrine, página do evento, compra web e "Meus ingressos" + testes de integração HTTP.
7. Worker iniciado em `server.ts`; gates verdes; verificação manual com cartão 0001 em escala 1.
