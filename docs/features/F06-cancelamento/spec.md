# F06 — Cancelamento de evento

PRD: `AC-F06-01`, `AC-F06-02`, cross `XF-12`, `XF-13`, `XF-14`. Provê `P-F06-1`. Consome `P-F02-1/3/5`, `P-F03-1/4`, `P-F04-1`, `P-F05-1`.

## Decisões técnicas

### Serviço (`src/cancellation/service.ts`)
`cancelEvent(organizerId, eventId)` em uma transação:
1. `SELECT … FROM events WHERE id = $1 AND organizer_id = $2 FOR UPDATE` — a mesma trava da compra (F03) e da edição (F02). Inexistente/outro dono → `not_found`.
2. `status <> 'published'` → erro `Só evento publicado pode ser cancelado` (rascunho e já cancelado).
3. `UPDATE events SET status = 'cancelled', cancelled_at = now()`.
4. `UPDATE tickets SET status = 'refunded' WHERE event_id = $1 AND status = 'confirmed'` e `UPDATE tickets SET status = 'cancelled' WHERE event_id = $1 AND status = 'pending'`.
5. Commit.

A transição dos ingressos é **síncrona** no cancelamento, portanto bem abaixo dos 10 s de R11. Como a compra trava a mesma linha, nenhuma compra entra entre o cancelamento e a troca de status (a compra seguinte vê `cancelled` → `event_not_available`).

**Resposta tardia do gateway**: o worker de F03 só aplica resultado com `WHERE status = 'pending'`; ingresso `cancelled`/`refunded` não muda. Uma aprovação que já tenha sido aplicada antes do cancelamento é estornada pelo passo 4. Uma aprovação que o worker aplique na mesma janela é serializada pela linha do ingresso: ou o worker confirma antes (e o cancelamento estorna), ou o cancelamento cancela antes (e o worker não muda).

### Efeitos nas outras features (sem alterá-las)
- Vitrine e API: `listOnSale()`/`findOnSale()` já filtram `status = 'published'` (F02); compra devolve `event_not_available` (F03 → `404` na API, F04).
- Vagas disponíveis: `seatSummary` devolve 0 para cancelado (F03).
- Check-in: F05 já devolve `Evento cancelado` na posição 2 da lista.
- Edição: o gancho `updateOwnedEvent` de F02 recusa evento não editável (`Evento cancelado não pode ser editado`); publicação só aceita `draft`.

### Interface
- Seção de gestão `cancel` (`src/cancellation/section.ts`, `order` 90): em evento publicado, formulário `POST /organizer/events/:id/cancel` com botão `Cancelar evento` (confirmação `onsubmit`); em evento cancelado, aviso `Evento cancelado em <data>. O cancelamento é irreversível.`
- Seção `edit` de F02 deixa de renderizar o formulário para evento cancelado (`Este evento foi cancelado e não pode ser editado`).
- Rota `POST /organizer/events/:id/cancel` (`requireOrganizer`): sucesso → 303 para a gestão com flash `Evento cancelado`; outro dono → 404; estado inválido → 409 com a mensagem.

## Fora desta feature
Reembolso financeiro real (o status `refunded` é o registro).
