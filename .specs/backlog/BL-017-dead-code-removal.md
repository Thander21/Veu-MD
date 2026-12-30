# Backlog Item: BL-017 — Remoção de código morto

**Assunto**: Manutenção
**Prioridade**: P3 (Baixa)
**Status**: Proposto
**Dependências**: Nenhuma
**Origem**: Auditoria de 2026-12-21, fora do escopo de `data-safety-and-terminal-on-demand`.

## Achados

- Cerca de 250 linhas: imports sem uso, `tabsStore`, `activeTabIdStore`, `isSwitchingProjectStore`, `updateThemeTag`, cadeia `initialPrompt` do terminal, CSS `.scope-tag` e `ul[data-type="taskList"]`
- `@types/katex` é redundante

O ganho de memória esperado é próximo de zero.

## Pronto quando

Os itens saem sem mudança de comportamento, com `npm test`, `npm run check` e e2e verdes.
