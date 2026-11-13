# Feature Specification: Inline Mermaid Diagrams Rendering

**Feature Name**: `mermaid-diagrams-inline`
**Status**: complete
**Approved**: 2026-11-13 - user: "faça o 2, 3e 5"

## Problem Statement

Engenheiros de software, arquitetos e documentadores usam diagramas Mermaid (`flowchart`, `sequenceDiagram`, `classDiagram`, `stateDiagram`, `erDiagram`, etc.) para documentar fluxos de sistemas em arquivos Markdown:
1. A sintaxe de blocos de código ```` ```mermaid ... ``` ```` polui a visualização limpa do documento quando exibida apenas como texto bruto monoespaçado.
2. O editor ProseMirror precisa oferecer renderização visual direta (gráfico vetorial SVG renderizado) integrada ao fluxo WYSIWYG, mantendo fidelidade absoluta ao Markdown canônico GFM no disco.
3. Deve ser possível alternar facilmente entre o modo de visualização gráfica renderizada e a edição do código-fonte Mermaid, além de capturar erros de sintaxe graciosamente sem quebrar a renderização do editor.

## Out of Scope

- Edição visual drag-and-drop de nós gráficos (o foco é a edição textual da DSL Mermaid com preview gráfico instantâneo).
- Compilação server-side de diagramas (todo processamento deve ser 100% local, offline e em tempo real).

## Assumptions & Open Questions

| Assumption / Question | Chosen default | Rationale |
| :--- | :--- | :--- |
| Qual biblioteca de renderização adotar? | `mermaid` oficial (renderização vetorial SVG) com lazy-loading sob demanda | Padrão unânime do GitHub, GitLab e Obsidian, com suporte amplo a todos os tipos de diagramas. |
| Como alternar entre visualização gráfica e edição do código? | Botão de alternância / duplo clique no nó | Permite visualizar o diagrama limpo ou abrir o editor do código-fonte instantaneamente. |
| Como tratar erros de sintaxe Mermaid? | Exibir aviso textual claro com indicação de linha sem interromper a execução do editor | Evita travamento da interface e orienta a correção imediata da sintaxe. |
| Como salvar no disco? | Bloco canônico ```` ```mermaid\n<codigo>\n``` ```` | Padrão 100% compatível com GitHub Flavored Markdown e ferramentas externas. |

**Open questions**: none

## User Stories

### US01: Renderização Gráfica Vetorial de Diagramas Mermaid
1. **MERMAID-01**: When markdown content contains a code block with language `mermaid`, the system shall render the diagram as an interactive vector SVG inline with the document flow.
2. **MERMAID-02**: While viewing rendered Mermaid diagrams, the system shall apply responsive scaling, transparent background and styling harmonized with the active theme.

### US02: Edição Interativa, Resiliência e Preservação no Disco
3. **MERMAID-03**: When interacting with a Mermaid diagram, the system shall provide fluid switching between rendered graphics and source code editing with graceful error handling for invalid syntax.
4. **MERMAID-04**: When saving the document, the system shall serialize Mermaid blocks strictly as standard GFM ```` ```mermaid\n<codigo>\n``` ```` preserving formatting and comments.

## Requirement Traceability

| ID | Requirement | Priority | Status |
| :--- | :--- | :--- | :--- |
| MERMAID-01 | Renderização vetorial SVG inline de blocos de código com linguagem mermaid | High | satisfied |
| MERMAID-02 | Harmonização visual e redimensionamento responsivo com o tema ativo | High | satisfied |
| MERMAID-03 | Alternância entre visualização gráfica e edição do código-fonte com tratamento de erros | High | satisfied |
| MERMAID-04 | Serialização canônica em disco no formato padrão GFM ```mermaid | High | satisfied |
