# Context: Native-Feel AI Chat with Active Context & Clean Streaming

## Architecture & Integration Points

1. **Resolução Robusta de Ferramentas CLI (`src-tauri/src/utils/tool_path.rs`)**:
   - Mapeamento explícito de caminhos no Windows para:
     - `agy`: `%LOCALAPPDATA%\agy\bin\agy.exe` e `%USERPROFILE%\AppData\Local\agy\bin\agy.exe`
     - `claude`: `%USERPROFILE%\.local\bin\claude.exe` e `%APPDATA%\npm\claude.cmd`
     - `muse`: `%LOCALAPPDATA%\Programs\muse\muse.cmd` e `%LOCALAPPDATA%\Programs\muse\muse.exe`
   - Resolução dinâmica com fallback para `where.exe` garantindo que subprocessos encontrem o binário.

2. **Sanitização de Streaming de Subprocesso (`src/lib/components/AiAssistantPanel.svelte`)**:
   - Integração de `stripAnsi` e `resolveCarriageReturns` de `src/lib/utils/ansiParser.ts` ao receber chunks no listener de eventos `ai-stream-${reqId}`.
   - Detecção e extração de blocos `<thinking>...</thinking>` permitindo exibir o raciocínio em gaveta retrátil colapsável.

3. **Hero Card de Sessão Ativa (`src/lib/components/AiAssistantPanel.svelte`)**:
   - Exibição de:
     - Provedor ativo (`activeCliTool`) com badge verde pulsante de status conectado.
     - Caminho da pasta ativa (`currentFolderPath`).
     - Metadados do documento em foco (nome do arquivo, total de palavras e tokens estimados via `estimateTokens`).
     - Botão rápido para anexar o documento inteiro ou a seleção ao input.
     - Badge da memória de sessão ativa (`-c` / contínua).

4. **Componente de Renderização Rica de Mensagens (`src/lib/components/AiMessageRenderer.svelte`)**:
   - Parser de Markdown puro leve:
     - Títulos, negrito, itálico, listas, tabelas e blockquotes.
     - Blocos de código com cabeçalho de linguagem, botão de copiar código e botão de inserção direta no editor ProseMirror.
     - Cursor pulsante animado durante streaming ativo (`isStreaming === true`).

5. **Testes Automatizados (`scripts/test_ai_native_chat.mjs`)**:
   - Validação da sanitização ANSI, detecção de thinking blocks, renderização de blocos de código e dados do Hero Card.
