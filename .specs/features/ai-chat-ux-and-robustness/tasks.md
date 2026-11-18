# Tasks: AI Chat UX Refinements & Robustness

**Approved**: 2026-11-18 - user: "sim continue"

## Test Coverage Matrix

> Generated from codebase, AGENTS.md, and spec.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| :--- | :--- | :--- | :--- | :--- |
| Editor Rich Insertion | integration | Inserção rica WYSIWYG via `veuMarkdownParser.parse` sem markdown bruto | `src/App.svelte` | `npm run check` |
| CLI Buffer Overflow | unit | Transporte de prompt seguro via stdin para prompts volumosos | `src-tauri/src/commands/ai_cmd.rs` | `npm test` |
| Multi-turn Continuity | unit | Contexto conversacional preservado para CLIs sem `-c` | `src/lib/stores/aiChatStore.ts` | `npm test` |
| Quick Action Chips | unit | 4 chips editoriais no empty state com preenchimento contextual | `src/lib/components/AiAssistantPanel.svelte` | `npm run check` |
| Mermaid & KaTeX Preview | integration | Renderização gráfica direta de diagramas e fórmulas nas mensagens IA | `src/lib/components/AiMessageRenderer.svelte` | `npm run check` |
| Automated Regression | regression | Suíte automatizada validando todos os 6 critérios AIFIX-01 a AIFIX-06 | `scripts/test_ai_chat_ux_and_robustness.mjs` | `npm test` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| :--- | :--- | :--- |
| Frontend | After UI & component changes | `npm run check` |
| Regression | After logic & script changes | `npm test` |
| Full | Milestone completion | `npm run check && npm test` |

## Execution Plan

```mermaid
graph TD
    T01["T01: Insercao Rica WYSIWYG no Editor e Label Contextual (AIFIX-01, AIFIX-06)"] --> T02["T02: Transporte Seguro contra Limite de Linha de Comando Win32 (AIFIX-04)"]
    T02 --> T03["T03: Continuidade Conversacional Multi-Turno no Store (AIFIX-02)"]
    T03 --> T04["T04: Chips de Acao Rapida Editorial no Empty State (AIFIX-03)"]
    T04 --> T05["T05: Renderizacao Grafica de Mermaid e KaTeX no Chat (AIFIX-05)"]
    T05 --> T06["T06: Suite Automatizada de Testes de Regressao e Integracao (AIFIX-01..06)"]
```

## Task Breakdown

### T01: [x] Inserção Rica WYSIWYG no Editor e Label Contextual
**Where**: `src/App.svelte`
**Depends on**: none
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O texto inserido da IA é convertido em nós ricos do ProseMirror via `veuMarkdownParser.parse` sem tags brutas visíveis; o botão indica "Substituir Seleção" se houver seleção ou "Inserir no Editor", emitindo toast caso nenhuma aba esteja aberta (AIFIX-01, AIFIX-06).

### T02: [x] Transporte Seguro contra Limite de Linha de Comando Win32
**Where**: `src-tauri/src/commands/ai_cmd.rs`
**Depends on**: T01
**Tests**: `npm test`
**Gate**: `npm test`
**Done When**: Prompts com documentos volumosos (> 4000 caracteres) são transportados com segurança via stdin com `cmd.stdin(Stdio::piped())` eliminando riscos de estouro de argumentos no Win32 / `cmd.exe` (AIFIX-04).

### T03: [ ] Continuidade Conversacional Multi-Turno no Store
**Where**: `src/lib/stores/aiChatStore.ts`
**Depends on**: T02
**Tests**: `npm test`
**Gate**: `npm test`
**Done When**: O store mantém continuidade em provedores que não possuem persistência nativa por flag de sessão através da anexação do histórico dos turnos recentes no prompt (AIFIX-02).

### T04: [ ] Chips de Ação Rápida Editorial no Empty State
**Where**: `src/lib/components/AiAssistantPanel.svelte`
**Depends on**: T03
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: A tela inicial vazia exibe 4 chips de 1-clique focados na escrita (*Revisar clareza e estilo*, *Resumo em 3 tópicos*, *Estruturar novos tópicos*, *Introdução envolvente*) com auto-anexo contextual do documento ou seleção (AIFIX-03).

### T05: [ ] Renderização Gráfica de Mermaid e KaTeX no Chat
**Where**: `src/lib/components/AiMessageRenderer.svelte`
**Depends on**: T04
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: Blocos `mermaid` e expressões LaTeX nas mensagens da IA são renderizados graficamente direto no card de mensagem com botão de alternância para o código-fonte (AIFIX-05).

### T06: [ ] Suíte Automatizada de Testes de Regressão e Integração
**Where**: `scripts/test_ai_chat_ux_and_robustness.mjs`
**Depends on**: T05
**Tests**: `npm test`
**Gate**: `npm test`
**Done When**: A suíte automatizada `test_ai_chat_ux_and_robustness.mjs` valida todos os 6 requisitos (AIFIX-01 a AIFIX-06) e passa com 100% no runner principal `run_all_tests.mjs`.

## Checks

**Build**: `npm run check`
**Run testsuite**: `node scripts/run_all_tests.mjs`

**C01** - Inserção rica WYSIWYG convertendo Markdown para nós nativos (AIFIX-01)
Proof: run testsuite | PASSOU

**C02** - Continuidade conversacional para CLIs sem persistência nativa (AIFIX-02)
Proof: run testsuite | PASSOU

**C03** - Chips de ação rápida editorial no empty state do Chat IA (AIFIX-03)
Proof: run testsuite | PASSOU

**C04** - Resiliência contra limite de argumentos de linha de comando no Windows (AIFIX-04)
Proof: run testsuite | PASSOU

**C05** - Renderização visual de diagramas Mermaid e fórmulas LaTeX no Chat IA (AIFIX-05)
Proof: run testsuite | PASSOU

**C06** - Rótulo dinâmico de inserção e feedback com aba fechada (AIFIX-06)
Proof: run testsuite | PASSOU
