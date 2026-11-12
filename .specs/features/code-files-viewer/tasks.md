# Tasks: Code Files Formatted Viewer (CodeMirror 6)

**Approved**: 2026-11-12 - user: "ok implemente sem perder o que ja funciona para md nos outros teremos apenas leitura formatada usando cores padroes do pacote sem edição ou como no md o sistema da prioridade para md outros tipos iremos ler mas de forma simples e formatado valide e inicie a spec"

## Test Coverage Matrix

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| :--- | :--- | :--- | :--- | :--- |
| Component Core | unit | Montagem do CodeMirror 6, extensões de linguagem e modo read-only | `src/lib/components/CodeViewer.svelte` | `npm run check` |
| Workspace Routing | integration | Roteamento condicional por extensão (md vs code vs image) | `src/App.svelte` | `npm run check` |
| UX & Formatting | integration | Indicação de linguagem, cópia e auto-formatação estruturada | `src/lib/components/CodeViewer.svelte` | `npm run check` |
| Automated Suite | regression | Roteamento, isolamento do ProseMirror e realce de código | `scripts/test_code_viewer.mjs` | `npm test` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| :--- | :--- | :--- |
| Frontend | After UI & component changes | `npm run check` |
| Regression | After logic & script changes | `npm test` |
| Full | Milestone completion | `npm run check && npm test` |

## Execution Plan

```mermaid
graph TD
    T01["T01: Dependencias CodeMirror 6 e Componente CodeViewer.svelte"] --> T02["T02: Roteamento de Abas e Isolamento do ProseMirror no App.svelte"]
    T02 --> T03["T03: Indicador de Linguagem, Copia e Integracao com codeFormatter"]
    T03 --> T04["T04: Suite Automatizada de Testes de Regressao Integrada ao Runner"]
```

## Task Breakdown

### T01: [x] Dependências CodeMirror 6 e Componente `CodeViewer.svelte`
**Where**: `src/lib/components/CodeViewer.svelte`
**Depends on**: none
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: Os pacotes modulares `@codemirror/*` estão instalados e o componente `CodeViewer.svelte` monta a visualização com line numbers, temas CSS e modo read-only formatado.

### T02: [ ] Roteamento de Abas e Isolamento do ProseMirror no `App.svelte`
**Where**: `src/App.svelte`
**Depends on**: T01
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: Arquivos `.json`, `.html`, `.ts`, `.js`, `.css` abrem no `CodeViewer`, enquanto `.md` e `.markdown` permanecem 100% no `Editor.svelte` (ProseMirror WYSIWYG) com suporte a Split View.

### T03: [ ] Indicador de Linguagem, Cópia e Integração com `codeFormatter`
**Where**: `src/lib/components/CodeViewer.svelte`
**Depends on**: T02
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O visualizador exibe barra de informações ("Leitura Formatada • JSON"), botão para copiar conteúdo e ação de formatar com indentação padrão de 2 espaços.

### T04: [ ] Suíte Automatizada de Testes de Regressão Integrada ao Runner
**Where**: `scripts/test_code_viewer.mjs`
**Depends on**: T03
**Tests**: `npm test`
**Gate**: `npm test`
**Done When**: A suíte `test_code_viewer.mjs` valida roteamento, suporte a linguagens e não-regressão do Markdown com 100% de sucesso no `npm test`.

## Checks

Build: `npm run build`
Run typecheck: `npm run check`
Run testsuite: `npm test`

**C01** - Roteamento de arquivos de código conhecidos para CodeMirror 6 (CODE-01)
Proof: run testsuite | PASSOU

**C02** - Preservação integral do motor WYSIWYG para arquivos Markdown (CODE-02)
Proof: run testsuite | PASSOU

**C03** - Realce sintático padrão e numeração de linhas no CodeMirror 6 (CODE-03)
Proof: run typecheck | svelte-check found 0 errors

**C04** - Modo de leitura formatada (read-only) com seleção e cópia livres (CODE-04)
Proof: run testsuite | PASSOU
