# Feature Specification: File Watcher, Snapshots & Painel de Ghost Diff

**Feature Name**: `filewatcher-ghost-diff-audit-panel`  
**Item do Backlog**: BL-003 (`.specs/backlog/BL-003-filewatcher-ghost-diff-audit-panel.md`)  
**Status**: verified  
**Created**: 2026-11-22  
**Approved**: 2026-11-22 - user: "sim"  

---

## Problem Statement

Durante o desenvolvimento orquestrado por IA via CLIs no terminal (`claude`, `agy`, `muse`, `codex`), os desenvolvedores não possuem visibilidade imediata de quais arquivos foram modificados pelo agente sem rodar comandos manuais no terminal (`git status`, `git diff`) ou abrir uma IDE pesada como o VS Code (que consome centenas de megabytes de RAM e quebra a proposta de leveza do Véu MD).

Esta feature introduz no Véu MD um módulo de auditoria de código e telemetria:
1. **Telemetria e Diff Nativo em Rust**:
   - Comandos IPC seguros para coletar o status diferencial do workspace (`get_workspace_diff`), sumarizando arquivos tocados, contadores de linhas adicionadas/removidas (`+X / -Y`) e o diff unificado estruturado em blocos (hunks).
2. **Painel de Auditoria SDD (Cockpit de Auditoria)**:
   - Painel modal/gaveta acessível via TopBar e Barra de Status exibindo os arquivos alterados associados à sessão de trabalho.
3. **Visualizador de Ghost Diff & Rollback em 1 Clique**:
   - Renderização limpa e leve do diff lado a lado ou unificado com realce suave do tema ativo (Catppuccin Mocha, Crepúsculo, etc.).
   - Ação de **Rollback em 1 clique** (`rollback_file_changes`) para reverter imediatamente qualquer arquivo indesejado sem precisar abrir o terminal nem digitar comandos Git.

---

## Out of Scope

- Substituir um cliente Git completo de versionamento com visualizador de árvore de histórico de branches (o foco é a auditoria imediata de alterações de sessão da IA).
- Runtimes externos pesados (Prettier, difflib pesada de terceiros); toda a extração é feita nativamente em Rust e com formatador leve TS.

---

## Assumptions & Open Questions

- **A01**: O workspace utiliza Git para controle de versão local. Caso não seja um repositório Git, o sistema exibe estado informando a ausência de Git sem travar o app.
- **A02**: O comando de rollback é pontual por arquivo e deve solicitar confirmação modal leve para prevenir reversão acidental.
- **A03**: A visualização de diff suporta arquivos de código, Markdown e texto puro.

Open questions: none (arquitetura e comandos validados com o usuário).

---

## User Stories

- **US-01**: Como desenvolvedor e auditor de código, quero ver um resumo imediato de quantos arquivos e quantas linhas foram alteradas pela CLI para ter controle total do impacto.
- **US-02**: Como usuário trabalhando com IA, quero clicar em um arquivo modificado e visualizar o **Ghost Diff** com realce de adições e deleções para auditar as mudanças sem abrir o VS Code.
- **US-03**: Como desenvolvedor, se a IA fizer uma modificação errada em um arquivo, quero poder clicar em **Rollback** para reverter imediatamente o arquivo ao estado original com 1 clique.
- **US-04**: Como operador, quero um botão na TopBar e na Barra de Status indicando o número de arquivos pendentes de auditoria (`⚖️ Diff (3)`).

---

## Requirement Traceability

### EARS-01: Extração de Diff do Workspace em Rust
- **Critério**: When requested by the frontend or when workspace files change, the Rust backend shall execute `get_workspace_diff` returning the list of modified, added, and deleted files with addition/deletion counts and unified diff text.

### EARS-02: Rollback Seguro de Arquivo
- **Critério**: When the user triggers rollback for a modified file, the system shall invoke `rollback_file_changes` restoring the file to the HEAD state (or removing it if untracked), updating the diff report and the file tree.

### EARS-03: Botão de Telemetria de Auditoria na UI
- **Critério**: When there are modified files in the active workspace, the TopBar and StatusBar shall render an audit indicator button showing the modified file count (e.g. `Diff (2)`).

### EARS-04: Visualizador de Ghost Diff
- **Critério**: When the user opens the audit panel and selects a modified file, the system shall display the syntax-highlighted unified diff with addition (green) and deletion (red) rows.

### EARS-05: Integração com o Active Task Lock
- **Critério**: While an active task lock is enabled, the audit panel shall highlight whether the modified files belong to the task's allowed scope or constitute an out-of-scope deviation.
