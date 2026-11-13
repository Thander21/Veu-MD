# Tasks: Modern xterm Resilience, Lifecycle & Cold Start

**Approved**: 2026-11-13 - user: "ok aplique todos os itens na spec nova"

## Test Coverage Matrix

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| :--- | :--- | :--- | :--- | :--- |
| App Bootstrap | unit | Sincronização de estado síncrono no cold start | `src/App.svelte` | `npm run check` |
| Terminal Lifecycle | unit | Medição de dimensões positivas e inicialização segura | `src/lib/components/TerminalPanel.svelte` | `npm run check` |
| Renderer & Addons | integration | Fallback triplo (WebGL/Canvas/DOM) e WebLinks | `src/lib/components/TerminalPanel.svelte` | `npm run check` |
| Automated Suite | regression | Testes automatizados de resiliência e contratos de layout | `scripts/test_architecture_resilience.mjs` | `npm test` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| :--- | :--- | :--- |
| Frontend | After UI & component changes | `npm run check` |
| Regression | After logic & script changes | `npm test` |
| Full | Milestone completion | `npm run check && npm test` |

## Execution Plan

```mermaid
graph TD
    T01["T01: Estado Sincrono no Boot e Medicao Positiva de Dimensoes"] --> T02["T02: Camada Tripla de Renderizacao com Canvas Fallback e WebLinks"]
    T02 --> T03["T03: Repainting Forcado com refresh e Retries Adaptativos de Layout"]
    T03 --> T04["T04: Suite Automatizada de Testes de Regressao e Validacao Arquitetural"]
```

## Task Breakdown

### T01: [x] Estado Síncrono no Boot e Medição Positiva de Dimensões
**Where**: `src/lib/components/TerminalPanel.svelte`
**Depends on**: none
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O estado do terminal restaura de forma síncrona no boot e o `term.open()` só é invocado após o contêiner atingir dimensões positivas de layout.

### T02: [x] Camada Tripla de Renderização com Canvas Fallback e WebLinks
**Where**: `src/lib/components/TerminalPanel.svelte`
**Depends on**: T01
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O xterm integra aceleradores WebGL e Canvas oficial com fallback gracioso em `onContextLoss`, além de links web clicáveis com `WebLinksAddon`.

### T03: [x] Repainting Forçado com `refresh()` e Retries Adaptativos de Layout
**Where**: `src/lib/components/TerminalPanel.svelte`
**Depends on**: T02
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O buffer visível do xterm sofre repainting forçado via `term.refresh()` em cada redimensionamento e o painel executa retries adaptativos no cold start.

### T04: [x] Suíte Automatizada de Testes de Regressão e Validação Arquitetural
**Where**: `scripts/test_architecture_resilience.mjs`
**Depends on**: T03
**Tests**: `npm test`
**Gate**: `npm test`
**Done When**: A suíte `test_architecture_resilience.mjs` valida XTERM-01 a XTERM-04 com 100% de sucesso no `npm test` (20/20 suítes verdes).

## Checks

Build: `npm run build`
Run typecheck: `npm run check`
Run testsuite: `npm test`

**C01** - Inicialização síncrona do estado do terminal no cold start impedindo montagens com dimensões zero (XTERM-01)
Proof: run testsuite | PASSOU

**C02** - Aferição e retries adaptativos de layout garantindo dimensões positivas antes de term.open() (XTERM-02)
Proof: run testsuite | PASSOU

**C03** - Camada tripla de aceleração gráfica resiliente com fallback (WebGL -> Canvas -> DOM) e onContextLoss (XTERM-03)
Proof: run typecheck | svelte-check found 0 errors

**C04** - Suporte oficial a links HTTP/HTTPS clicáveis via WebLinksAddon e repainting contínuo com term.refresh() (XTERM-04)
Proof: run testsuite | PASSOU
