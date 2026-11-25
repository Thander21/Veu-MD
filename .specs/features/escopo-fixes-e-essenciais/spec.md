# Escopo Fixes, Limpeza e Essenciais Core Specification

**Approved**: 2026-11-25 - user: "sim aprovado"

## Problem Statement

O backlog [03-escopo-fixes-e-essenciais.md](../../backlog/03-escopo-fixes-e-essenciais.md) consolida 17 itens divididos em remoção de código morto/órfão (`CLN-01` a `CLN-06`), correções de bugs e invariantes do `AGENTS.md` (`FIX-01` a `FIX-07`) e funcionalidades essenciais do escopo core (`FEAT-01` a `FEAT-04`). Embora 16 desses itens já tenham sido implementados no código-fonte, falta concluir a remoção do script legado `scripts/test_ipc_and_ringbuffer.mjs` (`CLN-03`) e formalizar a especificação e as provas automatizadas determinísticas para todos os 17 requisitos.

## Goals

- [ ] Concluir 100% da limpeza de código morto e scripts órfãos (`CLN-01` a `CLN-06`), removendo `scripts/test_ipc_and_ringbuffer.mjs` e sua referência em `scripts/run_all_tests.mjs`.
- [ ] Garantir cobertura de verificação automatizada para todas as 7 correções de invariantes (`FIX-01` a `FIX-07`) e 4 funcionalidades essenciais (`FEAT-01` a `FEAT-04`).
- [ ] Manter `npm run check`, `npm run check:rust`, `npm test` e `npm run test:rust` 100% verdes após a limpeza.

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| --- | --- |
| Módulos SDD/IDE (Ponto B) | Separados em `04-analise-modulos-sdd-ide.md` para decisão individual |
| Novos temas ou alterações visuais não listadas | Fora do escopo de fixes e essenciais core deste backlog |
| Refatoração do contrato IPC em `src/types/ipc.ts` | Apenas limpeza do script legado `test_ipc_and_ringbuffer.mjs` |

---

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Escopo da spec frente a itens já implementados | Validar todos os 17 itens (CLN-01..06, FIX-01..07, FEAT-01..04) e concluir CLN-03 | Garante rastreabilidade e provas automatizadas completas do backlog 03 | y |
| Destino de `scripts/test_ipc_and_ringbuffer.mjs` | Remover `scripts/test_ipc_and_ringbuffer.mjs` e sua entrada em `scripts/run_all_tests.mjs` | Alinhado diretamente com CLN-03 no backlog aprovado | y |
| Estratégia de testes para FIX-01..07 e FEAT-01..04 | Suíte determinística em `scripts/` validando comportamento e contratos de código/estado | Compatível com `npm test` (`run_all_tests.mjs`) sem dependência de display gráfico | y |

**Open questions:** none - all resolved or logged above

---

## User Stories

### P1: Limpeza de Código Morto e Scripts Órfãos (CLN-01 a CLN-06) ⭐ MVP

**User Story**: As a maintainer, I want all dead components, legacy parsers, unused IPC commands, and orphan test scripts removed so that the codebase stays lean and free of obsolete Terminal Veu / AI drawer artifacts.

**Why P1**: Código morto e testes de modelos removidos (`CommandBlock`, `appendBlockWithRingBuffer`, `ai_cmd.rs`) geram ruído de manutenção e violam os invariantes de leveza e não-interceptação do `AGENTS.md`.

**Acceptance Criteria**:

1. The system SHALL NOT contain the orphan files `src/lib/components/TerminalDecisionCard.svelte`, `src/lib/utils/ansiParser.ts`, `src/stores/terminalStore.ts`, `src-tauri/src/commands/ai_cmd.rs`, or `src-tauri/src/commands/theme_cmd.rs`.
2. The system SHALL NOT export or reference `CommandBlock` or `appendBlockWithRingBuffer` in `src/lib/stores/terminalStore.ts` or in `scripts/`.
3. The system SHALL NOT contain `scripts/test_ipc_and_ringbuffer.mjs` or any entry for it in `scripts/run_all_tests.mjs`.
4. The system SHALL NOT register or expose the unused IPC commands `open_external_terminal`, `save_custom_theme`, `load_custom_themes`, or `ai_cmd` commands in `src-tauri/src/lib.rs`, `src-tauri/src/commands/mod.rs`, or `src/types/ipc.ts`.
5. The system SHALL NOT contain the orphan test scripts `scripts/test_ai_chat_ux_and_robustness.mjs`, `scripts/test_ai_native_chat.mjs`, `scripts/test_ai_wizard_and_providers.mjs`, `scripts/test_chat_drawer.mjs`, or `scripts/test_terminal_veu_lab.mjs`.

