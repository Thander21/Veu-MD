# Playwright E2E Screen Testing Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/playwright-e2e-screen-testing/design.md`
**Status**: Approved
**Approved**: 2026-11-23 - user: "sim"
**Build**: `npm run check; npm run test:unit`
**Run e2e**: `npx playwright test --reporter=list`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md`, `package.json`, `.specs/backlog/BL-008-playwright-e2e-screen-testing.md`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| E2E Fixtures & Config | e2e | App boots cleanly with mockIPC | `playwright.config.ts`, `tests/e2e/fixtures/*.ts` | `npx playwright test --reporter=list` |
| E2E Screen Specs (01-05) | e2e | 1:1 to spec ACs + edge cases | `tests/e2e/specs/*.spec.ts` | `npx playwright test --reporter=list` |
| Docs (`BL-008`, `STATE.md`) | none | build gate only | - | build gate only |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | After individual E2E spec | `npx playwright test --reporter=list` |
| Full | After E2E suite updates | `npm run check; npx playwright test --reporter=list` |
| Build | After phase completion | `npm run check; npm run test:e2e; npm run test:unit` |

---

## Execution Plan

### Phase 1: Playwright Setup & Tauri v2 Mock IPC

```
T1 → T2
```

### Phase 2: E2E Screen Specs

```
T2 → T3 → T4 → T5 → T6 → T7
```

### Phase 3: Backlog & State Sync

```
T7 → T8
```

---

## Task Breakdown

### T1: [x] Install `@playwright/test` + Chromium, configure `playwright.config.ts` and `package.json` scripts
**Where**: `playwright.config.ts`
**Depends on**: none
**Tests**: `npx playwright --version`
**Gate**: `npm run check`
**Done When**: `@playwright/test` and Chromium are installed, `playwright.config.ts` targets `http://localhost:1420` at `1280x800`, and `package.json` has `test:e2e`, `test:e2e:ui`, and `test:e2e:headed`.

### T2: [ ] Create `sampleWorkspace.ts` and `mockIpc.ts` simulating Tauri v2 `window.__TAURI_INTERNALS__`
**Where**: `tests/e2e/fixtures/mockIpc.ts`
**Depends on**: T1
**Tests**: `tests/e2e/specs/01_wysiwyg_editor.spec.ts`
**Gate**: `npm run check`
**Done When**: `mockIpc.ts` intercepts Tauri v2 `invoke`, `transformCallback`, `plugin:event`, `fs_cmd`, `pty_cmd`, and `theme_cmd` in memory without unhandled page errors.

### T3: [ ] Implement `01_wysiwyg_editor.spec.ts` (WYSIWYG heading, KaTeX edit, Mermaid toggle)
**Where**: `tests/e2e/specs/01_wysiwyg_editor.spec.ts`
**Depends on**: T2
**Tests**: `tests/e2e/specs/01_wysiwyg_editor.spec.ts`
**Gate**: `npx playwright test tests/e2e/specs/01_wysiwyg_editor.spec.ts --reporter=list`
**Done When**: Typing `# Título Principal` renders `<h1>` without literal `#`, double-clicking KaTeX opens edit input, and Mermaid toggles code/SVG.

### T4: [ ] Implement `02_projects_and_tabs.spec.ts` (multi-project switch preserving terminal DOM + drag reorder)
**Where**: `tests/e2e/specs/02_projects_and_tabs.spec.ts`
**Depends on**: T3
**Tests**: `tests/e2e/specs/02_projects_and_tabs.spec.ts`
**Gate**: `npx playwright test tests/e2e/specs/02_projects_and_tabs.spec.ts --reporter=list`
**Done When**: Switching between 2 open projects updates file tree/tabs while keeping `.term-wrapper` mounted, and dragging project avatar updates order.

### T5: [ ] Implement `03_split_and_zen.spec.ts` (Split View `Ctrl+\`, Zen Mode `F11`, `Escape` restore)
**Where**: `tests/e2e/specs/03_split_and_zen.spec.ts`
**Depends on**: T4
**Tests**: `tests/e2e/specs/03_split_and_zen.spec.ts`
**Gate**: `npx playwright test tests/e2e/specs/03_split_and_zen.spec.ts --reporter=list`
**Done When**: `Ctrl+\` renders `.secondary-editor`, `F11` applies `.zen-mode-active` with word-count pill, and `Escape` restores layout.

### T6: [ ] Implement `04_terminal_and_ai.spec.ts` (xterm cursor layer, contextual footer, `AiLaunchModal`)
**Where**: `tests/e2e/specs/04_terminal_and_ai.spec.ts`
**Depends on**: T5
**Tests**: `tests/e2e/specs/04_terminal_and_ai.spec.ts`
**Gate**: `npx playwright test tests/e2e/specs/04_terminal_and_ai.spec.ts --reporter=list`
**Done When**: `Ctrl+'` shows terminal with `.xterm-cursor-layer` `z-index: 3`, footer shows `Limpar` (and `Abortar`/`Aprovar (y)` only in context), and clicking 4 AIs opens `AiLaunchModal` and closes on `Escape`.

### T7: [ ] Implement `05_code_viewer.spec.ts` (CodeMirror 6 `Modo Leitura` and non-editable `.cm-content`)
**Where**: `tests/e2e/specs/05_code_viewer.spec.ts`
**Depends on**: T6
**Tests**: `tests/e2e/specs/05_code_viewer.spec.ts`
**Gate**: `npx playwright test --reporter=list`
**Done When**: Opening `.rs`/`.py`/`.yaml` renders `CodeViewer` with `Modo Leitura` and `.cm-content` `contenteditable="false"`, and full E2E suite passes.

### T8: [ ] Update `BL-008` and `.specs/STATE.md` to mark Playwright E2E suite completed
**Where**: `.specs/backlog/BL-008-playwright-e2e-screen-testing.md`
**Depends on**: T7
**Tests**: none (documentation only; verified via build gate)
**Gate**: `npm run check; npm run test:e2e; npm run test:unit`
**Done When**: `BL-008` and `.specs/STATE.md` reflect completed Playwright E2E suite and all gates pass.

---

## Checks

**C1** - WYSIWYG editor renders `#` as `<h1>` without literal `#`, KaTeX edits on double-click, and Mermaid toggles code/SVG (E2E-02, AC 1-3)
Proof: run e2e | ✓ 01_wysiwyg_editor

**C2** - Multi-project switch preserves `.term-wrapper` in DOM and drag-and-drop reorders projects (E2E-03, AC 1-3)
Proof: run e2e | ✓ 02_projects_and_tabs

**C3** - Split View (`Ctrl+\`) renders `.secondary-editor`, `F11` activates `.zen-mode-active` with pill, and `Escape` restores layout (E2E-04, AC 1-3)
Proof: run e2e | ✓ 03_split_and_zen

**C4** - Terminal opens on `Ctrl+'` with `.xterm-cursor-layer` `z-index: 3`, contextual footer buttons, and `AiLaunchModal` for 4 AIs (E2E-05, AC 1-4)
Proof: run e2e | ✓ 04_terminal_and_ai

**C5** - CodeMirror 6 opens `.rs`/`.py`/`.yaml` in `Modo Leitura` with non-editable `.cm-content` (E2E-06, AC 1-2)
Proof: run e2e | ✓ 05_code_viewer
