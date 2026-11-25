# Architecture & Structural Hardening Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/architecture-structural-hardening/design.md`
**Status**: Done
**Approved**: 2026-11-25 - user: "sim aprvado"
**Build**: `npm run check; "$USERPROFILE/.cargo/bin/cargo.exe" check --manifest-path src-tauri/Cargo.toml`
**Run unit**: `npm run test:unit`
**Run rust**: `"$USERPROFILE/.cargo/bin/cargo.exe" test --manifest-path src-tauri/Cargo.toml`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines (`AGENTS.md`), and spec - confirm before Execute. Guidelines found: `AGENTS.md`, `package.json`, `scripts/run_all_tests.mjs`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| IPC Contracts & Stores (`src/types/ipc.ts`, `src/lib/stores/*.ts`) | unit | 1:1 to spec ACs; contract completeness + store state transitions | `scripts/test_*.mjs` | `npm run test:unit` |
| Rust Commands (`src-tauri/src/commands/*.rs`) | unit | Path traversal rejection, async FS/Git, watcher debounce logic | `src-tauri/src/commands/*.rs` (`#[cfg(test)]`) | `cargo test --manifest-path src-tauri/Cargo.toml` |
| UI Integration (`src/App.svelte`) | unit + typecheck | Typecheck 0 errors + existing unit suite green | `src/App.svelte` | `npm run check` |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | After tasks with unit tests only | `npm run check; npm run test:unit` |
| Full | After Rust + frontend integration tasks | `npm run check; npm run test:unit; & "$env:USERPROFILE\.cargo\bin\cargo.exe" test --manifest-path src-tauri/Cargo.toml` |
| Build | After phase completion | `npm run check; npm run test:unit; & "$env:USERPROFILE\.cargo\bin\cargo.exe" check --manifest-path src-tauri/Cargo.toml` |

---

## Execution Plan

Phases are ordered and run sequentially - each phase completes before the next begins, and tasks within a phase execute in order.

### Phase 1: IPC Contracts & Rust Backend Hardening

Unifies TypeScript IPC contracts and hardens Rust filesystem & watcher commands.

```
T1 → T2
T1 → T3
T1 → T4
T5
T6
```

### Phase 2: Store Extraction, `App.svelte` Decomposition & Verification

Extracts `tabStore.ts` and `modalStore.ts`, connects `projectStore.ts`, routes Split View focus, and adds unit proofs.

```
T2 → T7 → T9
T8 → T9
T3 → T9
T4 → T9
T5 → T9
T6 → T9
T9 → T10 → T11
```

---

## Task Breakdown

### T1: Unify `IpcCommandMap`, `FileNode`, and `ipcInvoke` in `ipc.ts`

**What**: Add the 5 missing active IPC commands (`move_entry`, `duplicate_entry`, `reveal_in_explorer`, `get_workspace_diff`, `rollback_file_changes`) and export `ipcInvoke` in `src/types/ipc.ts`.
**Where**: `src/types/ipc.ts`
**Depends on**: None
**Reuses**: Existing `IpcCommandMap` and `formatIpcError` in `src/types/ipc.ts`
**Requirement**: ARCH-01

**Done when**:

- [x] All active commands from `src-tauri/src/lib.rs` exist in `IpcCommandMap`
- [x] `ipcInvoke<K extends IpcCommandName>` is exported and typed
- [x] `npm run check` passes with 0 errors

**Tests**: unit
**Gate**: quick

---

### T2: Re-export canonical `FileNode` from `src/lib/types.ts`

**What**: Replace the duplicate `FileNode` interface in `src/lib/types.ts` with a re-export from `src/types/ipc.ts`.
**Where**: `src/lib/types.ts`
**Depends on**: T1
**Reuses**: `FileNode` in `src/types/ipc.ts`
**Requirement**: ARCH-01

**Done when**:

- [x] `src/lib/types.ts` re-exports `FileNode` from `../types/ipc`
- [x] `npm run check` passes with 0 errors

**Tests**: unit
**Gate**: quick

---

### T3: Adopt `ipcInvoke` in `fsService.ts`