**Independent Test**: Executar `Test-Path` nos arquivos removidos, `git grep` pelos símbolos legados e rodar `npm test` (`node scripts/run_all_tests.mjs`) observando 100% de aprovação sem `test_ipc_and_ringbuffer.mjs`.

---

### P1: Correções de Terminal, Editor e Acessibilidade (FIX-01 a FIX-07) ⭐ MVP

**User Story**: As a user, I want the terminal footer, PTY exit lifecycle, smart paste, SVG source view, and modal accessibility to work reliably according to `AGENTS.md` invariants.

**Why P1**: Corrige regressões reais de usabilidade (aprovação de CLI, detecção de fim de processo PTY, colagem WYSIWYG de itálico/wiki-links, carregamento XML de SVG e acessibilidade de popover).

**Acceptance Criteria**:

1. WHILE `footerState.showApprove` is `true` in `TerminalPanel.svelte` the system SHALL render the `Aprovar (y)` button in the terminal contextual footer.
2. WHEN the user clicks the `Aprovar (y)` button THEN the system SHALL send `"y\r"` via `writeTerminalIpc` to the active terminal session.
3. WHEN the backend PTY process reaches EOF in `pty_cmd.rs` THEN the system SHALL remove the session from `AppState.terminals` and emit `term-exit-{termId}`.
4. WHEN `TerminalPanel.svelte` receives `term-exit-{termId}` THEN the system SHALL set `runningBySession[id]` to `false` and mark the session as exited.
5. WHEN `handleSmartPaste` receives plain text containing `*italic*`, `_italic_`, or `[[wiki-link]]` THEN the system SHALL convert them into ProseMirror `em` marks and `wiki_link` marks without inserting raw asterisks or brackets.
6. WHEN launching an AI CLI with an `initialPrompt` in `TerminalPanel.svelte` THEN the system SHALL store `pendingInitialPromptBySession[targetTabId]` to send on first PTY output and apply a 3500ms fallback timeout instead of a blind 2800ms delay.
7. WHEN `ImageViewer.svelte` opens an `.svg` file with a local `path` and non-data `src` (such as `asset:`) THEN the system SHALL load the XML source via `fsService.readTextFile(path)`.
8. The `recent-popover` dialog (`role="dialog"`) in `ProjectSidebar.svelte` SHALL declare `tabindex="-1"` and close when the user presses `Escape`.
9. The system SHALL NOT contain the dead prop `onSubmitDecision` or `handleTerminalDecisionSubmit` in `src/App.svelte` or `src/lib/components/TerminalPanel.svelte`.

**Independent Test**: Rodar a suíte de testes verificando cada invariante em `TerminalPanel.svelte`, `pty_cmd.rs`, `proseMirrorSetup.ts`, `ImageViewer.svelte`, `ProjectSidebar.svelte` e `App.svelte`.

---

### P1: Funcionalidades Essenciais Core (FEAT-01 a FEAT-04) ⭐ MVP

**User Story**: As a writer and developer, I want toolbar controls to insert links and local images, guaranteed auto-save flush with error feedback on window close, and quick-open support for code files.

**Why P1**: Completa ações essenciais de edição WYSIWYG e segurança de dados sem exigir memorização de sintaxe Markdown ou risco de perda silenciosa ao fechar o app.

**Acceptance Criteria**:

1. WHEN the user clicks the `Inserir Link (URL)` button in `TopBar.svelte` THEN the system SHALL toggle the link popover pre-filled with any selected text and apply a `link` mark (`[texto](url)`) on confirm.
2. WHEN the user clicks the `Inserir Imagem Local` button in `TopBar.svelte` THEN the system SHALL invoke `handleInsertImageFromPicker` to select an image file, copy it to `./assets/` via `saveImageAsset`, and insert a relative image reference.
3. WHEN the native window receives `onCloseRequested` in `src/App.svelte` THEN the system SHALL clear all pending `autoSaveTimeouts` and flush `saveTab` for every dirty non-image tab with a path.
4. IF `saveTab` throws an error while writing to disk THEN the system SHALL display a visible error message in `statusNotification` containing the tab title and error details.
5. WHEN `QuickOpenModal.svelte` (`Ctrl+P`) flattens the workspace tree THEN the system SHALL include non-binary code files supported by `CodeViewer` and exclude only `BINARY_SKIP_EXTENSIONS`.

**Independent Test**: Verificar `TopBar.svelte`, `App.svelte` e `QuickOpenModal.svelte` via testes automatizados cobrindo popover de link, picker de imagem local, flush em `onCloseRequested`, erro em `saveTab` e filtro de extensões do `QuickOpenModal`.

---

## Edge Cases

- IF `saveTab` fails during `onCloseRequested` THEN the system SHALL log the error and populate `statusNotification` without crashing the close handler.
- IF `applyLinkFromPopover` is submitted with an empty URL THEN the system SHALL close the popover without modifying the editor document.
- IF `ImageViewer.svelte` fails to read the SVG file via `fsService.readTextFile(path)` THEN the system SHALL reset `svgSourceCode` to an empty string without throwing an unhandled rejection.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| CLN-01 | P1: Limpeza de Código Morto e Scripts Órfãos | Execute | Verified |
| CLN-02 | P1: Limpeza de Código Morto e Scripts Órfãos | Execute | Verified |
| CLN-03 | P1: Limpeza de Código Morto e Scripts Órfãos | Execute | Verified |
| CLN-04 | P1: Limpeza de Código Morto e Scripts Órfãos | Execute | Verified |
| CLN-05 | P1: Limpeza de Código Morto e Scripts Órfãos | Execute | Verified |
| CLN-06 | P1: Limpeza de Código Morto e Scripts Órfãos | Execute | Verified |
| FIX-01 | P1: Correções de Terminal, Editor e Acessibilidade | Execute | Verified |
| FIX-02 | P1: Correções de Terminal, Editor e Acessibilidade | Execute | Verified |
| FIX-03 | P1: Correções de Terminal, Editor e Acessibilidade | Execute | Verified |
| FIX-04 | P1: Correções de Terminal, Editor e Acessibilidade | Execute | Verified |
| FIX-05 | P1: Correções de Terminal, Editor e Acessibilidade | Execute | Verified |
| FIX-06 | P1: Correções de Terminal, Editor e Acessibilidade | Execute | Verified |
| FIX-07 | P1: Correções de Terminal, Editor e Acessibilidade | Execute | Verified |
| FEAT-01 | P1: Funcionalidades Essenciais Core | Execute | Verified |
| FEAT-02 | P1: Funcionalidades Essenciais Core | Execute | Verified |
| FEAT-03 | P1: Funcionalidades Essenciais Core | Execute | Verified |
| FEAT-04 | P1: Funcionalidades Essenciais Core | Execute | Verified |

**Coverage:** 17 total, 17 mapped to tasks, 0 unmapped ✅

---

## Sources

- [03-escopo-fixes-e-essenciais.md](../../backlog/03-escopo-fixes-e-essenciais.md) - Backlog original com os 17 itens (CLN-01..06, FIX-01..07, FEAT-01..04)

---

## Success Criteria

- [ ] `scripts/test_ipc_and_ringbuffer.mjs` removido e excluído de `scripts/run_all_tests.mjs`.
- [ ] Todos os 17 requisitos (`CLN-01`..`CLN-06`, `FIX-01`..`FIX-07`, `FEAT-01`..`FEAT-04`) verificados com provas automatizadas determinísticas em `HEAD`.
- [ ] `npm run check`, `npm run check:rust`, `npm test` e `npm run test:rust` passam com 0 erros após a conclusão.
