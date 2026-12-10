# PRD — Catraca MVP

> Fonte: brief da fundadora (regras R01–R13, contrato fixo da API de parceiros e gateway simulado).
> Este PRD divide o produto em features com dependências explícitas. Cada critério de aceite tem um ID (`AC-Fxx-nn` para critérios da própria feature, `XF-nn` para critérios cross-feature) e cita as regras que comprova.

## 1. Visão

A Catraca vende ingressos para eventos pequenos. Visitantes veem a vitrine; participantes criam conta, compram um ingresso por compra e veem os próprios ingressos; organizadores (vindos da seed) criam e operam os próprios eventos; parceiros vendem pela API com chave. O pagamento passa por um gateway externo, simulado no modo padrão, que responde de forma assíncrona.

A primeira tentativa falhou porque as features funcionavam sozinhas e quebravam juntas (evento cancelado liberando entrada, estorno contado como receita, overbooking sob pico). Por isso este PRD declara, para cada dependência do grafo, ao menos um critério cross-feature (`XF-nn`) que prova que o que uma feature provê chega e funciona na que consome.

## 2. Personas

| Persona | Acesso |
|---|---|
| Visitante | Sem login. Vê a vitrine. |
| Participante | Cria conta (nome, e-mail, senha), entra, sai, compra e vê "Meus ingressos". |
| Organizador | Conta da seed. Área de organizador com os próprios eventos. |
| Parceiro | Sistema externo; API `/api/partner/*` com cabeçalho `X-Api-Key`. |

## 3. Glossário de status do ingresso

| Rótulo (UI) | Valor (API) | Quando |
|---|---|---|
| pendente | `pending` | compra criada, aguardando o gateway |
| confirmado | `confirmed` | gateway aprovou |
| recusado | `declined` | gateway recusou |
| cancelado | `cancelled` | estava pendente quando o evento foi cancelado |
| estornado | `refunded` | estava confirmado quando o evento foi cancelado |

Check-in não é status: é o campo `checkedIn`.

## 4. Features

| ID | Feature | Wave |
|---|---|---|
| F01 | Fundação: harness, banco, seed, contas e acesso | W1 |
| F02 | Eventos do organizador: criar, editar, publicar, página de gestão | W2 |
| F03 | Vitrine, compra e gateway simulado | W3 |
| F04 | API de parceiros | W4 (paralela) |
| F05 | Check-in | W4 (paralela) |
| F06 | Cancelamento de evento | W5 |
| F07 | Painel do evento | W6 |

### F01 — Fundação: harness, banco, seed, contas e acesso

**Provê**
- `P-F01-1` Ambiente: `npm run up`, `npm run down`, `npm run gates`, banco PostgreSQL com migrações aplicadas na subida.
- `P-F01-2` Seed idempotente: organizador A, organizador B e participante da seed.
- `P-F01-3` Contas e sessão: cadastro de participante, login, logout; `request.user` com papel (`participant` | `organizer`).
- `P-F01-4` Guardas de acesso: `requireParticipant`, `requireOrganizer` (visitante e participante não entram na área de organizador).
- `P-F01-5` Layout HTML base e helpers (escape, formatação de moeda e data).

**Consome**: nada.

**Critérios**
- `AC-F01-01` Em um clone limpo, `npm run up` sobe o produto em `http://localhost:3000` com a seed carregada, sem outro passo.
- `AC-F01-02` `npm run down` derruba tudo que a subida iniciou (nenhum container do projeto e nenhuma porta do produto respondendo); subir de novo funciona, inclusive a seed (idempotente).
- `AC-F01-03` `npm run gates` roda typecheck, lint e testes automatizados e passa.
- `AC-F01-04` Um visitante cria conta de participante (nome, e-mail, senha), entra e sai; e-mail repetido e senha curta são rejeitados.
- `AC-F01-05` As três contas da seed entram com as credenciais documentadas no README.
- `AC-F01-06` Visitante e participante não acessam a área de organizador `/organizer/*` (R13).
- `AC-F01-07` O modo padrão sobe sem nenhuma chave de pagamento real.

### F02 — Eventos do organizador

