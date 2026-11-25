# Architecture & Structural Hardening Specification

**Approved**: 2026-11-25 - user: "aprovado"

## Problem Statement

`App.svelte` concentrates 2,400+ lines of tab lifecycle, auto-save timers, modal queues, and duplicated project state alongside `projectStore.ts`, while `IpcCommandMap` and `FileNode` have drifted out of sync with the Rust backend. Additionally, `rollback_file_changes` lacks canonical workspace containment checks, `watcher_cmd.rs` emits un-debounced events on self-writes, heavy FS/Git commands block the command thread synchronously, and Split View does not route `TopBar` or `FindReplaceBar` actions to the secondary editor pane.

## Goals

- [ ] Unify 100% of active Tauri IPC commands and `FileNode` types under a single typed `ipcInvoke` contract.
- [ ] Enforce canonical workspace path containment in Rust before destructive rollback operations.
- [ ] Eliminate duplicated project state and extract tab/auto-save and modal-queue state out of `App.svelte` into dedicated stores.
- [ ] Prevent watcher self-write loops, unblock synchronous FS/Git commands via `spawn_blocking`, and route Split View toolbar/search actions to the focused pane.

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| --- | --- |
| Performance optimizations in `CodeViewer.svelte`, `Editor.svelte` selection throttle, or lazy-loading `mermaid`/`katex` | Tracked separately in `.specs/backlog/02-refatoracao-performance.md` (`PERF-01`–`PERF-08`). |
| Removal or retention of SDD/IDE modules (`guardrails`, `diffAudit`, `taskLock`, `aiOrchestrator`, `cloudSync`) | Pending user decision in `.specs/backlog/04-analise-modulos-sdd-ide.md` (`SCP-01`–`SCP-05`). |
| Terminal PTY UX changes or ProseMirror smart-paste features | Already addressed in `.specs/backlog/03-escopo-fixes-e-essenciais.md`. |

---

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Watcher debounce window & self-write suppression (`ARCH-05`) | 250ms debounce window and 600ms self-write suppression window per saved path | Absorbs OS multi-event bursts on Windows NTFS and suppresses `saveTab` self-triggers without delaying external AI CLI edits noticeably. | y |
| Split View toolbar & search routing (`ARCH-06`) | Clicking/focusing either pane sets `focusedPane` (`'primary'` or `'secondary'`); `TopBar` and `FindReplaceBar` target the focused pane's `EditorView` | Matches standard multi-pane editor expectations without duplicating toolbars. | y |
| Scope of `validate_path_in_workspace` (`ARCH-02`) | Enforce strict canonical containment inside `workspace_root` on `rollback_file_changes` and reject `..` segments | Directly closes the path-traversal delete vulnerability without breaking multi-project file reading outside the active tree (e.g. wiki-links or recent files). | y |

**Open questions:** none - defaults logged above for user confirmation during spec review.

---

## User Stories

### P1: Unified Typed IPC & Rust Path Containment ⭐ MVP

**User Story**: As a developer maintaining Veu MD, I want all frontend-to-Rust IPC calls and `FileNode` types to share one strict TypeScript contract and destructive Rust rollback operations to validate workspace containment, so that contract drift and path traversal are prevented at compile time and runtime.

**Why P1**: Fixes an active security vulnerability (`rollback_file_changes` path traversal) and eliminates silent IPC contract mismatches across 22+ commands.

**Acceptance Criteria**:

1. The system SHALL define every active Tauri command registered in `src-tauri/src/lib.rs` inside `IpcCommandMap` in `src/types/ipc.ts`.
2. The system SHALL export a single canonical `FileNode` interface and a typed `ipcInvoke` helper used by `src/lib/services/fsService.ts` and `src/lib/services/guardrailsService.ts`.
3. IF `rollback_file_changes` receives a relative path containing `..` or resolving outside the canonical `workspace_root` THEN the system SHALL reject the operation with an error before calling `fs::remove_file` or `fs::remove_dir_all`.

**Independent Test**: Run `npm run check` (0 TS errors) and `cargo test --manifest-path src-tauri/Cargo.toml` with unit tests verifying path-traversal rejection in `rollback_file_changes`.

---

### P1: Store-Driven State & `App.svelte` Decomposition ⭐ MVP

**User Story**: As a developer, I want `App.svelte` to consume `projectStore.ts` directly and delegate tab/auto-save and modal-queue state to dedicated stores, so that state mutations are single-source-of-truth and testable in isolation.

**Why P1**: Eliminates circular state synchronization between `App.svelte` and `projectStore.ts` and breaks up the 2,400-line monolith.

**Acceptance Criteria**:

1. The system SHALL consume `openProjects`, `activeProjectId`, and `recentProjects` directly from `src/lib/stores/projectStore.ts` without maintaining parallel local copies or in-place `$:` sync loops in `src/App.svelte`.
2. The system SHALL manage open tabs, active tab selection, and per-tab auto-save timeout maps inside `src/lib/stores/tabStore.ts`.
3. The system SHALL manage modal dialog queues and promise resolution inside `src/lib/stores/modalStore.ts`.
4. WHEN resizing the Split View editor pane THEN the system SHALL reference the pane element via Svelte `bind:this` instead of `document.querySelector('.editor-pane')`.

**Independent Test**: Run `npm run check` and `npm run test:unit` verifying multi-project switching, tab dirty flush, and modal prompts continue passing.

---

### P2: Non-Blocking Backend & Debounced File Watcher

**User Story**: As a user running AI CLIs alongside the editor, I want external file watching to ignore my own saves and heavy directory/search/git commands to run asynchronously, so that the UI stays responsive on large workspaces.

**Why P2**: Prevents UI stalls and redundant verification storms without altering user-visible features.

**Acceptance Criteria**:

1. WHEN `write_text_file` or `saveTab` writes to the watched file THEN the system SHALL suppress redundant `file-changed-externally` notifications for that path within the 600ms self-write window.
2. WHEN external processes emit burst filesystem events on the watched file THEN the system SHALL debounce `file-changed-externally` emissions over a 250ms window.
3. WHEN `read_dir_tree`, `search_in_files`, or `get_workspace_diff` is invoked THEN the system SHALL execute filesystem and Git subprocess work inside `tauri::async_runtime::spawn_blocking`.

**Independent Test**: Run `cargo test --manifest-path src-tauri/Cargo.toml` and `npm run test:unit` verifying watcher and FS commands remain green.

---

### P2: Split View Active Pane Focus Routing

**User Story**: As a user editing two documents side-by-side, I want formatting toolbar buttons and Find/Replace to target whichever pane I focused last, so that Split View behaves predictably for both panes.

**Why P2**: Completes Split View parity without adding extra UI chrome.

**Acceptance Criteria**:

1. WHEN the user focuses or interacts with the primary or secondary editor pane THEN the system SHALL update `focusedPane` to `'primary'` or `'secondary'` and pass that pane's `EditorView` to `TopBar` and `FindReplaceBar`.
2. WHEN the secondary pane is closed THEN the system SHALL reset `focusedPane` to `'primary'`.

**Independent Test**: Open Split View in the UI/E2E or unit check, focus the secondary pane, and verify `TopBar` formatting and `FindReplaceBar` target the secondary `EditorView`.

---

## Edge Cases

- IF `saveTab` or `watch_file` fails on disk THEN the system SHALL surface a visible status notification instead of swallowing the error silently.
- IF `tabStore` switches projects while an async file read is in flight THEN the system SHALL guard tab state updates with `isSwitchingProject` so stale reads never overwrite the destination project's tabs.
- IF `validate_path_in_workspace` receives a non-existent parent path during `rollback_file_changes` THEN the system SHALL reject the request safely without panicking.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| ARCH-01 | P1: Unified Typed IPC & Rust Path Containment | Specify | Pending |
| ARCH-02 | P1: Unified Typed IPC & Rust Path Containment | Specify | Pending |
| ARCH-03 | P1: Store-Driven State & `App.svelte` Decomposition | Specify | Pending |
| ARCH-04 | P1: Store-Driven State & `App.svelte` Decomposition | Specify | Pending |
| ARCH-05 | P2: Non-Blocking Backend & Debounced File Watcher | Specify | Pending |
| ARCH-06 | P2: Split View Active Pane Focus Routing | Specify | Pending |
| ARCH-07 | P2: Non-Blocking Backend & Debounced File Watcher | Specify | Pending |

**Coverage:** 7 total, 0 mapped to tasks (awaiting spec approval)

---

## Sources

- `.specs/backlog/01-arquitetura-estrutura.md` - Source backlog defining `ARCH-01` through `ARCH-07`.
- `.specs/STATE.md` - Active architectural decisions (`AD-001` through `AD-015`).

---

## Success Criteria

- [ ] `npm run check` exits with 0 errors and 0 warnings.
- [ ] `npm run test:unit` passes all 25/25 suites.
- [ ] `cargo test --manifest-path src-tauri/Cargo.toml` passes all existing tests plus new path-containment and watcher tests.
- [ ] `src/App.svelte` delegates tab/auto-save and modal-queue logic to `tabStore.ts` and `modalStore.ts` and uses `projectStore.ts` directly.
