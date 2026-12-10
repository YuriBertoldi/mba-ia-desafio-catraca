# Brief da fundadora (fonte das regras)

Cópia de referência do comportamento esperado do produto, para que agentes e avaliadores consultem as regras sem sair do repositório. O PRD (`docs/prd.md`) rastreia cada regra R01–R13.

## Quem usa

- **Visitante**: sem login, vê a vitrine de eventos.
- **Participante**: cria a própria conta (nome, e-mail e senha), entra, sai, compra ingressos e vê os próprios ingressos.
- **Organizador**: não se cadastra pelo produto; as contas vêm da seed. Cria e opera os próprios eventos.
- **Parceiro**: sistema externo que vende ingressos pela API de parceiros, autenticado por uma chave.

## Status do ingresso

| Rótulo | Valor na API | Quando |
|---|---|---|
| pendente | `pending` | compra criada, aguardando a resposta do gateway |
| confirmado | `confirmed` | o gateway aprovou |
| recusado | `declined` | o gateway recusou |
| cancelado | `cancelled` | estava pendente quando o evento foi cancelado |
| estornado | `refunded` | estava confirmado quando o evento foi cancelado |

Ter passado pelo check-in não é status: é informação à parte (na API, `checkedIn`).

## Regras

### Eventos
- **R01.** Um evento tem nome, data e hora de início, local, lotação (inteiro, mínimo 1) e preço (em reais, maior que zero). A data de início precisa estar no futuro, ao criar e ao editar.
- **R02.** Todo evento nasce como rascunho. Só evento publicado e não cancelado aparece na vitrine e na listagem da API de parceiros e aceita compras.
- **R03.** A lotação nunca pode ficar menor que as vagas ocupadas (R05). Mudança de preço vale só para as compras feitas depois dela.
- **R04.** Cada evento tem uma página de gestão com URL própria, onde o organizador edita, publica, cancela, faz o check-in e vê o painel.

### Vagas e compra
- **R05.** Vagas ocupadas = ingressos pendentes + confirmados. Vagas disponíveis = lotação − ocupadas; em evento cancelado, zero.
- **R06.** Cada compra é de um ingresso, pelo participante na vitrine ou pelo parceiro na API. Nasce pendente, já ocupa vaga e é respondida sem esperar o gateway.
- **R07.** Sem vaga disponível, a compra é recusada: a vitrine exibe `Ingressos esgotados` (no lugar da compra ou como resposta à tentativa) e a API responde `sold_out`. As vagas ocupadas nunca passam da lotação, nem com compras simultâneas.
- **R08.** Gateway aprova → confirmado. Recusa → recusado e a vaga é liberada.
- **R09.** Cada ingresso tem código único, usado no check-in. Em "Meus ingressos", o participante vê evento, status e código de cada ingresso que comprou.

### Check-in
- **R10.** Na página de gestão, o organizador informa o código. A primeira situação verdadeira, na ordem, define a mensagem. Em evento cancelado, `Evento cancelado` pode aparecer no lugar do campo; se o campo continuar disponível, vale a lista.
  1. Código não existe ou é de outro evento: `Ingresso inválido para este evento`
  2. Evento cancelado: `Evento cancelado`
  3. Ingresso não confirmado: `Ingresso não confirmado`
  4. Ingresso já passou pelo check-in: `Ingresso já utilizado`
  5. Nenhuma das anteriores: `Entrada liberada`

### Cancelamento
- **R11.** O organizador pode cancelar um evento publicado; é irreversível: sai da vitrine e da API, não vende mais, não pode ser editado nem republicado. Em até 10 s, confirmados → estornados e pendentes → cancelados. Resposta do gateway que chegue depois não muda o status de nenhum deles.

### Painel
- **R12.** A página de gestão mostra o painel do evento, contando vitrine e API:
  - Confirmados: confirmados, inclusive com check-in
  - Pendentes: pendentes
  - Check-ins: confirmados que já passaram pelo check-in
  - Vagas disponíveis: conforme R05
  - Receita: soma do valor pago pelos confirmados, com o preço vigente no momento de cada compra
  - Estornados: estornados

### Acesso
- **R13.** Na área de organizador, cada organizador só vê e opera os próprios eventos, inclusive pelo endereço direto da página de gestão de evento de outro organizador. Participante e visitante não acessam a área de organizador.

## Gateway de pagamento simulado (modo padrão)

| Final do cartão | Resposta |
|---|---|
| `0001` | aprovado, entre 2 e 5 s |
| `0002` | recusado, entre 2 e 5 s |
| `0003` | aprovado, entre 30 e 40 s |
| `0004` | recusado, entre 30 e 40 s |
| outro | recusado, entre 2 e 5 s |

Cartão tem 16 dígitos; fora disso a compra é rejeitada antes de criar o ingresso.

## API de parceiros (contrato fixo)

Toda rota exige `X-Api-Key`; sem ele ou inválido → `401 {"error":"unauthorized"}`. IDs são strings.

- `GET /api/partner/events` → `200 [{"id","name","startsAt","priceCents","availableSeats"}]` (publicados e não cancelados).
- `POST /api/partner/events/{eventId}/purchases` com `{"buyerEmail","cardNumber"}` → `202 {"ticketId","code","status":"pending"}`. Erros, nesta ordem depois da chave: `422 invalid_request` (campo faltando, e-mail mal formado, cartão sem 16 dígitos); `404 event_not_available` (inexistente, rascunho ou cancelado); `409 sold_out`.
- `GET /api/partner/tickets/{ticketId}` → `200 {"ticketId","code","eventId","status","checkedIn"}`; inexistente → `404 ticket_not_found`.

Compras pela API não ficam vinculadas a contas de participante, mas valem para lotação, painel, check-in e cancelamento como as da vitrine.

## Fora de escopo (do brief)

Deploy; gateway real, e-mail e notificações; app mobile e qualidade visual; cadastro de organizador; mais de um ingresso por compra, mapa de assentos, cancelamento/transferência pelo participante; tempo real; fuso horário (datas com pelo menos um dia de folga).