**Provê**
- `P-F02-1` Tabela/repositório de eventos (nome, início, local, lotação, preço em centavos, status `draft` | `published` | `cancelled`, organizador dono).
- `P-F02-2` Consulta `listOnSale()` — eventos publicados e não cancelados.
- `P-F02-3` Área de organizador: lista dos próprios eventos e página de gestão em `/organizer/events/:id` com seções extensíveis (edição, publicação, check-in, painel, cancelamento).
- `P-F02-4` Escopo por dono: `findOwnedEvent(organizerId, eventId)` — evento de outro organizador se comporta como inexistente.
- `P-F02-5` Gancho de validação de edição (`beforeEventUpdate`) para que outras features imponham regras (ex.: lotação mínima).

**Consome**: `P-F01-3`, `P-F01-4`, `P-F01-5`.

**Critérios**
- `AC-F02-01` O organizador cria evento com nome, data/hora de início, local, lotação (inteiro ≥ 1) e preço (> 0, em reais); campos inválidos são rejeitados (R01).
- `AC-F02-02` Data de início no passado é rejeitada ao criar e ao editar (R01).
- `AC-F02-03` Todo evento nasce rascunho; o organizador publica pela página de gestão (R02).
- `AC-F02-04` Cada evento tem página de gestão com URL própria, com edição e publicação (R04).
- `AC-F02-05` A lista da área de organizador mostra só os eventos do organizador logado (R13).
- `AC-F02-06` Abrir a URL de gestão de evento de outro organizador responde 404 sem nenhum dado do evento (R13).
- `AC-F02-07` Aumentar a lotação e mudar o preço de um evento sem vendas é aceito (R03).

### F03 — Vitrine, compra e gateway simulado

**Provê**
- `P-F03-1` Tabela de ingressos (id, código único de 8 caracteres, evento, comprador, canal, status, preço pago em centavos, `checked_in_at`).
- `P-F03-2` Serviço `purchaseTicket({eventId, buyerEmail, userId?, cardNumber, channel})` → ingresso `pending` ou erro `event_not_available` / `sold_out` / `invalid_card`, com garantia de lotação sob concorrência (R07).
- `P-F03-3` Serviço `seatSummary(eventId)` → ocupadas e disponíveis (R05).
- `P-F03-4` Gateway simulado (cartão final 0001…0004) com resposta assíncrona persistida e worker que aplica a resposta só a ingresso ainda `pending` (R08).
- `P-F03-5` Vitrine pública, página do evento com compra, "Meus ingressos".
- `P-F03-6` Regra de lotação mínima no gancho `beforeEventUpdate` de F02 (R03).

**Consome**: `P-F01-3`, `P-F01-4`, `P-F01-5`, `P-F02-1`, `P-F02-2`, `P-F02-5`.

**Critérios**
- `AC-F03-01` A vitrine mostra só eventos publicados e não cancelados, com vagas disponíveis (R02, R05).
- `AC-F03-02` Compra pela vitrine com cartão final 0001 nasce `pending`, é respondida sem esperar o gateway e fica `confirmed` em até 5 s (R06, R08).
- `AC-F03-03` Cartão final 0002 (ou outro final) fica `declined` e a vaga é liberada (R05, R08).
- `AC-F03-04` Compra pendente ocupa vaga até a resposta do gateway (R05, R06).
- `AC-F03-05` Sem vaga, a vitrine exibe `Ingressos esgotados` no lugar da compra e como resposta a uma tentativa (R07).
- `AC-F03-06` 30 compras simultâneas em evento de lotação 5 resultam em exatamente 5 ingressos; repetido em vários eventos (R07).
- `AC-F03-07` Cartão sem 16 dígitos é rejeitado antes de criar ingresso (R06).
- `AC-F03-08` "Meus ingressos" mostra evento, status (rótulo) e código único de cada ingresso do participante, e só os dele (R09).
- `AC-F03-09` Visitante não compra: é levado ao login (R06).

### F04 — API de parceiros

**Provê**
- `P-F04-1` `GET /api/partner/events`, `POST /api/partner/events/{id}/purchases`, `GET /api/partner/tickets/{id}` com o contrato fixo do brief.

**Consome**: `P-F02-2`, `P-F03-2`, `P-F03-3`, `P-F03-1`.

**Critérios**
- `AC-F04-01` Sem `X-Api-Key` ou com chave inválida, as três rotas respondem `401 {"error":"unauthorized"}`.
- `AC-F04-02` A listagem devolve `id`, `name`, `startsAt` (ISO 8601 com offset), `priceCents` e `availableSeats` (R02, R05).
- `AC-F04-03` A compra responde `202 {ticketId, code, status:"pending"}` (R06).
- `AC-F04-04` Erros da compra na ordem: `422 invalid_request` (corpo inválido, e-mail mal formado, cartão sem 16 dígitos), `404 event_not_available`, `409 sold_out` (R07).
- `AC-F04-05` A consulta devolve `ticketId`, `code`, `eventId`, `status`, `checkedIn`; inexistente → `404 ticket_not_found` (R09).

