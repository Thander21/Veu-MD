# Tasks: Refinamento da Barra Lateral, Árvore de Arquivos e Reordenação de Projetos

**Approved**: 2026-11-22 - user: "sim confirmo"

## Test Coverage Matrix

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| :--- | :--- | :--- | :--- | :--- |
| Code Editor | unit | Edição e foco no CodeViewer / Editor | `src/lib/components/CodeViewer.svelte` | `npm run check` |
| Rust IPC Backend | unit | Comandos de movimentação e revelar no Explorer | `src-tauri/src/commands/fs_cmd.rs` | `npm run check` |
| File Tree Drag & Drop | integration | Drag and drop de arquivos/pastas e árvore | `src/lib/components/FileTreeNode.svelte` | `npm run check` |
| Project Sidebar | unit | Reordenação estável na barra de projetos | `src/lib/components/ProjectSidebar.svelte` | `npm run check` |
| Context Menu & Terminal | integration | Menu estilo VS Code e terminal contextual | `src/App.svelte` | `npm run check` |
| Automated Suite | regression | Validação ponta a ponta dos 6 requisitos | `scripts/test_sidebar_refinement.mjs` | `npm test` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| :--- | :--- | :--- |
| Frontend | After UI & component changes | `npm run check` |
| Regression | After logic & script changes | `npm test` |
| Full | Milestone completion | `npm run check && npm test` |

## Execution Plan

```mermaid
graph TD
    T01["T01: Suporte a Edição no CodeViewer e Foco no Editor"] --> T02["T02: Backend Rust IPC de Movimentação e Revelar no Explorer"]
    T02 --> T03["T03: Drag and Drop de Arquivos e Pastas no Explorer"]
    T03 --> T04["T04: Correcao de Reordenacao por Arrasto na Barra de Projetos"]
    T04 --> T05["T05: Menu de Contexto Completo e Acao de Duplicar Arquivo"]
    T05 --> T06["T06: Terminal Contextualizado na Pasta e Acao Clarificada de IA"]
    T06 --> T07["T07: Suite de Testes Automatizados e Validacao Integrada"]
```

## Task Breakdown

### T01: [x] Suporte a Edição no CodeViewer e Foco Imediato no Editor
**Where**: `src/lib/components/CodeViewer.svelte`
**Depends on**: none
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: Arquivos de código e texto estruturado (`.json`, `.css`, `.js`, `.py`, `.txt`, etc.) abrem no CodeViewer com edição habilitada (`readOnly: false`, `editable: true`), emitem eventos de alteração para salvar no disco, e a criação de arquivos coloca o editor em foco ativo.

### T02: [x] Backend Rust IPC de Movimentação Segura e Revelar no Explorer
**Where**: `src-tauri/src/commands/fs_cmd.rs`
**Depends on**: T01
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: Handlers IPC `move_entry` (com prevenção de movimentação circular e sanitização de caminhos) e `reveal_in_explorer` (`explorer.exe /select,"<path>"`) estão implementados e expostos com sucesso no backend Rust e tipados em `fsService.ts`.

### T03: [x] Drag and Drop de Arquivos e Pastas no Explorer
**Where**: `src/lib/components/FileTreeNode.svelte`
**Depends on**: T02
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: Nós de arquivos e pastas podem ser arrastados sobre pastas de destino na árvore, exibindo highlight visual de drop zone e executando a movimentação atômica no disco com refresh da árvore e abas.

### T04: [x] Correção de Reordenação por Arrasto na Barra de Projetos
**Where**: `src/lib/components/ProjectSidebar.svelte`
**Depends on**: T03
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O conflito de dragstart entre o container `.project-tab-item` e o botão de avatar é eliminado, permitindo reordenação fluida no WebView2 com persistência em `localStorage`.

### T05: [x] Menu de Contexto Completo e Ação de Duplicar Arquivo
**Where**: `src/lib/components/FileContextMenu.svelte`
**Depends on**: T04
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O clique com botão direito em qualquer nó da árvore abre um menu contextual customizado estilo VS Code (Novo Arquivo, Nova Pasta, Duplicar, Renomear `F2`, Excluir `Del`, Copiar Caminho, Copiar Caminho Relativo, Revelar no Explorer e Abrir no Terminal).

### T06: [x] Terminal Contextualizado na Pasta e Ação Clarificada de IA
**Where**: `src/App.svelte`
**Depends on**: T05
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O botão "Abrir terminal aqui" em pastas instancia/navega para a subpasta correspondente no PTY do terminal, e o botão de IA exibe opções claras de copiar contexto e/ou enviar referência para o chat.

### T07: [x] Suíte de Testes Automatizados e Validação Integrada
**Where**: `scripts/test_sidebar_refinement.mjs`
**Depends on**: T06
**Tests**: `npm test`
**Gate**: `npm test`
**Done When**: A suíte `test_sidebar_refinement.mjs` valida os requisitos FILE-01..02, DND-01..03, PROJ-01..02, AI-01, TERM-01 e CTX-01..03 com 100% de sucesso integrado ao `npm test`.

## Checks

Build: `npm run build`
Run typecheck: `npm run check`
Run testsuite: `npm test`

**C01** - Foco e edição habilitada em arquivos criados e abertos no CodeViewer (FILE-01, FILE-02)
Proof: run testsuite | PASSOU

**C02** - Handler IPC Rust seguro para movimentação de arquivos e pastas sem loop (DND-02, DND-03)
Proof: run testsuite | PASSOU

**C03** - Drag and drop de arquivos e pastas na árvore com highlight de pasta alvo (DND-01)
Proof: run typecheck | svelte-check found 0 errors

**C04** - Reordenação estável de avatares de projeto na barra lateral (PROJ-01, PROJ-02)
Proof: run testsuite | PASSOU

**C05** - Menu de contexto completo estilo VS Code com atalhos F2 e Delete (CTX-01)
Proof: run typecheck | svelte-check found 0 errors

**C06** - Ação de revelar arquivo ou pasta no Explorador do Windows via IPC (CTX-02)
Proof: run testsuite | PASSOU

**C07** - Duplicação de arquivos no mesmo diretório com sufixo (CTX-03)
Proof: run testsuite | PASSOU

**C08** - Abertura de terminal contextualizado no CWD da pasta selecionada (TERM-01)
Proof: run testsuite | PASSOU

**C09** - Ação clarificada de IA com opções de contexto e envio ao chat (AI-01)
Proof: run testsuite | PASSOU
