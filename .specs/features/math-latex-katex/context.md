# Context & Decisions: LaTeX Math Formulas with KaTeX

## User Direction
O usuário solicitou explicitamente o suporte a fórmulas matemáticas LaTeX / KaTeX (Item 5 da lista de benchmarks), integrando-o ao editor sem abrir mão da prioridade do Markdown e preservando o formato canônico em disco.

## Architectural Decisions
- Adotar o pacote npm `katex` com estilos `katex.min.css`.
- Schema ProseMirror estendido com nós `math_inline` (inline, atom) e `math_block` (block, atom).
- Serializador bidirecional: Markdown GFM `$latex$` e `$$\nlatex\n$$` no disco.
- NodeViews customizados no ProseMirror (`createMathNodeView`) permitindo visualização renderizada pelo KaTeX e alternância interativa para edição do código LaTeX.