### F05 — Check-in

**Provê**
- `P-F05-1` Formulário de check-in na página de gestão e serviço `checkIn(organizerId, eventId, code)` → mensagem.

**Consome**: `P-F02-3`, `P-F02-4`, `P-F03-1`.

**Critérios**
- `AC-F05-01` As cinco mensagens de R10 aparecem exatamente, avaliadas na ordem da lista (R10).
- `AC-F05-02` O código é aceito sem distinção de maiúsculas e espaços nas pontas; check-in marca `checked_in_at` uma única vez, mesmo com duas tentativas simultâneas (R10).

### F06 — Cancelamento de evento

**Provê**
- `P-F06-1` Ação de cancelar na página de gestão; evento `cancelled` é irreversível.

**Consome**: `P-F02-1`, `P-F02-3`, `P-F02-5`, `P-F03-1`, `P-F03-4`, `P-F04-1`, `P-F05-1`.

**Critérios**
- `AC-F06-01` Só evento publicado pode ser cancelado; o cancelamento é irreversível: sem editar, sem republicar (R11).
- `AC-F06-02` Na página de gestão de evento cancelado o formulário de edição não aparece e a edição por requisição direta é rejeitada (R11).

### F07 — Painel do evento

**Provê**
- `P-F07-1` Painel na página de gestão: Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita, Estornados.

**Consome**: `P-F02-3`, `P-F03-1`, `P-F03-3`, `P-F04-1`, `P-F05-1`, `P-F06-1`.

**Critérios**
- `AC-F07-01` Cada número do painel segue as definições de R12 sobre o estado dos ingressos (R12).
- `AC-F07-02` Receita soma o preço pago de cada ingresso confirmado (preço vigente na compra), formatada em reais (R03, R12).

## 5. Grafo de dependências

```mermaid
graph LR
  F01 --> F02
  F01 --> F03
  F02 --> F03
  F02 --> F04
  F03 --> F04
  F02 --> F05
  F03 --> F05
  F02 --> F06
  F03 --> F06
  F04 --> F06
  F05 --> F06
  F02 --> F07
  F03 --> F07
  F04 --> F07
  F05 --> F07
  F06 --> F07
```

Arestas (consumidor ← provedor): F02←F01, F03←F01, F03←F02, F04←F02, F04←F03, F05←F02, F05←F03, F06←F02, F06←F03, F06←F04, F06←F05, F07←F02, F07←F03, F07←F04, F07←F05, F07←F06.

## 6. Waves

| Wave | Features | Execução |
|---|---|---|
| W1 | F01 | sequencial |
| W2 | F02 | sequencial |
| W3 | F03 | sequencial |
| **W4** | **F04, F05** | **paralela**: cada uma em sua branch/worktree, ao mesmo tempo, integradas à `main` por PR |
| W5 | F06 | sequencial |
| W6 | F07 | sequencial |

F04 e F05 não dependem uma da outra: ambas consomem só F02 e F03. A integração entre elas (ingresso vendido pela API passando no check-in) é provada em `XF-15`, critério de F07, que consome as duas.

## 7. Critérios cross-feature

Cada aresta do grafo tem ao menos um critério. A coluna "Contrato" indica onde o critério é exercitado.