**What**: Replace untyped `invoke(...)` calls in `src/lib/services/fsService.ts` with `ipcInvoke`.
**Where**: `src/lib/services/fsService.ts`
**Depends on**: T1
**Reuses**: `ipcInvoke` from `src/types/ipc.ts`
**Requirement**: ARCH-01

**Done when**:

- [x] All `invoke` calls in `fsService.ts` use `ipcInvoke`
- [x] `npm run check` and `npm run test:unit` pass

**Tests**: unit
**Gate**: quick

---

### T4: Adopt `ipcInvoke` in `guardrailsService.ts`

**What**: Replace untyped `invoke(...)` calls in `src/lib/services/guardrailsService.ts` with `ipcInvoke`.
**Where**: `src/lib/services/guardrailsService.ts`
**Depends on**: T1
**Reuses**: `ipcInvoke` from `src/types/ipc.ts`
**Requirement**: ARCH-01

**Done when**:

- [x] All `invoke` calls in `guardrailsService.ts` use `ipcInvoke`
- [x] `npm run check` and `npm run test:unit` pass

**Tests**: unit
**Gate**: quick

---

### T5: Harden `rollback_file_changes` and make heavy FS/Git commands `async` in `fs_cmd.rs`

**What**: Add `validate_path_in_workspace` to `rollback_file_changes`, convert `read_dir_tree`, `search_in_files`, and `get_workspace_diff` to `async fn` via `spawn_blocking`, and add Rust unit tests.
**Where**: `src-tauri/src/commands/fs_cmd.rs`
**Depends on**: None
**Reuses**: `validate_safe_deletion_path` pattern in `src-tauri/src/commands/fs_cmd.rs`
**Requirement**: ARCH-02, ARCH-07

**Done when**:

- [x] `rollback_file_changes` rejects `..` and paths outside canonical `workspace_root`
- [x] `read_dir_tree`, `search_in_files`, and `get_workspace_diff` execute in `tauri::async_runtime::spawn_blocking`
- [x] Rust unit test `test_rollback_rejects_path_traversal` passes in `cargo test`

**Tests**: unit
**Gate**: full

---

### T6: Add 250ms debounce and 600ms self-write suppression in `watcher_cmd.rs`

**What**: Debounce `notify` events over 250ms and suppress `file-changed-externally` within 600ms of a local write, with a Rust unit test for the debounce/suppression helper.
**Where**: `src-tauri/src/commands/watcher_cmd.rs`
**Depends on**: None
**Reuses**: `notify::RecommendedWatcher` setup in `src-tauri/src/commands/watcher_cmd.rs`
**Requirement**: ARCH-05

**Done when**:

- [x] `watcher_cmd.rs` debounces burst events (250ms) and skips self-writes (600ms)
- [x] Rust unit test `test_watcher_debounce_and_self_write_suppression` passes in `cargo test`

**Tests**: unit
**Gate**: full

---

### T7: Create `src/lib/stores/tabStore.ts`

**What**: Extract tab state (`tabs`, `activeTabId`), `isSwitchingProject` guard, and per-tab `autoSaveTimeouts` `Map` management into `src/lib/stores/tabStore.ts`.
**Where**: `src/lib/stores/tabStore.ts`
**Depends on**: T2
**Reuses**: `TabItem` from `src/lib/stores/projectStore.ts`
**Requirement**: ARCH-04

**Done when**:

- [x] `tabStore.ts` exports tab state and auto-save schedule/flush helpers
- [x] `npm run check` passes with 0 errors

**Tests**: unit
**Gate**: quick

---

### T8: Create `src/lib/stores/modalStore.ts`

**What**: Extract `modalState`, `showAlert`, `showConfirm`, `showPrompt`, and `resolveModal` into `src/lib/stores/modalStore.ts`.
**Where**: `src/lib/stores/modalStore.ts`
**Depends on**: None
**Reuses**: `ModalType` from `src/lib/components/VeuModal.svelte`
**Requirement**: ARCH-04

**Done when**:

- [x] `modalStore.ts` exports modal state and promise helpers
- [x] `npm run check` passes with 0 errors

**Tests**: unit
**Gate**: quick

---

