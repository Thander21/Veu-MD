# Feature Specification: Polimento de Leitura MD, Diagramas Mermaid, Cursor do Terminal, Modal Próprio e Auditoria de Componentes

**Feature Name**: `editor-flow-terminal-cursor-and-buttons`
**Status**: complete
**Approved**: 2026-11-20 - user: "2 ok 3 sim, e ajsute para poder reordenar os projetos na barra de projetos arrastanto os icones de projeto, atalho de terminal estas ok como esta. o botao de novo aruqivo ou pasta abre a janela padrao do navegador temos que ter uma nossa, o bota de refresh nao se se funciona pois nao mostra nenhuma animação e o botao de fechar projeto ou com o botao direto deve confirmar se pode fechar, em um janela nossa validar se outras funcoes usam janela do navegador ao invez de uma janepla pop nossa personalizada e valide se os compoentes criados estao sendo reutilizados corretamente ou estmaos recriando tudo duplicado"

## Problem Statement

Quatro aspectos fundamentais de experiência, ergonomia e arquitetura visual foram refinados:

1. **Diagramas Mermaid e Leitura do Markdown**:
   - Eliminação de atores com caixas brancas estouradas e mensagens pretas sobre fundo escuro nos diagramas Mermaid (Sequence e Flowchart).
   - Normalização de margens de parágrafos em listas (`li > p`), checklists limpas sem marcadores duplicados, imagens com contenção de 100% e tabelas com bordas refinadas.

2. **Cursor do Terminal no Boot**:
   - Correção de geometria do cursor de bloco (remoção de `cursorWidth: 2`), sincronização com `document.fonts.ready` e re-renderização garantida ao focar ou clicar.

3. **Substituição Total de Diálogos do Navegador (`prompt`, `confirm`, `alert`) por Modal Próprio**:
   - O app utilizava `prompt()` para novo arquivo, nova pasta e renomear; `confirm()` para excluir e criar notas; e fechamento direto de projeto sem confirmação.
   - Implementação de um componente modal nativo reutilizável `VeuModal.svelte` para todas as ações de entrada, confirmação e alerta.

4. **Feedback de Refresh e Reordenação de Projetos**:
   - Adicionada animação de rotação contínua (`spin-animation`) no botão de Atualizar Árvore (`RefreshCw`).
   - Implementado drag-and-drop HTML5 nativo nos avatares de projetos com salvamento em `localStorage`.
   - Confirmação de fechamento de projeto via `VeuModal` tanto no clique com botão direito no avatar quanto no botão `X` do Explorer.

## User Stories & Acceptance Criteria (EARS)

### US01: Diálogos Modais Próprios e Confirmação de Fechamento
1. **MODAL-01**: When creating a new file, folder, or renaming an item, the system shall display the custom `VeuModal` prompt dialog with keyboard shortcuts (`Enter` to submit, `Esc` to cancel) instead of the browser native `prompt()`.
2. **MODAL-02**: When closing a project via context menu or explorer toolbar, the system shall present a confirmation dialog asking the user to confirm before removing the project workspace.
3. **MODAL-03**: When deleting entries or creating wiki-links, the system shall invoke `openConfirmModal` with custom styling instead of `confirm()`.

### US02: Animação e Feedback Visual de Ações
4. **FEEDBACK-01**: When the user clicks the refresh tree button, the system shall animate the `RefreshCw` icon with a smooth spin rotation for at least 550ms.
5. **FEEDBACK-02**: When theme JSON import fails, the system shall show an inline status banner instead of browser `alert()`.

### US03: Reordenação e Diagramas Mermaid
6. **MERMAID-01**: When rendering sequence and flowcharts, the system shall apply Catppuccin dark styling with legible light text (`#cdd6f4`) and accent borders.
7. **PROJECTS-01**: When dragging and dropping project tabs, the system shall update and persist project order.

## Requirement Traceability

| ID | Requirement | Priority | Status |
| :--- | :--- | :--- | :--- |
| MODAL-01 | Modal nativo `VeuModal.svelte` para novo arquivo, pasta e renomear | High | satisfied |
| MODAL-02 | Confirmação de fechamento de projeto (botão direito e botão X) via modal próprio | High | satisfied |
| MODAL-03 | Eliminação de 100% dos `prompt()`, `confirm()` e `alert()` nativos do navegador | High | satisfied |
| FEEDBACK-01 | Animação de rotação suave no botão de Atualizar Árvore (`RefreshCw`) | Medium | satisfied |
| FEEDBACK-02 | Notificação em banner no drawer de temas sem `alert()` | Low | satisfied |
| MERMAID-01 | Correção completa de contraste em diagramas Mermaid | High | satisfied |
| PROJECTS-01 | Drag-and-drop de reordenação de projetos na barra ultra-slim | High | satisfied |
