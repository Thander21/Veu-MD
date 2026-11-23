# Terminal UX and Legacy Cleanup Specification

**Approved**: 2026-11-23 - user: "sim parovado"

## Problem Statement

O painel de terminal atual exibe os botões `Aprovar`, `Abortar` e `Limpar` no topo sem filtro de contexto, apresenta falha na primeira abertura onde o `xterm.js` carrega sem cores do tema e sem cursor piscante, mantém código legado não utilizado do VeuLab e do Chat IA, e dispara as 4 CLIs de IA diretamente sem permitir escolher entre modo Normal e Full Permission com aviso de risco. Essa refatoração consolida o terminal `xterm.js` como motor único, torna as ações contextuais e ergonômicas, corrige a inicialização visual e garante lançamento seguro das CLIs de IA.

## Goals

- [ ] Mover `Aprovar`, `Abortar` e `Limpar` para o rodapé do terminal, exibindo `Aprovar` apenas em contexto de confirmação pendente e `Abortar` apenas durante execução ativa.
- [ ] Garantir que na primeira abertura do terminal o `xterm.js` carregue imediatamente com as cores do tema ativo e cursor em bloco piscante visível.
- [ ] Remover 100% do código e gatilhos de UI do VeuLab e do Chat IA e atualizar a documentação do repositório (`AGENTS.md` e afins).
- [ ] Exibir modal/card de escolha entre modo Normal e Full Permission (com comando exato e alerta de cuidado) ao clicar em qualquer uma das 4 IAs (`Claude`, `Antigravity`, `Muse`, `Codex`).

## Out of Scope

| Feature | Reason |
| --- | --- |
| Novo motor de terminal alternativo ao xterm.js | Decisão de consolidar exclusivamente no xterm.js |
| Integração via API HTTP direta com provedores de IA | Uso de IA no V.E.U. MD é exclusivamente via CLIs no terminal |
| Alteração de fluxos de editor ProseMirror não ligados ao terminal/Chat IA | Fora do escopo desta refatoração |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Detecção de contexto para `Aprovar` e `Abortar` | Detecção automática por estado do PTY/stdout (decisão/prompt de confirmação para `Aprovar`; execução ativa sem retorno ao prompt para `Abortar`) | Evita botões mortos fora de contexto e reflete estado real do terminal | y |
| Escopo de remoção de VeuLab e Chat IA | Remoção completa de `TerminalVeuPanel`, switcher `xterm/VeuLab`, `AiAssistantPanel`, `AiWizardView`, `AiSettingsView`, `AiMessageRenderer`, `aiChatStore`, `aiProviders`, atalho `Ctrl+L` e gatilhos na TopBar/Sidebar/Terminal | Elimina código morto e alinha UI e documentação | y |
| UI de escolha para as 4 IAs | Card/Modal compacto ao clicar no botão da IA mostrando modo Normal, modo Full Permission, comando exato e alerta de cuidado | Visibilidade clara do comando e do risco antes de executar | y |
| Flags de Full Permission das 4 IAs | `claude --dangerously-skip-permissions`, `agy --dangerously-skip-permissions`, `muse --yolo`, `codex --dangerously-bypass-approvals-and-sandbox` | Comandos específicos confirmados para cada CLI | y |
| Duplicidade do botão Limpar no topo | Manter `Limpar` apenas no rodapé do terminal | Evita duplicação na barra superior de abas | y |

**Open questions:** none - all resolved or logged above

---

## User Stories

### P1: Rodapé Contextual do Terminal (Aprovar, Abortar, Limpar) ⭐ MVP

**User Story**: As a V.E.U. MD user, I want `Aprovar`, `Abortar` and `Limpar` in the terminal footer with `Aprovar` and `Abortar` shown only when contextually needed so that the terminal UI stays clean and prevents accidental actions.

**Why P1**: Melhora diretamente a ergonomia e elimina ruído visual e cliques inválidos no terminal.

**Acceptance Criteria**:

1. The system SHALL render the `Aprovar`, `Abortar`, and `Limpar` action bar in the bottom footer of `TerminalPanel` instead of the top command deck or top tab actions.
2. WHILE the active terminal session has no pending confirmation prompt or decision card, the system SHALL hide the `Aprovar` button.
3. WHEN the active terminal session has a pending decision or stdout matches a confirmation prompt pattern (`[y/N]`, `(y/n)`, `(Y/n)`, `Aprovar?`, `Continue?`, `Proceed?`, `Confirm?`), the system SHALL display the `Aprovar` button in the terminal footer.
4. WHEN the user clicks `Aprovar`, the system SHALL write `y\r` to the active PTY session and clear the pending confirmation state for that session.
5. WHILE the active terminal session is idle at the shell prompt with no running command, the system SHALL hide the `Abortar` button.
6. WHEN a command is running in the active terminal session before returning to the shell prompt, the system SHALL display the `Abortar` button in the terminal footer.
7. WHEN the user clicks `Abortar`, the system SHALL send `\x03` (SIGINT) to the active PTY session.
8. WHEN the user clicks `Limpar` in the terminal footer, the system SHALL clear the active terminal display and reset running/pending contextual states for that session.

**Independent Test**: Abrir o terminal ocioso e verificar apenas `Limpar` no rodapé; executar um comando longo e verificar aparição de `Abortar`; simular prompt `[y/N]` e verificar aparição de `Aprovar`.

---

### P1: Correção de Cores e Cursor Piscante na Primeira Abertura do Terminal ⭐ MVP

**User Story**: As a V.E.U. MD user, I want the terminal to render with full theme colors and a visible blinking cursor the very first time I open it so that I can read output and type immediately without visual glitches.

**Why P1**: Falha visual crítica no primeiro uso que prejudica legibilidade e feedback de foco.

**Acceptance Criteria**:

1. WHEN the terminal panel is opened for the first time in a session, the system SHALL initialize `xterm.js` with `cursorBlink: true`, `cursorStyle: 'block'`, `cursorInactiveStyle: 'block'`, and the active theme's color palette applied.
2. WHEN the terminal container transitions from hidden to visible with positive dimensions (`clientWidth > 0` and `clientHeight > 0`), the system SHALL fit the terminal, refresh the buffer (`term.refresh(0, term.rows - 1)`), clear any stale WebGL texture atlas, and focus the terminal instance.
3. WHILE the terminal is open on first boot, the system SHALL display ANSI colors, background/foreground colors, and the blinking block cursor without requiring manual resize or tab switching.

**Independent Test**: Iniciar o aplicativo com o painel do terminal fechado, abrir o terminal pela primeira vez e inspecionar cores do prompt e cursor piscante visível imediatamente.

---

### P1: Escolha Normal vs Full Permission para as 4 IAs ⭐ MVP

**User Story**: As a V.E.U. MD user, I want clicking any of the 4 AI CLI buttons to ask whether to launch in Normal or Full Permission mode with the exact command and a safety warning so that I never enter unrestricted mode accidentally.

**Why P1**: Segurança operacional ao acionar agentes autônomos no workspace do usuário.

**Acceptance Criteria**:

1. WHEN the user clicks any of the 4 AI buttons (`Claude`, `Antigravity`, `Muse`, `Codex`) in the terminal command deck, the system SHALL open a compact selection modal/card instead of immediately injecting the command.
2. The selection modal/card SHALL display two launch options for the selected AI: `Modo Normal` with the base command (`claude`, `agy`, `muse`, or `codex`) and `Modo Full Permission` with the specific flag command (`claude --dangerously-skip-permissions`, `agy --dangerously-skip-permissions`, `muse --yolo`, or `codex --dangerously-bypass-approvals-and-sandbox`).
3. The selection modal/card SHALL display an explicit caution warning explaining that Full Permission mode bypasses confirmation prompts for file edits and shell commands.
4. WHEN the user selects `Modo Normal` or `Modo Full Permission`, the system SHALL inject the corresponding command followed by `\r` into the active terminal session, focus the terminal, and close the modal/card.
5. WHEN the user presses `Escape` or clicks Cancel/backdrop on the selection modal/card, the system SHALL close the modal/card without writing to the terminal.

