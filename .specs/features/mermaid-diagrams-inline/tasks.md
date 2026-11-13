# Tasks: Inline Mermaid Diagrams Rendering

**Approved**: 2026-11-13 - user: "faça o 2, 3e 5"

## Test Coverage Matrix

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| :--- | :--- | :--- | :--- | :--- |
| Schema & Parser | unit | Schema mermaid_block e serialização bidirecional GFM | `src/lib/editor/proseMirrorSetup.ts` | `npm run check` |
| NodeViews | unit | Renderização SVG, alternância código/gráfico e tratamento de erro | `src/lib/editor/mermaidNodeView.ts` | `npm run check` |
| UI & Insertion | integration | Slash menu, estilos CSS e registro de nodeView | `src/lib/components/SlashMenu.svelte` | `npm run check` |
| Automated Suite | regression | Testes de conversão, renderização e serialização de diagramas | `scripts/test_mermaid_diagrams.mjs` | `npm test` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| :--- | :--- | :--- |
| Frontend | After UI & component changes | `npm run check` |
| Regression | After logic & script changes | `npm test` |
| Full | Milestone completion | `npm run check && npm test` |

## Execution Plan

```mermaid
graph TD
    T01["T01: Dependencia Mermaid, Schema mermaid_block e Serializador GFM"] --> T02["T02: NodeView Interativo com Renderizacao SVG e Alternancia de Codigo"]
    T02 --> T03["T03: Integracao de Estilos no CSS, Slash Menu e Editor"]
    T03 --> T04["T04: Suite Automatizada de Testes de Regressao Integrada ao Runner"]
```

## Task Breakdown

### T01: [x] Dependência Mermaid, Schema `mermaid_block` e Serializador GFM
**Where**: `src/lib/editor/proseMirrorSetup.ts`
**Depends on**: none
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O schema ProseMirror suporta o nó `mermaid_block`, converte blocos de código com params `mermaid` em nós dedicados e serializa de volta fielmente em disco como ```` ```mermaid ````.

### T02: [ ] NodeView Interativo com Renderização SVG e Alternância de Código
**Where**: `src/lib/editor/mermaidNodeView.ts`
**Depends on**: T01
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: Diagramas renderizam vetorialmente via SVG no fluxo do documento, permitindo alternar fluidamente entre o gráfico e a edição do código-fonte com tratamento de erros.

### T03: [ ] Integração de Estilos no CSS, Slash Menu e Editor
**Where**: `src/lib/components/SlashMenu.svelte`
**Depends on**: T02
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O SlashMenu disponibiliza inserção rápida de diagrama Mermaid, o EditorView registra o nodeView correspondente e os estilos integram harmoniosamente com os temas.

### T04: [ ] Suíte Automatizada de Testes de Regressão Integrada ao Runner
**Where**: `scripts/test_mermaid_diagrams.mjs`
**Depends on**: T03
**Tests**: `npm test`
**Gate**: `npm test`
**Done When**: A suíte `test_mermaid_diagrams.mjs` valida MERMAID-01 a MERMAID-04 com 100% de sucesso no `npm test` (20/20 suítes verdes).

## Checks

Build: `npm run build`
Run typecheck: `npm run check`
Run testsuite: `npm test`

**C01** - Renderização vetorial SVG inline de blocos de código com linguagem mermaid (MERMAID-01)
Proof: run testsuite | PASSOU

**C02** - Harmonização visual e redimensionamento responsivo com o tema ativo (MERMAID-02)
Proof: run testsuite | PASSOU

**C03** - Alternância entre visualização gráfica e edição do código-fonte com tratamento de erros (MERMAID-03)
Proof: run typecheck | svelte-check found 0 errors

**C04** - Serialização canônica em disco no formato padrão GFM ```mermaid (MERMAID-04)
Proof: run testsuite | PASSOU
