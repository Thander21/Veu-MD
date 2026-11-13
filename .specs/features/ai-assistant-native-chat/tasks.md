# Tasks: Native-Feel AI Chat with Active Context & Clean Streaming

**Approved**: 2026-11-13 - user: "sim inicie"

## Test Coverage Matrix

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| :--- | :--- | :--- | :--- | :--- |
| Tool Path & Sanitizer | unit | Resolução de executáveis e limpeza de códigos ANSI | `src-tauri/src/utils/tool_path.rs` | `npm run check` |
| Hero Card & Context | unit | Exibição de metadados do chat ativo e contagem de tokens | `src/lib/components/AiAssistantPanel.svelte` | `npm run check` |
| Markdown Renderer | unit | Renderização de blocos de código e thinking colapsável | `src/lib/components/AiMessageRenderer.svelte` | `npm run check` |
| Automated Suite | regression | Testes de sanitização, hero card, renderizador e ações | `scripts/test_ai_native_chat.mjs` | `npm test` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| :--- | :--- | :--- |
| Frontend | After UI & component changes | `npm run check` |
| Regression | After logic & script changes | `npm test` |
| Full | Milestone completion | `npm run check && npm test` |

## Execution Plan

```mermaid
graph TD
    T01["T01: Resolucao de Caminhos dos CLIs e Sanitizacao ANSI do Stream"] --> T02["T02: Hero Card da Tela Inicial com Metadados e Contexto Ativo"]
    T02 --> T03["T03: Renderizador Markdown com Blocos de Codigo e Thinking"]
    T03 --> T04["T04: Suite Automatizada de Testes de Regressao Integrada ao Runner"]
```

## Task Breakdown

### T01: [x] Resolução de Caminhos dos CLIs e Sanitização ANSI do Stream
**Where**: `src-tauri/src/utils/tool_path.rs`
**Depends on**: none
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O backend Rust resolve executáveis locais (`agy`, `claude`, `muse`) de forma infalível e o frontend higieniza sequências ANSI e quebras `\r` do stream em tempo real.

### T02: [ ] Hero Card da Tela Inicial com Metadados e Contexto Ativo
**Where**: `src/lib/components/AiAssistantPanel.svelte`
**Depends on**: T01
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: A tela inicial do chat exibe card dinâmico com provedor ativo, status de conexão, pasta de trabalho, metadados do documento e tokens.

### T03: [ ] Renderizador Markdown com Blocos de Código e Thinking
**Where**: `src/lib/components/AiMessageRenderer.svelte`
**Depends on**: T02
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: As respostas da IA são formatadas em Markdown com blocos de código estilizados contendo ações de cópia/inserção e gavetas retráteis para thinking blocks.

### T04: [ ] Suíte Automatizada de Testes de Regressão Integrada ao Runner
**Where**: `scripts/test_ai_native_chat.mjs`
**Depends on**: T03
**Tests**: `npm test`
**Gate**: `npm test`
**Done When**: A suíte `test_ai_native_chat.mjs` valida CHAT-01 a CHAT-04 com 100% de sucesso no `npm test` (21/21 suítes verdes).

## Checks

Build: `npm run build`
Run typecheck: `npm run check`
Run testsuite: `npm test`

**C01** - Hero Card na tela inicial com status do CLI, versão, contexto do arquivo ativo e tokens (CHAT-01)
Proof: run testsuite | PASSOU

**C02** - Sanitização em tempo real de sequências ANSI e quebras de linha da saída do subprocesso (CHAT-02)
Proof: run testsuite | PASSOU

**C03** - Renderização Markdown rica com blocos de código estilizados, botões de cópia e inserção (CHAT-03)
Proof: run typecheck | svelte-check found 0 errors

**C04** - Blocos de pensamento colapsáveis (<thinking>) e cursor pulsante de streaming token-a-token (CHAT-04)
Proof: run testsuite | PASSOU
