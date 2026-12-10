# F06 — Plano

1. `src/cancellation/service.ts` com trava do evento e transição de ingressos.
2. Testes: cancelar publicado; rascunho/cancelado rejeitados; confirmado → `refunded`, pendente → `cancelled`; resposta do gateway processada depois (`runOnce` após vencer `respond_at`) não muda; compra após cancelamento → `event_not_available`; edição e republicação rejeitadas; vitrine e API sem o evento; check-in → `Evento cancelado`; outro organizador → 404.
3. Seção de gestão `cancel`, rota `POST /organizer/events/:id/cancel`, ajuste da seção `edit` de F02 para evento cancelado.
4. Gates verdes e verificação manual com cartão `…0003` (resposta em 30–40 s depois do cancelamento).
