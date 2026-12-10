# Catraca — MVP em modo agente

Venda de ingressos para eventos pequenos. Em construção por waves; veja `AGENTS.md` e `docs/prd.md`.

## Como rodar

Pré-requisitos: Docker, Git e Node.js LTS.

```bash
npm run up      # sobe tudo em http://localhost:3000 (com seed)
npm run down    # derruba
npm run gates   # typecheck + lint + testes
```

## Credenciais da seed

Senha de todas as contas: `catraca123`.

| Conta | E-mail |
|---|---|
| Organizador A | `org.a@catraca.local` |
| Organizador B | `org.b@catraca.local` |
| Participante | `participante@catraca.local` |
