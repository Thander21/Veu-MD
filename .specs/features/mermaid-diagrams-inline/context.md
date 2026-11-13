# Context: Inline Mermaid Diagrams Rendering

## Architecture & Integration Points

1. **Schema & Node**:
   - `mermaid_block` node no ProseMirror (`src/lib/editor/proseMirrorSetup.ts`):
     - Atributos: `code: { default: '' }`
     - Grupo: `block`, atom: `true`
     - Parser DOM: `<div class="veu-mermaid-container" data-mermaid="...">`
     - Serializador GFM: ```` ```mermaid\n${node.attrs.code}\n```\n\n ````
2. **Parser Inicial & Conversão**:
   - Função `convertMermaidInDoc(doc, schema)` em `proseMirrorSetup.ts` convertendo blocos `code_block` com atributo `params === 'mermaid'` para nós `mermaid_block`.
3. **NodeView Interativo (`src/lib/editor/mermaidNodeView.ts`)**:
   - Renderização via biblioteca `mermaid`:
     - Renderização assíncrona com ID único `mermaid-${Date.now()}-${Math.random()}`.
     - Barra de ferramentas do nó: Botão "Ver Diagrama" / "Editar Código", botão de cópia do SVG e badge "Mermaid".
     - Modo de edição: textarea monoespaçado com auto-redimensionamento e botão de aplicar / atalho `Ctrl + Enter`.
     - Tratamento gracioso de erros: div estilizada com mensagem de erro amigável caso a sintaxe seja inválida, mantendo o editor sempre utilizável.
4. **Estilos e Temas (`src/app.css`)**:
   - `.veu-mermaid-container`: margens, padding, centralização do SVG, fundo translúcido suave compatível com Catppuccin e temas claros/escuros.
5. **Ações de Inserção na UI**:
   - Inserção de template inicial de fluxograma no `SlashMenu.svelte` (`/` -> Diagrama Mermaid).