### T9: Integrate `projectStore.ts`, `tabStore.ts`, `modalStore.ts`, `bind:this`, and Split View `focusedPane` in `App.svelte`

**What**: Remove parallel project state in `App.svelte` in favor of `projectStore.ts`, delegate tab/auto-save and modal queues to `tabStore.ts`/`modalStore.ts`, replace `document.querySelector('.editor-pane')` with `bind:this`, and route `TopBar`/`FindReplaceBar` to `focusedPane`.
**Where**: `src/App.svelte`
**Depends on**: T3, T4, T5, T6, T7, T8
**Reuses**: `projectStore.ts`, `tabStore.ts`, `modalStore.ts`
**Requirement**: ARCH-03, ARCH-04, ARCH-06

**Done when**:

- [x] No parallel `let openProjects` / in-place `$:` sync loop in `App.svelte`
- [x] `focusedPane` (`'primary' | 'secondary'`) routes `TopBar` and `FindReplaceBar` to the focused `EditorView`
- [x] `document.querySelector('.editor-pane')` replaced by `bind:this`
- [x] `npm run check` and `npm run test:unit` pass

**Tests**: unit
**Gate**: full

---

### T10: Add `scripts/test_arch_hardening.mjs`

**What**: Create unit test script verifying `IpcCommandMap` coverage, canonical `FileNode`, `tabStore`/`modalStore` behavior, `projectStore` wiring, and `focusedPane` routing in `App.svelte`.
**Where**: `scripts/test_arch_hardening.mjs`
**Depends on**: T9
**Reuses**: Pattern from `scripts/test_ipc_and_ringbuffer.mjs`
**Requirement**: ARCH-01, ARCH-03, ARCH-04, ARCH-06

**Done when**:

- [x] `node scripts/test_arch_hardening.mjs` passes all assertions

**Tests**: unit
**Gate**: quick

---

### T11: Register `test_arch_hardening.mjs` in `scripts/run_all_tests.mjs`

**What**: Add `Architecture Structural Hardening` (`test_arch_hardening.mjs`) to `scripts/run_all_tests.mjs`.
**Where**: `scripts/run_all_tests.mjs`
**Depends on**: T10
**Reuses**: Existing test runner entry format in `scripts/run_all_tests.mjs`
**Requirement**: ARCH-01, ARCH-03, ARCH-04, ARCH-06

**Done when**:

- [x] `npm run test:unit` runs and passes `Architecture Structural Hardening`

**Tests**: unit
**Gate**: build

---

## Checks

**C1** - Every active command in `src-tauri/src/lib.rs` is typed in `IpcCommandMap`, `FileNode` is unified, and `fsService`/`guardrailsService` use `ipcInvoke` (ARCH-01, AC 1, AC 2)
Proof: run unit | ▶ Testando: Architecture Structural Hardening... ✓ PASSOU

**C2** - `rollback_file_changes` rejects `..` and paths outside canonical `workspace_root` (ARCH-02, AC 3)
Proof: run rust | test commands::fs_cmd::tests::test_rollback_rejects_path_traversal ... ok

**C3** - `App.svelte` uses `projectStore.ts` directly and delegates tab/auto-save and modal queues to `tabStore.ts` and `modalStore.ts` with `bind:this` (ARCH-03 AC 1, ARCH-04 AC 2, AC 3, AC 4)
Proof: run unit | ▶ Testando: Architecture Structural Hardening... ✓ PASSOU

**C4** - `watcher_cmd.rs` debounces events (250ms) and suppresses self-writes (600ms) (ARCH-05, AC 1, AC 2)
Proof: run rust | test commands::watcher_cmd::tests::test_watcher_debounce_and_self_write_suppression ... ok

**C5** - `read_dir_tree`, `search_in_files`, and `get_workspace_diff` run inside `spawn_blocking` (ARCH-07, AC 3)
Proof: run rust | test commands::fs_cmd::tests::test_async_fs_and_diff_commands ... ok

**C6** - Split View tracks `focusedPane` (`'primary' | 'secondary'`) and routes `TopBar` / `FindReplaceBar` to the active pane (ARCH-06, AC 1, AC 2)
Proof: run unit | ▶ Testando: Architecture Structural Hardening... ✓ PASSOU
