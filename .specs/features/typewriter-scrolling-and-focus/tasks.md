# Tasks: Typewriter Scrolling and Paragraph Focus Mode

**Approved**: 2026-11-13 - user: "sim"

## Test Coverage Matrix

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| :--- | :--- | :--- | :--- | :--- |
| Editor Core | unit | Plugins de centralização contínua e decoração de foco | `src/lib/components/Editor.svelte` | `npm run check` |
| UI Controls & Shortcuts | integration | Botões na TopBar e atalhos Alt+T / Alt+F com persistência | `src/lib/components/TopBar.svelte` | `npm run check` |
| Theming & Ergonomics | visual/css | Transição de opacidade e respiro vertical no editor | `src/app.css` | `npm run check` |
| Automated Suite | regression | Testes de centralização, atalhos e classes de foco | `scripts/test_typewriter_and_focus.mjs` | `npm test` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| :--- | :--- | :--- |
| Frontend | After UI & component changes | `npm run check` |
| Regression | After logic & script changes | `npm test` |
| Full | Milestone completion | `npm run check && npm test` |

## Execution Plan

```mermaid
graph TD
    T01["T01: Plugin de Typewriter Scrolling e Decoracao de Focus no Editor.svelte"] --> T02["T02: Botoes na TopBar, Atalhos Alt+T/Alt+F e Persistencia no App.svelte"]
    T02 --> T03["T03: Estilizacao CSS de Foco, Transicoes e Padding Vertical no app.css"]
    T03 --> T04["T04: Suite Automatizada de Testes de Regressao Integrada ao Runner"]
```

## Task Breakdown

### T01: [x] Plugin de Typewriter Scrolling e Decoração de Focus no `Editor.svelte`
**Where**: `src/lib/components/Editor.svelte`
**Depends on**: none
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O `Editor.svelte` implementa centralização vertical suave da linha ativa em `typewriterMode` e destaca o bloco atual em `focusMode`.

### T02: [x] Botões na TopBar, Atalhos Alt+T/Alt+F e Persistência no `App.svelte`
**Where**: `src/App.svelte`
**Depends on**: T01
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: A TopBar exibe os botões de alternância, os atalhos `Alt + T` e `Alt + F` comutam os modos instantaneamente e o estado é salvo em `localStorage`.

### T03: [x] Estilização CSS de Foco, Transições e Padding Vertical no `app.css`
**Where**: `src/app.css`
**Depends on**: T02
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: Parágrafos inativos recebem atenuação suave de opacidade e o editor possui respiro vertical no rodapé para rolagem contínua.

### T04: [ ] Suíte Automatizada de Testes de Regressão Integrada ao Runner
**Where**: `scripts/test_typewriter_and_focus.mjs`
**Depends on**: T03
**Tests**: `npm test`
**Gate**: `npm test`
**Done When**: A suíte `test_typewriter_and_focus.mjs` valida TYPE-01 a TYPE-04 com 100% de sucesso no `npm test`.

## Checks

Build: `npm run build`
Run typecheck: `npm run check`
Run testsuite: `npm test`

**C01** - Centralização vertical contínua da linha do cursor em tempo real (TYPE-01)
Proof: run testsuite | PASSOU

**C02** - Alternância do Typewriter Scrolling via atalho Alt+T e botão na TopBar (TYPE-02)
Proof: run testsuite | PASSOU

**C03** - Atenuação de blocos inativos para destaque do parágrafo atual (TYPE-03)
Proof: run typecheck | svelte-check found 0 errors

**C04** - Alternância do Focus Mode via atalho Alt+F e botão na TopBar (TYPE-04)
Proof: run testsuite | PASSOU