**Independent Test**: Clicar em cada um dos 4 botões de IA e verificar a exibição dos comandos exatos e do aviso de cuidado antes de injetar no PTY.

---

### P2: Limpeza Completa de VeuLab e Chat IA e Atualização de Documentação

**User Story**: As a maintainer of V.E.U. MD, I want unused VeuLab and Chat IA code removed and documentation updated so that the codebase stays lean, maintainable, and accurate.

**Why P2**: Reduz complexidade, tamanho do bundle e dívida técnica após consolidação no terminal xterm.js.

**Acceptance Criteria**:

1. The system SHALL remove `TerminalVeuPanel.svelte`, the `terminalEngine` dual-engine state, and the `xterm`/`VeuLab` switcher controls from `TerminalPanel.svelte`.
2. The system SHALL remove `AiAssistantPanel.svelte`, `AiMessageRenderer.svelte`, `AiWizardView.svelte`, `AiSettingsView.svelte`, `aiChatStore.ts`, `aiProviders.ts`, and all Chat IA / Wizard buttons and `Ctrl+L` shortcut triggers from `App.svelte`, `TopBar.svelte`, `ProjectSidebar.svelte`, and `TerminalPanel.svelte`.
3. The system SHALL update `AGENTS.md` (and `README.md` if applicable) to remove VeuLab dual-engine and Chat IA invariants and document the single-engine `xterm.js` terminal, contextual footer actions, and 4-AI launch mode selector.

**Independent Test**: Verificar ausência dos arquivos removidos, ausência de referências em `src/`, build Svelte/Vite/TypeScript limpo e `AGENTS.md` atualizado.

---

## Edge Cases

- IF the user switches between terminal tabs or projects while one tab has a running command and another is idle THEN the system SHALL compute `Aprovar` and `Abortar` visibility strictly from the currently active tab's state.
- IF WebGL context initialization fails or occurs while the terminal container has zero dimensions THEN the system SHALL defer/fallback cleanly to Canvas/DOM renderer and reapply theme colors and cursor blink once visible.
- IF the user clicks an AI launch button when no active terminal session exists THEN the system SHALL ensure a terminal session is spawned before injecting the chosen command.
- IF the user presses `Escape` while the AI launch mode modal is open THEN the system SHALL close the modal and return focus cleanly without sending characters to the PTY.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| TERM-01 | P1: Rodapé Contextual do Terminal | Execute | Verified |
| TERM-02 | P1: Rodapé Contextual do Terminal | Execute | Verified |
| TERM-03 | P1: Correção de Cores e Cursor Piscante | Execute | Verified |
| TERM-04 | P1: Escolha Normal vs Full Permission para as 4 IAs | Execute | Verified |
| CLEAN-01 | P2: Limpeza Completa de VeuLab e Chat IA | Execute | Verified |
| DOC-01 | P2: Limpeza Completa de VeuLab e Chat IA | Execute | Verified |

**Coverage:** 6 total, 6 mapped to tasks, 0 unmapped ✓

---

## Sources

- User request in current session (2026-11-23) - terminal footer contextual buttons, first-open color/cursor fix, VeuLab/Chat IA cleanup, 4-AI launch mode prompt with caution.
- `.specs/features/terminal-ux-and-legacy-cleanup/context.md` - confirmed product decisions.

---

## Success Criteria

- [ ] `Aprovar`, `Abortar` e `Limpar` renderizados no rodapé do terminal, com `Aprovar` e `Abortar` visíveis apenas nos seus respectivos contextos necessários.
- [ ] Primeira abertura do terminal exibe cores do tema e cursor piscante imediatamente sem redimensionamento manual.
- [ ] Zero referências ativas a `TerminalVeuPanel` / `VeuLab` e `AiAssistantPanel` / `Chat IA`, com build TypeScript/Vite e `svelte-check` passando sem erros.
- [ ] Cada uma das 4 IAs (`Claude`, `Antigravity`, `Muse`, `Codex`) solicita escolha entre Normal e Full Permission com comando específico e aviso de cuidado.
- [ ] `AGENTS.md` atualizado refletindo a arquitetura atual.
