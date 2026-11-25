# Escopo Fixes, Limpeza e Essenciais Core Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: Skipped (16/17 requisitos já implementados; resta limpeza CLN-03 e suíte de provas)
**Status**: Done
**Approved**: 2026-11-25 - user: "sim aprovado"
**Build**: `npm run build; npm run check; npm run check:rust`
**Run unit**: `node scripts/test_escopo_fixes_e_essenciais.mjs`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md`, `package.json`, `scripts/run_all_tests.mjs`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Test Runner / Scripts (`scripts/*.mjs`) | unit | 1:1 to spec ACs; verificação determinística de limpeza, invariantes FIX e essenciais FEAT | `scripts/test_*.mjs` | `npm test` |
| Frontend UI / Editor (`src/**/*.svelte`, `src/**/*.ts`) | unit | Type check (`svelte-check`) + build Vite + asserções estruturais/comportamentais em `scripts/test_escopo_fixes_e_essenciais.mjs` | `scripts/test_*.mjs` | `npm run check` |
| Backend Rust (`src-tauri/src/**/*.rs`) | unit | Cargo check + cargo test + verificação de ausência de comandos removidos | `src-tauri/src/**/*.rs` | `npm run test:rust` |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | After tasks with unit tests only | `node scripts/test_escopo_fixes_e_essenciais.mjs` |
| Full | After tasks integrating test suites | `npm test && npm run test:rust` |
| Build | After phase completion or config/runner tasks | `npm run build && npm run check && npm run check:rust && npm test` |

---

## Execution Plan

Phases are ordered and run sequentially - each phase completes before the next begins, and tasks within a phase execute in order.

### Phase 1: Limpeza CLN-03

Remove a suíte legada de Ring-Buffer do runner principal e exclui o arquivo órfão.

```
T1 → T2
```

### Phase 2: Provas Automatizadas

Cria e integra a suíte determinística cobrindo todos os 17 requisitos (`CLN-01..06`, `FIX-01..07`, `FEAT-01..04`).

```
T2 → T3
```

---

## Task Breakdown

### T1: Remover entrada legada de `test_ipc_and_ringbuffer.mjs` em `run_all_tests.mjs`

**What**: Remove the `IPC Contracts & Terminal Ring-Buffer` entry from `testSuites` in `scripts/run_all_tests.mjs`.
**Where**: `scripts/run_all_tests.mjs`
**Depends on**: None
**Reuses**: `scripts/run_all_tests.mjs`
**Requirement**: CLN-03

**Done when**:

- [x] Entry `scripts/test_ipc_and_ringbuffer.mjs` removed from `scripts/run_all_tests.mjs`
- [x] Gate check passes: `npm test`
- [x] Test count: 26 suites pass (no silent deletions of active suites)

**Tests**: unit
**Gate**: quick

---

### T2: Remover arquivo legado `scripts/test_ipc_and_ringbuffer.mjs`

**What**: Delete the obsolete `scripts/test_ipc_and_ringbuffer.mjs` file containing `appendBlockWithRingBuffer`.
**Where**: `scripts/test_ipc_and_ringbuffer.mjs`
**Depends on**: T1
**Reuses**: None
**Requirement**: CLN-03

**Done when**:

- [x] `scripts/test_ipc_and_ringbuffer.mjs` no longer exists on disk
- [x] `git grep "appendBlockWithRingBuffer"` returns 0 matches in `scripts/` and `src/`
- [x] Gate check passes: `npm test`
- [x] Test count: 26 suites pass

**Tests**: unit
**Gate**: build

---

### T3: Criar suíte `scripts/test_escopo_fixes_e_essenciais.mjs` e registrá-la no runner

**What**: Create `scripts/test_escopo_fixes_e_essenciais.mjs` with deterministic checks for all 17 requirements (`CLN-01..06`, `FIX-01..07`, `FEAT-01..04`) and register it in `scripts/run_all_tests.mjs`.
**Where**: `scripts/test_escopo_fixes_e_essenciais.mjs`
**Depends on**: T2
**Reuses**: `scripts/run_all_tests.mjs`, `scripts/test_terminal_ux_and_cleanup.mjs`
**Requirement**: CLN-01, CLN-02, CLN-03, CLN-04, CLN-05, CLN-06, FIX-01, FIX-02, FIX-03, FIX-04, FIX-05, FIX-06, FIX-07, FEAT-01, FEAT-02, FEAT-03, FEAT-04

**Done when**:

- [x] `scripts/test_escopo_fixes_e_essenciais.mjs` executes and prints all 19 `✓ PASSOU:` proof lines
- [x] Suite registered in `scripts/run_all_tests.mjs`
- [x] Gate check passes: `npm run build && npm run check && npm run check:rust && npm test && npm run test:rust`
- [x] Test count: 27 suites pass in `npm test` and 14 tests pass in `npm run test:rust`

**Tests**: unit
**Gate**: full

---

## Checks

**C1** - Orphan files `TerminalDecisionCard.svelte`, `ansiParser.ts`, `src/stores/terminalStore.ts`, `ai_cmd.rs`, and `theme_cmd.rs` do not exist (CLN-01, CLN-02, CLN-04, CLN-05, AC 1)
Proof: run unit | ✓ PASSOU: CLN-01/02/04/05 arquivos órfãos removidos

**C2** - `CommandBlock` and `appendBlockWithRingBuffer` are absent from `src/lib/stores/terminalStore.ts` and `scripts/` (CLN-03, AC 2)
Proof: run unit | ✓ PASSOU: CLN-03 modelo legado CommandBlock e appendBlockWithRingBuffer ausentes

**C3** - `scripts/test_ipc_and_ringbuffer.mjs` does not exist and is absent from `scripts/run_all_tests.mjs` (CLN-03, AC 3)
Proof: run unit | ✓ PASSOU: CLN-03 test_ipc_and_ringbuffer.mjs removido do disco e do runner

**C4** - Unused IPC commands `open_external_terminal`, `save_custom_theme`, `load_custom_themes`, and `ai_cmd` are absent from `lib.rs`, `commands/mod.rs`, and `src/types/ipc.ts` (CLN-04, CLN-05, AC 4)
Proof: run unit | ✓ PASSOU: CLN-04/05 comandos IPC mortos ausentes

**C5** - Orphan test scripts outside `run_all_tests.mjs` do not exist in `scripts/` (CLN-06, AC 5)
Proof: run unit | ✓ PASSOU: CLN-06 scripts de teste órfãos removidos

**C6** - `TerminalPanel.svelte` renders `Aprovar (y)` when `footerState.showApprove` is `true` (FIX-01, AC 1)
Proof: run unit | ✓ PASSOU: FIX-01 botão Aprovar (y) condicionado a footerState.showApprove

**C7** - Clicking `Aprovar (y)` sends `"y\r"` via `writeTerminalIpc` to the active session (FIX-01, AC 2)
Proof: run unit | ✓ PASSOU: FIX-01 handleApproveCommand envia y\r ao PTY ativo

**C8** - `pty_cmd.rs` removes the session from `AppState.terminals` and emits `term-exit-{termId}` on EOF (FIX-02, AC 3)
Proof: run unit | ✓ PASSOU: FIX-02 pty_cmd.rs emite term-exit e remove sessão no EOF

**C9** - `TerminalPanel.svelte` listens to `term-exit-${id}` and clears `runningBySession[id]` (FIX-02, AC 4)
Proof: run unit | ✓ PASSOU: FIX-02 TerminalPanel assina term-exit e limpa runningBySession

**C10** - `handleSmartPaste` recognizes `*italic*`, `_italic_`, and `[[wiki-link]]` and converts them via `convertWikiLinksInDoc` (FIX-03, AC 5)
Proof: run unit | ✓ PASSOU: FIX-03 handleSmartPaste converte itálico e wiki-links

**C11** - `handleConfirmAiLaunch` queues `pendingInitialPromptBySession` with 3500ms fallback instead of blind 2800ms delay (FIX-04, AC 6)
Proof: run unit | ✓ PASSOU: FIX-04 envio de prompt inicial no primeiro output com fallback 3500ms

**C12** - `ImageViewer.svelte` loads SVG XML via `fsService.readTextFile(path)` when `isSvg && path` (FIX-05, AC 7)
Proof: run unit | ✓ PASSOU: FIX-05 ImageViewer carrega XML SVG via fsService.readTextFile

**C13** - `recent-popover` (`role="dialog"`) in `ProjectSidebar.svelte` has `tabindex="-1"` and `Escape` handler (FIX-06, AC 8)
Proof: run unit | ✓ PASSOU: FIX-06 recent-popover possui tabindex=-1 e handler Escape

**C14** - Dead prop `onSubmitDecision` and `handleTerminalDecisionSubmit` are absent from `App.svelte` and `TerminalPanel.svelte` (FIX-07, AC 9)
Proof: run unit | ✓ PASSOU: FIX-07 onSubmitDecision e handleTerminalDecisionSubmit ausentes

**C15** - `TopBar.svelte` provides `Inserir Link (URL)` button and popover applying `link` mark (`[texto](url)`) (FEAT-01, AC 1)
Proof: run unit | ✓ PASSOU: FEAT-01 popover de inserir link na TopBar

**C16** - `TopBar.svelte` and `App.svelte` provide `Inserir Imagem Local` copying to `./assets/` via `saveImageAsset` (FEAT-02, AC 2)
Proof: run unit | ✓ PASSOU: FEAT-02 botão Inserir Imagem Local conectado a handleInsertImageFromPicker

**C17** - `App.svelte` flushes `autoSaveTimeouts` and saves dirty tabs inside `onCloseRequested` (FEAT-03, AC 3)
Proof: run unit | ✓ PASSOU: FEAT-03 flush de autoSaveTimeouts em onCloseRequested

**C18** - `saveTab` sets visible `statusNotification` error message when disk write fails (FEAT-03, AC 4)
Proof: run unit | ✓ PASSOU: FEAT-03 aviso visível de erro ao falhar saveTab

**C19** - `QuickOpenModal.svelte` includes non-binary code files supported by `CodeViewer` and skips only `BINARY_SKIP_EXTENSIONS` (FEAT-04, AC 5)
Proof: run unit | ✓ PASSOU: FEAT-04 QuickOpenModal inclui arquivos de código não-binários

---

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier at 85f9c76 - returned (PASS)
**Walked:** none
