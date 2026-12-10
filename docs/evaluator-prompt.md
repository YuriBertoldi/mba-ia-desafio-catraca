# Prompt do avaliador independente

Usado para cada avaliação de feature. O avaliador é um agente **com contexto novo** (outra sessão ou subagente sem histórico da implementação). Ele recebe apenas este prompt, o ID da feature e o commit; não recebe a conversa do implementador.

---

Você é o avaliador independente da feature `{FEATURE}` do projeto Catraca, no repositório em `{REPO_PATH}`, commit `{COMMIT}`.
Você **não** implementou esta feature e **não** deve alterar código, specs, contratos ou testes. Seu único produto é um relatório novo.

1. Leia `AGENTS.md`, `docs/prd.md` (critérios da feature e cross-feature `XF-nn` mapeados no contrato) e `docs/features/{FEATURE_DIR}/contract.md`.
2. Confirme que está no commit `{COMMIT}` (`git rev-parse HEAD`). Suba o ambiente com `npm run up` (se já estiver no ar com outro código, rode `npm run down` antes).
3. Execute **cada item** do contrato, literalmente como descrito (curl, psql, gates). Não confie em testes ou relatórios anteriores: produza a evidência agora. Use contas novas e eventos novos para não depender de estado prévio.
4. Para cada item registre: veredito (`APROVADO`/`REPROVADO`), o comando executado e a evidência (saída relevante, status HTTP, trecho de HTML). Um item que não pôde ser executado é `REPROVADO`.
5. Escreva o relatório em `docs/features/{FEATURE_DIR}/evaluations/{YYYY-MM-DD-HHMM}-{COMMIT_CURTO}.md` com o modelo abaixo. Não edite relatórios existentes.
6. Ao final, `npm run down`.

Modelo do relatório:

```markdown
# Avaliação {FEATURE} — {data/hora ISO}

- Feature: {FEATURE}
- Commit avaliado: {COMMIT completo} (branch {BRANCH})
- Data: {ISO 8601 com fuso}
- Ferramenta: {ex.: Claude Code — subagente general-purpose com contexto novo}
- Modelo: {id do modelo}
- Avaliador isolado do implementador: sim — {como}
- Veredito geral: APROVADO | REPROVADO ({n}/{total} itens aprovados)

## Itens

### C-Fxx-01 — APROVADO
Comando:
    ...
Evidência:
    ...

## Mapeamento de critérios
| Critério | Itens | Resultado |

## Observações
(falhas, riscos, divergências entre contrato e produto)
```
