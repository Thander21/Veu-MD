# Backlog Item: BL-016 — Defeitos de editor e interface

**Assunto**: Editor / UI
**Prioridade**: P2 (Média)
**Status**: Proposto
**Dependências**: Nenhuma
**Origem**: Auditoria de 2026-12-21, fora do escopo de `data-safety-and-terminal-on-demand`.

## Achados

- O botão Citação lança `RangeError` (reproduzido fora do app)
- O Modo Zen não esconde a barra de projetos nem a de status
- Com a tela dividida, o checkbox altera o painel errado
- Sublinhado e marca-texto não voltam ao reabrir (reproduzido fora do app)
- Espaço não fecha o SlashMenu
- Variáveis CSS inexistentes ignoram o tema
- O resultado da busca global não salta para a linha
- O destaque da busca desloca em linhas com acento
- O botão Copiar do terminal, sem seleção, lê só as 30 últimas linhas da tela: num painel alto com pouca saída, não copia nada
- `Ctrl+S` grava a aba do painel primário mesmo com o foco no secundário (visto no código)
- A reversão recusa arquivo marcado com `git add -N`, sem apagar nada (visto no código)
- Trabalho em runspace criado à mão no PowerShell não é detectado ao ocultar o terminal (visto no código)

## Pronto quando

Cada item tem um teste que falha antes da correção e passa depois.
