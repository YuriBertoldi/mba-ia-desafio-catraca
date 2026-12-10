# F05 — Check-in

PRD: `AC-F05-01`, `AC-F05-02`, cross `XF-10`, `XF-11`. Provê `P-F05-1`. Consome `P-F02-3`, `P-F02-4`, `P-F03-1`. Wave W4 (paralela com F04).

## Decisões técnicas

### Serviço (`src/checkin/service.ts`)
`checkIn(organizerId, eventId, rawCode)` → uma das mensagens de R10, ou `null` se o evento não é do organizador (escopo de dono, R13; a rota responde 404). Normaliza o código (`trim().toUpperCase()`). Avalia **na ordem**:

1. `SELECT … FROM tickets WHERE code = $1 AND event_id = $2` vazio → `Ingresso inválido para este evento` (código inexistente ou de outro evento).
2. `event.status = 'cancelled'` → `Evento cancelado`.
3. `ticket.status <> 'confirmed'` → `Ingresso não confirmado`.
4. `checked_in_at IS NOT NULL` → `Ingresso já utilizado`.
5. Senão → `UPDATE tickets SET checked_in_at = now() WHERE id = $1 AND status = 'confirmed' AND checked_in_at IS NULL RETURNING id`. Se a atualização não afetar linha (corrida com outro check-in ou com cancelamento), reavalia a lista; senão → `Entrada liberada`.

O `UPDATE` condicional garante que dois check-ins simultâneos do mesmo código resultem em um `Entrada liberada` e um `Ingresso já utilizado`.

O evento é relido dentro da função (status atual), para não usar um status desatualizado.

### Interface
- Seção de gestão `checkin` (`src/checkin/section.ts`, `order` 30): formulário `POST /organizer/events/:id/check-in` com campo `code` e, quando houver, o resultado em `<p id="checkin-result">MENSAGEM</p>`.
- Rota (`src/checkin/routes.ts`, guarda `requireOrganizer`): resolve o evento com `findOwnedEvent` (404 `Evento não encontrado` para outro dono), executa `checkIn` e re-renderiza a página de gestão com status 200 e a mensagem.
- Em evento cancelado o formulário continua disponível (vale a lista de R10).

## Fora desta feature
Contagem de check-ins no painel (F07). Mudança de status por cancelamento (F06).
