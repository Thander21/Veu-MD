# Context & Decisions: Code Files Formatted Viewer (CodeMirror 6)

## User Direction
O usuário solicitou explicitamente a leitura formatada de arquivos de código conhecidos (`.html`, `.json`, `.ts`, `.js`, `.css` entre outros) usando o **CodeMirror 6**:
- **Prioridade Absoluta ao Markdown**: o editor ProseMirror WYSIWYG permanece 100% inalterado para arquivos `.md` e `.markdown`.
- **Leitura Formatada**: foco em visualização limpa e formatada com as cores padrão do pacote, sem ferramentas intrusivas de edição.
- **Performance e Leveza**: virtualização nativa (+20.000 linhas) sem travamento e sem dependências desnecessárias.

## Decisions Log
- Adotar pacotes modulares `@codemirror/*` dedicados.
- Modo leitura formatada (read-only com seleção e cópia de texto).
- Roteamento discriminado por extensão de arquivo no `App.svelte`.
