# Playwright E2E Screen Testing Specification

**Approved**: 2026-11-23 - user: "sim aprovado"

## Problem Statement

O **Veu MD** possui testes unitários em Node.js para lógica pura e contratos estáticos, mas ainda não executa testes reais de tela em navegador contra a interface Svelte 5 + ProseMirror + CodeMirror 6 + xterm.js renderizada. Implementar a suíte Playwright E2E com `mockIPC` (`BL-008`) garante que regressões visuais, de atalhos e de interação no DOM sejam detectadas automaticamente sem exigir compilação do binário Rust.

## Goals

- [ ] Configurar `@playwright/test` (Chromium) contra o Vite dev server com `mockIPC` simulando `window.__TAURI_INTERNALS__` em memória.
- [ ] Cobrir os 5 grupos de cenários de tela (`E2E-01` a `E2E-05`) em `tests/e2e/specs/`.
- [ ] Atualizar `package.json` (`test:e2e`, `test:e2e:ui`, `test:e2e:headed`) substituindo o script legado de Chat IA.

## Out of Scope

| Feature | Reason |
| --- | --- |
| Testes contra binário nativo Tauri/WebView2 compilado | `BL-008` adota execução rápida zero-binary contra Vite + `mockIPC` |
| Testes do legado Chat IA (`Ctrl+L`) ou VeuLab | Removidos na feature `terminal-ux-and-legacy-cleanup` |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Atualização de E2E-SCREEN-04 | Substituir `Ctrl+L` Chat IA por testes do rodapé contextual (`Aprovar`/`Abortar`/`Limpar`) e `AiLaunchModal` das 4 IAs | Alinha E2E ao estado atual do produto | y |
| Dependência e scripts | Instalar `@playwright/test` + Chromium e substituir `test:e2e` por `playwright test` | Permite execução via `npm run test:e2e` | y |
| Mocks IPC | Interceptar `window.__TAURI_INTERNALS__` via `page.addInitScript` com workspace de exemplo em memória | Evita efeitos colaterais no disco local | y |

**Open questions:** none - all resolved or logged above

---

## User Stories

### P1: Infraestrutura Playwright + Mock IPC do Tauri v2 ⭐ MVP

**User Story**: As a V.E.U. MD developer, I want Playwright configured with an in-memory Tauri v2 `mockIPC` layer so that the Svelte 5 app boots cleanly in headless Chromium without Rust or disk side effects.

**Why P1**: Base obrigatória para todos os testes de tela E2E.

**Acceptance Criteria**:

1. The system SHALL provide `playwright.config.ts` configured with `webServer` running Vite on `http://localhost:1420` and viewport `1280x800`.
2. WHEN a Playwright test loads the application THEN `tests/e2e/fixtures/mockIpc.ts` SHALL intercept `window.__TAURI_INTERNALS__` calls (`fs_cmd`, `pty_cmd`, `theme_cmd`, `watcher_cmd`, `dialog`, `event`) using in-memory `sampleWorkspace.ts` data.
3. The `package.json` SHALL define `"test:e2e": "playwright test"`, `"test:e2e:ui": "playwright test --ui"`, and `"test:e2e:headed": "playwright test --headed"`.

**Independent Test**: Executar `npx playwright test` e verificar o boot completo do app sem erros de console/IPC não tratados.

---

### P1: E2E-01 — Editor ProseMirror WYSIWYG Estilo Word ⭐ MVP

**User Story**: As a V.E.U. MD user, I want automated screen tests verifying WYSIWYG Markdown rendering, KaTeX math editing, and Mermaid block toggling so that raw syntax never leaks in the editor.

**Why P1**: Valida o invariante central 100% WYSIWYG do produto no navegador real.

**Acceptance Criteria**:

1. WHEN the user clicks inside the ProseMirror editor and types `# Título Principal`, the editor SHALL render an `<h1>` element containing `Título Principal` with zero literal `#` characters in the rendered DOM text.
2. WHEN the user double-clicks a rendered KaTeX math formula node, the editor SHALL display the LaTeX editing input focused for editing.
3. WHEN the user clicks the edit/code toggle on a Mermaid diagram block, the editor SHALL reveal the Mermaid source editor and re-render SVG upon `Ctrl + Enter`.

**Independent Test**: Executar `tests/e2e/specs/01_wysiwyg_editor.spec.ts` isoladamente.

---

### P1: E2E-02 — Gerenciamento Multi-Projetos e Abas ⭐ MVP

**User Story**: As a V.E.U. MD user, I want automated screen tests verifying project switching and project reordering so that multi-project workspaces behave reliably.

**Why P1**: Garante troca de contexto multi-projeto sem perda de instâncias.

**Acceptance Criteria**:

1. WHEN two projects are open in `ProjectSidebar`, clicking the second project's avatar SHALL switch the Explorer file tree and active tabs to the second project immediately.
2. WHEN switching between projects while terminal sessions exist, the terminal `.term-wrapper` DOM nodes SHALL remain mounted in memory without unmounting.
3. WHEN a project avatar is reordered via drag-and-drop, the visual order in `ProjectSidebar` SHALL update to match the new sequence.

