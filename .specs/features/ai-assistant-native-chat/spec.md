# Feature Specification: Native-Feel AI Chat with Active Context & Clean Streaming

**Feature Name**: `ai-assistant-native-chat`
**Status**: in design
**Approved**: 2026-11-13 - user: "sim inicie"

## Problem Statement

O assistente de IA integrado (`AiAssistantPanel`) conecta-se a CLIs locais (`agy`, `claude`, `muse`), porém a experiência visual e a leitura dos subprocessos apresentam limitações:
1. A página inicial do chat exibe apenas um texto estático sem evidenciar o status do chat ativo, versão do CLI, projeto em foco ou contexto do documento em edição (palavras e tokens).
2. O streaming do subprocesso no Rust transmite bytes brutos sem higienização, misturando códigos de escape ANSI de terminal e caracteres de retorno de carro (`\r`).
3. As mensagens no painel são exibidas como texto puro literal sem renderização de Markdown, deixando blocos de código sem realce e sem ações diretas de cópia ou inserção no documento.
4. Faltam blocos visuais de raciocínio (*thinking*) retráteis e cursor pulsante de digitação para proporcionar a experiência fluida e moderna típica de SDKs oficiais (ChatGPT, Claude, Gemini).

## Out of Scope

- Embutir modelos locais de peso (LLMs de múltiplos gigabytes) no binário desktop.
- Substituir a autenticação nativa dos CLIs instalados pelo usuário no sistema operacional.

## Assumptions & Open Questions

| Assumption / Question | Chosen default | Rationale |
| :--- | :--- | :--- |
| Como exibir o contexto ativo na página inicial? | Hero Card dinâmico com badge do CLI, versão, caminho da pasta, nome do arquivo ativo e tokens | Transmite clareza imediata sobre qual modelo e contexto alimentarão a conversa. |
| Como higienizar a saída do terminal/subprocesso? | Pipeline de sanitização com `stripAnsi` e `resolveCarriageReturns` no stream de eventos | Elimina artefatos de terminal garantindo leitura limpa sem códigos ANSI. |
| Como renderizar as mensagens da IA? | Renderizador Markdown modular com blocos de código ricos (cópia e inserção no editor) | Proporciona visual idêntico ao SDK oficial preservando a leveza e performance do Veu MD. |
| Como tratar blocos de pensamento da IA? | Detecção de tags `<thinking>...</thinking>` com container retrátil colapsável | Permite acompanhar o raciocínio sem poluir a resposta final do assistente. |

**Open questions**: none

## User Stories

### US01: Painel Inicial Contextual e Metadados do Chat Ativo
1. **CHAT-01**: When the AI assistant panel is opened without messages, the system shall render an active session hero card displaying the selected provider CLI, connection status, workspace folder, and active document token metrics.
2. **CHAT-02**: While streaming output from the AI subprocess, the system shall sanitize ANSI escape sequences and carriage returns in real time to produce clean textual tokens.

### US02: Renderização Rica estilo SDK, Blocos de Código e Raciocínio
3. **CHAT-03**: When rendering assistant responses, the system shall format markdown elements and provide syntax-styled code blocks with one-click copy and insert-to-editor actions.
4. **CHAT-04**: When assistant output includes reasoning blocks (`<thinking>`), the system shall display a collapsible container with animated streaming indicator during generation.

## Requirement Traceability

| ID | Requirement | Priority | Status |
| :--- | :--- | :--- | :--- |
| CHAT-01 | Hero Card na tela inicial com status do CLI, versão, contexto do arquivo ativo e tokens | High | pending |
| CHAT-02 | Sanitização em tempo real de sequências ANSI e quebras de linha da saída do subprocesso | High | pending |
| CHAT-03 | Renderização Markdown rica com blocos de código estilizados, botões de cópia e inserção | High | pending |
| CHAT-04 | Blocos de pensamento colapsáveis (<thinking>) e cursor pulsante de streaming token-a-token | High | pending |
