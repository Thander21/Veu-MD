# Feature Specification: AI Chat UX Refinements & Robustness

**Feature Name**: `ai-chat-ux-and-robustness`
**Status**: approved
**Approved**: 2026-11-18 - user: "sim continue"

## Problem Statement

Após a consolidação do Chat IA nativo com terminal PTY e streaming, foram identificados 6 pontos de atenção e oportunidades de melhoria ergonômica e arquitetural:
1. **Inserção no Editor sem Formatação Rica**: Ao clicar em "No Editor" no chat, o texto é injetado como texto puro (`state.schema.text`), exibindo marcações Markdown brutas (`#`, `**`, `-`) no ProseMirror, violando o princípio WYSIWYG do AGENTS.md.
2. **Falta de Continuidade Multi-Turno em CLIs sem flag de sessão**: Provedores como Claude, Gemini e Muse recebem prompts isolados sem histórico anterior, quebrando diálogos contínuos ("resuma o ponto 2 acima").
3. **Ausência de Chips de Ação Rápida Editorial no Empty State**: A tela inicial vazia não apresenta os chips de 1-clique focados na escrita (*Revisar clareza e estilo*, *Resumo em 3 tópicos*, *Estruturar novos tópicos*, *Introdução envolvente*), exigindo digitação manual de comandos repetitivos.
4. **Limite de Buffer de Linha de Comando no Windows**: Anexar documentos longos passa o texto diretamente nos argumentos de linha de comando (`argv`), arriscando ultrapassar o limite de 8.191 a 32.767 caracteres do Win32 `CreateProcessW`.
5. **Falta de Renderização Visual de Mermaid e KaTeX no Chat**: Respostas da IA contendo blocos ````mermaid ```` ou expressões LaTeX são exibidas apenas como texto cinza cru no `AiMessageRenderer`, sem preview gráfico direto antes da inserção.
6. **Ambiguidade entre "Substituir Seleção" vs "Inserir no Cursor" e Falta de Feedback com Aba Fechada**: O botão de inserção é estático ("No Editor"), não indica se substituirá a seleção atual e falha silenciosamente caso nenhuma aba esteja aberta no editor.

## Out of Scope

- Embutir modelos locais de IA (LLMs offline com pesos pesados) no binário desktop.
- Substituir o motor nativo do xterm ou alterar o dual-engine VeuLab/xterm.
- Criar novos parsers de sintaxe externos além do `veuMarkdownParser` e bibliotecas já integradas (`mermaid`, `katex`).

## Assumptions & Open Questions

| Assumption / Question | Chosen default | Rationale |
| :--- | :--- | :--- |
| Como garantir que o texto da IA entre formatado no editor? | Utilizar `veuMarkdownParser.parse(text)` gerando `Slice` para `state.tr.replaceSelection(slice)` | Reutiliza a infraestrutura canônica do Smart Paste, garantindo zero Markdown bruto no corpo WYSIWYG. |
| Como manter histórico para CLIs sem suporte nativo a `-c`? | O `aiChatStore` concatena o histórico dos últimos turnos (últimas 3 a 5 mensagens) no prompt enviado ao CLI | Garante contexto conversacional sem depender de suporte específico de flags em cada CLI local. |
| Como dispor os chips de ação rápida na tela inicial? | Grade de 4 botões compactos de 1-clique com ícones e prompts pré-formatados que anexam a seleção ativa ou documento | Cumpre a diretriz editorial do AGENTS.md oferecendo valor imediato ao escritor. |
| Como proteger contra estouro de linha de comando no Windows? | Quando o prompt anexado exceder 4.000 caracteres, escrever payload em arquivo temporário no cache ou passar via stdin no Rust | Previne erros silenciosos ou falhas de `CreateProcessW` em arquivos volumosos. |
| Como renderizar Mermaid e KaTeX nas mensagens da IA? | Integrar renderização assíncrona sob demanda no `AiMessageRenderer` com botão de visualização gráfica/código | Permite inspeção visual prévia mantendo paridade com as capacidades já existentes no editor. |
| Como comunicar a ação de inserção no editor ao usuário? | Atualizar o rótulo dinamicamente para "Substituir Seleção" se houver seleção, ou "Inserir no Editor", e disparar toast se não houver abas abertas | Fornece feedback claro e previne cliques sem efeito quando nenhuma aba está em edição. |

**Open questions**: none

## User Stories

### US01: Inserção Rica WYSIWYG e Ações Claras no Editor
1. **AIFIX-01**: WHEN the user clicks the insert button on an AI response, THEN the system SHALL parse the markdown content with `veuMarkdownParser` and replace the active selection with rich ProseMirror nodes.
2. **AIFIX-06**: WHEN the user inspects an AI response card, THEN the system SHALL dynamically label the action "Substituir Seleção" if an editor selection exists or "Inserir no Editor" otherwise, and emit a warning toast IF no tab is open.

### US02: Continuidade Conversacional e Resiliência de Linha de Comando
3. **AIFIX-02**: WHEN dispatching a prompt to a CLI provider lacking native session flags, THEN the system SHALL prepend recent conversation history to maintain multi-turn dialogue continuity.
4. **AIFIX-04**: IF an AI prompt with active document context exceeds 4000 characters, THEN the system SHALL transport the payload via stdin or temporary file to prevent Windows argument buffer overflow.

### US03: Ergonomia Editorial e Visualização Gráfica
5. **AIFIX-03**: WHEN the AI assistant panel is opened without messages, THEN the system SHALL display one-click quick action chips for style review, 3-point summary, topic structuring, and engaging introduction.
6. **AIFIX-05**: WHEN an AI response contains Mermaid diagrams or LaTeX formulas, THEN the system SHALL render visual graphics directly within the message card with toggle to source code.

## Requirement Traceability

| ID | Requirement | Priority | Status |
| :--- | :--- | :--- | :--- |
| AIFIX-01 | Inserção rica WYSIWYG no editor ProseMirror convertendo Markdown em nós nativos sem tags brutas | High | verified |
| AIFIX-02 | Continuidade conversacional multi-turno para provedores sem persistência nativa por flag | Medium | verified |
| AIFIX-03 | Chips de ação rápida editorial de 1-clique na tela inicial vazia do Chat IA | High | verified |
| AIFIX-04 | Resiliência contra limite de argumentos de linha de comando no Windows para documentos grandes | High | verified |
| AIFIX-05 | Renderização gráfica direta de diagramas Mermaid e fórmulas LaTeX nas mensagens do Chat IA | Medium | verified |
| AIFIX-06 | Rótulo contextual ("Substituir Seleção" vs "Inserir no Editor") e toast quando nenhuma aba estiver aberta | Medium | verified |
