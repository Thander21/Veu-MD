# Backlog Item: BL-013 — Memória retida e trabalho repetido

**Assunto**: Desempenho
**Prioridade**: P2 (Média)
**Status**: Proposto
**Dependências**: Nenhuma
**Origem**: Auditoria de 2026-12-21, fora do escopo de `data-safety-and-terminal-on-demand`.

## Achados

- Todas as abas são lidas no boot e retidas por projeto visitado
- Árvore completa por projeto, mais uma cópia para o Ctrl+P fechado
- `git status` repetido a cada save, foco e troca de projeto
- `activeEditorView` nunca volta a `null` em `App.svelte`
- Diffs retidos após fechar o modal de auditoria
- Comandos Rust síncronos na thread principal

Todos vistos no código, sem medição.

## Pronto quando

Cada item foi medido antes e depois, e corrigido ou descartado com o número.
