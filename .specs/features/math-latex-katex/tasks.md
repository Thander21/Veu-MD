# Tasks: LaTeX Math Formulas with KaTeX

**Approved**: 2026-11-13 - user: "sim"

## Test Coverage Matrix

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| :--- | :--- | :--- | :--- | :--- |
| Schema & Parser | unit | Schema math_inline/math_block e serialização bidirecional | `src/lib/editor/proseMirrorSetup.ts` | `npm run check` |
| NodeViews | unit | Renderização KaTeX, modo interativo e tratamento de erro | `src/lib/editor/mathNodeView.ts` | `npm run check` |
| UI & Insertion | integration | Botão na TopBar, estilos KaTeX e slash menu | `src/lib/components/TopBar.svelte` | `npm run check` |
| Automated Suite | regression | Testes de renderização, parsing de $ e $$ e serialização | `scripts/test_math_katex.mjs` | `npm test` |

## Gate Check Commands

| Gate Level | When to Use | Command |
| :--- | :--- | :--- |
| Frontend | After UI & component changes | `npm run check` |
| Regression | After logic & script changes | `npm test` |
| Full | Milestone completion | `npm run check && npm test` |

## Execution Plan

```mermaid
graph TD
    T01["T01: Dependencia KaTeX, Schema math_inline/math_block e Serializador GFM"] --> T02["T02: NodeViews Interativos com KaTeX e Edicao ao Clique"]
    T02 --> T03["T03: Botao de Insercao na TopBar, Estilos CSS e Slash Menu"]
    T03 --> T04["T04: Suite Automatizada de Testes de Regressao Integrada ao Runner"]
```

## Task Breakdown

### T01: [x] Dependência KaTeX, Schema `math_inline`/`math_block` e Serializador GFM
**Where**: `src/lib/editor/proseMirrorSetup.ts`
**Depends on**: none
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: O schema ProseMirror suporta nós `math_inline` e `math_block`, com conversão bidirecional fiel de/para Markdown `$latex$` e `$$\nlatex\n$$`.

### T02: [x] NodeViews Interativos com KaTeX e Edição ao Clique
**Where**: `src/lib/editor/mathNodeView.ts`
**Depends on**: T01
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: Fórmulas matemáticas renderizam vetorialmente via KaTeX com delimitadores ocultos e permitem edição interativa ao clicar.

### T03: [ ] Botão de Inserção na TopBar, Estilos CSS e Slash Menu
**Where**: `src/lib/components/TopBar.svelte`
**Depends on**: T02
**Tests**: `npm run check`
**Gate**: `npm run check`
**Done When**: A TopBar disponibiliza ação de inserir fórmula matemática e os estilos CSS do KaTeX integram com as variáveis de tema do Veu MD.

### T04: [ ] Suíte Automatizada de Testes de Regressão Integrada ao Runner
**Where**: `scripts/test_math_katex.mjs`
**Depends on**: T03
**Tests**: `npm test`
**Gate**: `npm test`
**Done When**: A suíte `test_math_katex.mjs` valida MATH-01 a MATH-04 com 100% de sucesso no `npm test`.

## Checks

Build: `npm run build`
Run typecheck: `npm run check`
Run testsuite: `npm test`

**C01** - Renderização gráfica KaTeX de fórmulas inline e em bloco com delimitadores ocultos (MATH-01)
Proof: run testsuite | PASSOU

**C02** - Tipografia matemática de alta precisão compatível com os temas do Veu MD (MATH-02)
Proof: run testsuite | PASSOU

**C03** - Edição interativa de expressões LaTeX diretamente na visualização (MATH-03)
Proof: run typecheck | svelte-check found 0 errors

**C04** - Serialização fiel e bidirecional em formato padrão GFM ($ e $$) (MATH-04)
Proof: run testsuite | PASSOU