**Independent Test**: Executar `tests/e2e/specs/02_projects_and_tabs.spec.ts` isoladamente.

---

### P1: E2E-03 — Split View e Modo Zen ⭐ MVP

**User Story**: As a V.E.U. MD user, I want automated screen tests for Split View and Zen Mode so that layout toggling and `Escape` restoration work cleanly.

**Why P1**: Valida os dois modos principais de produtividade do editor.

**Acceptance Criteria**:

1. WHEN the user triggers Split View (`Ctrl + \` or TopBar button), the layout SHALL render `.secondary-editor` side-by-side without breaking the TopBar.
2. WHEN the user presses `F11` (or toggles Zen Mode), the workspace SHALL apply `.zen-mode-active`, hiding sidebars/tabs/status bar and showing the floating word-count pill.
3. WHEN the user presses `Escape` while in Zen Mode, the system SHALL remove `.zen-mode-active` and restore the previous layout.

**Independent Test**: Executar `tests/e2e/specs/03_split_and_zen.spec.ts` isoladamente.

---

### P1: E2E-04 — Terminal xterm.js, Rodapé Contextual e AiLaunchModal ⭐ MVP

**User Story**: As a V.E.U. MD user, I want automated screen tests verifying terminal visibility, cursor layer, contextual footer buttons, and the 4-AI launch modal so that terminal UX regressions are caught automatically.

**Why P1**: Cobre diretamente os fluxos recém-refatorados do terminal.

**Acceptance Criteria**:

1. WHEN the user triggers `Ctrl + '` (or clicks the terminal toggle), the terminal panel SHALL become visible without `.hidden` and render `.xterm-cursor-layer` with `z-index: 3`.
2. WHILE the terminal is idle at prompt, the `.terminal-footer-bar` SHALL display `Limpar` and hide `Aprovar (y)` and `Abortar`.
3. WHEN a command is running or a confirmation prompt (`[y/N]`) arrives via mock PTY output, the `.terminal-footer-bar` SHALL display `Abortar` and `Aprovar (y)` respectively.
4. WHEN the user clicks any of the 4 AI CLI buttons (`Claude`, `Antigravity`, `Muse`, `Codex`), the system SHALL open `AiLaunchModal` displaying `Modo Normal`, `Modo Full Permission`, the exact command, and the caution warning, and close on `Escape`.

**Independent Test**: Executar `tests/e2e/specs/04_terminal_and_ai.spec.ts` isoladamente.

---

### P2: E2E-05 — Leitor de Código Estruturado (CodeMirror 6)

**User Story**: As a V.E.U. MD user, I want automated screen tests verifying read-only CodeMirror 6 rendering for code files so that structured files display properly with syntax highlighting.

**Why P2**: Garante o layout horizontal e modo somente leitura do `CodeViewer`.

**Acceptance Criteria**:

1. WHEN a `.rs`, `.py`, or `.yaml` file is opened from the Explorer, the system SHALL render `CodeViewer` with the `Modo Leitura` badge and CodeMirror `.cm-editor` mounted.
2. The mounted CodeMirror `.cm-content` element SHALL remain non-editable (`contenteditable="false"`).

**Independent Test**: Executar `tests/e2e/specs/05_code_viewer.spec.ts` isoladamente.

---

## Edge Cases

- IF an unmocked Tauri IPC command is invoked during E2E execution THEN `mockIpc.ts` SHALL return a safe default (`null` or empty array/object) without throwing an unhandled rejection that crashes the page.
- IF the user presses `Escape` while `AiLaunchModal` is open THEN the modal SHALL close without writing any command to the mock PTY.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| E2E-01 | P1: Infraestrutura Playwright + Mock IPC | Execute | Verified |
| E2E-02 | P1: E2E-01 — Editor ProseMirror WYSIWYG | Execute | Verified |
| E2E-03 | P1: E2E-02 — Gerenciamento Multi-Projetos | Execute | Verified |
| E2E-04 | P1: E2E-03 — Split View e Modo Zen | Execute | Verified |
| E2E-05 | P1: E2E-04 — Terminal xterm, Rodapé e AiLaunchModal | Execute | Verified |
| E2E-06 | P2: E2E-05 — Leitor CodeMirror 6 | Execute | Verified |

**Coverage:** 6 total, 6 mapped to tasks, 0 unmapped ✓

---

## Sources

- `.specs/backlog/BL-008-playwright-e2e-screen-testing.md` - Base requirements for Playwright E2E screen testing.
- `.specs/features/playwright-e2e-screen-testing/context.md` - Confirmed product decisions replacing legacy Chat IA with Terminal UX & `AiLaunchModal`.

---

## Success Criteria

- [ ] `@playwright/test` + Chromium instalados e configurados em `playwright.config.ts` e `package.json`.
- [ ] Todos os 5 arquivos de spec E2E (`01` a `05`) executando contra Vite + `mockIPC` com 100% de aprovação em `npm run test:e2e`.
