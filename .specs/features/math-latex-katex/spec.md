# Feature Specification: LaTeX Math Formulas with KaTeX

**Feature Name**: `math-latex-katex`
**Status**: complete
**Approved**: 2026-11-13 - user: "sim"

## Problem Statement

Escritores científicos, acadêmicos, estudantes e desenvolvedores necessitam redigir e visualizar fórmulas matemáticas complexas em seus documentos Markdown:
1. Notações cruas em LaTeX como `$E = mc^2$` ou `$$\sum_{i=1}^n i = \frac{n(n+1)}{2}$$` poluem a leitura quando exibidas como texto plano.
2. O editor WYSIWYG do Veu MD exige a ocultação dos delimitadores brutos `$` e `$$`, exibindo fórmulas renderizadas com tipografia matemática de alta qualidade.
3. No disco, a serialização deve permanecer 100% canônica em Markdown GFM padrão com delimitadores `$` e `$$`, garantindo interoperabilidade com GitHub, Typora e Obsidian.

## Out of Scope

- Renderizadores pesados de computação algébrica simbólica (ex: SymPy, CAS).
- Suporte a pacotes LaTeX não suportados pelo KaTeX nativo.

## Assumptions & Open Questions

| Assumption / Question | Chosen default | Rationale |
| :--- | :--- | :--- |
| Qual biblioteca de renderização matemática adotar? | KaTeX (<100 KB, síncrono e de alta performance) | Rende fórmulas instantaneamente sem eval e alinhado ao critério anti-bloat do Veu MD. |
| Como editar uma fórmula já inserida? | Clique para modo de edição interativo com preview ao vivo | Ergonomia fluida sem exigir painéis externos complexos. |
| Como tratar fórmulas com erros de sintaxe LaTeX? | Exibir indicador sutil em vermelho com mensagem de erro sem travar o editor | Previne falhas de renderização e auxilia na correção rápida. |
| Como serializar no disco? | `$latex$` para inline e `$$\nlatex\n$$` para blocos | Padrão unânime do GitHub Flavored Markdown e ferramentas de documentação. |

**Open questions**: none

## User Stories

### US01: Visualização WYSIWYG e Tipografia Matemática
1. **MATH-01**: When markdown content containing inline math `$latex$` or block math `$$latex$$` is loaded, the system shall render the formula using KaTeX with delimiters hidden.
2. **MATH-02**: While viewing rendered formulas, the system shall display crisp mathematical typography matching the active application theme.

### US02: Edição Interativa e Preservação no Disco
3. **MATH-03**: When the user clicks or focuses a formula, the system shall enable inline editing of the LaTeX expression with immediate re-rendering.
4. **MATH-04**: When saving the document, the system shall serialize formulas strictly as standard GFM `$latex$` and `$$\nlatex\n$$` without data loss.

## Requirement Traceability

| ID | Requirement | Priority | Status |
| :--- | :--- | :--- | :--- |
| MATH-01 | Renderização gráfica KaTeX de fórmulas inline e em bloco com delimitadores ocultos | High | satisfied |
| MATH-02 | Tipografia matemática de alta precisão compatível com os temas do Veu MD | High | satisfied |
| MATH-03 | Edição interativa de expressões LaTeX diretamente na visualização | High | satisfied |
| MATH-04 | Serialização fiel e bidirecional em formato padrão GFM ($ e $$) | High | satisfied |