| ID | Aresta | Critério | Regras | Contrato |
|---|---|---|---|---|
| XF-01 | F02←F01 | Organizador A da seed entra e acessa `/organizer/events`; participante da seed recebe acesso negado na mesma URL. | R13 | F02 |
| XF-02 | F03←F01 | Uma conta criada pelo cadastro compra na vitrine e o ingresso aparece só em "Meus ingressos" dessa conta. | R06, R09 | F03 |
| XF-03 | F03←F02 | Evento em rascunho não aparece na vitrine nem aceita compra; após publicar, aparece com vagas = lotação. | R02, R05 | F03 |
| XF-04 | F03←F02 | Na edição de F02, reduzir a lotação abaixo das vagas ocupadas por compras de F03 é rejeitado; aumentar é aceito. | R03, R05 | F03 |
| XF-05 | F03←F02 | Após mudar o preço em F02, compras novas gravam o preço novo e as antigas mantêm o anterior. | R03 | F03 |
| XF-06 | F04←F02 | Rascunho fica fora de `GET /api/partner/events` e a compra responde `404 event_not_available`; publicado aparece. | R02 | F04 |
| XF-07 | F04←F03 | Compras pela API ocupam vaga como as da vitrine: `availableSeats` cai, e sem vaga a vitrine mostra `Ingressos esgotados` e a API responde `409 sold_out`. | R05, R07 | F04 |
| XF-08 | F04←F03 | 30 compras simultâneas pela API em evento novo de lotação 5 → exatamente 5 `202` e 25 `409`, em duas rodadas. | R07 | F04 |
| XF-09 | F04←F03 | `GET /api/partner/tickets/{id}` consulta ingresso comprado na vitrine e reflete a resposta do gateway (`pending` → `confirmed`/`declined`). | R08, R09 | F04 |
| XF-10 | F05←F02 | O check-in fica na página de gestão do evento e só o dono o opera; código de ingresso de outro evento → `Ingresso inválido para este evento`. | R04, R10, R13 | F05 |
| XF-11 | F05←F03 | Ingresso `pending`/`declined` → `Ingresso não confirmado`; `confirmed` → `Entrada liberada` e depois `Ingresso já utilizado`. | R08, R10 | F05 |
| XF-12 | F06←F02, F06←F03 | Cancelar evento publicado: sai da vitrine; em até 10 s confirmados viram `refunded` e pendentes `cancelled`; resposta tardia do gateway não muda nenhum deles. | R02, R11 | F06 |
| XF-13 | F06←F04 | Evento cancelado sai de `GET /api/partner/events` e a compra responde `404 event_not_available`; `GET /tickets` mostra `refunded`/`cancelled`. | R11 | F06 |
| XF-14 | F06←F05 | No check-in de evento cancelado, código confirmado (agora estornado) resulta em `Evento cancelado`. | R10, R11 | F06 |
| XF-15 | F07←F04, F07←F05 | Ingresso comprado pela API passa no check-in e conta em Check-ins e Confirmados do painel. | R10, R12 | F07 |
| XF-16 | F07←F02, F07←F03 | Painel conta vitrine + API; receita usa o preço vigente em cada compra (ex.: 2×R$100 + 1×R$150 = R$ 350,00); vagas = lotação − ocupadas. | R03, R05, R12 | F07 |
| XF-17 | F07←F06 | Após cancelar: Confirmados 0, Pendentes 0, Vagas 0, Receita R$ 0,00, Estornados = confirmados anteriores. | R05, R11, R12 | F07 |

## 8. Rastreabilidade das regras

| Regra | Critérios |
|---|---|
| R01 | AC-F02-01, AC-F02-02 |
| R02 | AC-F02-03, AC-F03-01, AC-F04-02, XF-03, XF-06, XF-12 |
| R03 | AC-F02-07, XF-04, XF-05, XF-16, AC-F07-02 |
| R04 | AC-F02-04, XF-10 |
| R05 | AC-F03-01, AC-F03-03, AC-F03-04, AC-F04-02, XF-03, XF-04, XF-07, XF-16, XF-17 |
| R06 | AC-F03-02, AC-F03-04, AC-F03-07, AC-F03-09, AC-F04-03, XF-02 |
| R07 | AC-F03-05, AC-F03-06, AC-F04-04, XF-07, XF-08 |
| R08 | AC-F03-02, AC-F03-03, XF-09, XF-11 |
| R09 | AC-F03-08, AC-F04-05, XF-02, XF-09 |
| R10 | AC-F05-01, AC-F05-02, XF-10, XF-11, XF-14, XF-15 |
| R11 | AC-F06-01, AC-F06-02, XF-12, XF-13, XF-14, XF-17 |
| R12 | AC-F07-01, AC-F07-02, XF-15, XF-16, XF-17 |
| R13 | AC-F01-06, AC-F02-05, AC-F02-06, XF-01, XF-10 |

## 9. Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual.
- Cadastro de organizador pelo produto (contas vêm da seed).
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real (recarregar a página basta).
- Fuso horário configurável: o produto usa `America/Sao_Paulo` (UTC−03:00) para exibir e interpretar datas.
- Recuperação de senha, edição de perfil, paginação, busca.
- Reembolso financeiro real no estorno (o status `refunded` é o registro).
