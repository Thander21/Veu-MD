# Architecture & Structural Hardening Design

**Spec**: `.specs/features/architecture-structural-hardening/spec.md`  
**Status**: Approved

---

## Architecture Overview

Unify IPC contracts in `src/types/ipc.ts` with `ipcInvoke<K>()`, harden Rust filesystem/watcher commands in `fs_cmd.rs` and `watcher_cmd.rs`, extract `tabStore.ts` and `modalStore.ts` from `App.svelte`, connect `App.svelte` directly to `projectStore.ts`, and track `focusedPane` for Split View routing.

```mermaid
graph TD
    App["App.svelte"] --> ProjectStore["projectStore.ts"]
    App --> TabStore["tabStore.ts"]
    App --> ModalStore["modalStore.ts"]
    App --> TopBar["TopBar / FindReplaceBar (focusedPane)"]
    TabStore --> FsService["fsService.ts"]
    FsService --> IpcInvoke["ipcInvoke (src/types/ipc.ts)"]
    IpcInvoke --> FsCmd["fs_cmd.rs (async + validate_path_in_workspace)"]
    IpcInvoke --> WatcherCmd["watcher_cmd.rs (250ms debounce + self-write suppress)"]
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `IpcCommandMap`, `formatIpcError` | `src/types/ipc.ts` | Extend with missing commands and wrap `invoke()` in `ipcInvoke`. |
| `projectStore.ts` | `src/lib/stores/projectStore.ts` | Subscribe directly in `App.svelte` instead of duplicating local arrays. |
| `validate_safe_deletion_path` | `src-tauri/src/commands/fs_cmd.rs` | Complement with `validate_path_in_workspace` for `rollback_file_changes`. |

### Integration Points

| System | Integration Method |
| --- | --- |
| Tauri IPC (`invoke`) | Typed `ipcInvoke<K extends IpcCommandName>(cmd, args)` in `src/types/ipc.ts`. |
| File Watcher (`notify`) | `watcher_cmd.rs` debounces events and checks last self-write timestamp from `write_text_file`. |

---

## Components

### Typed IPC Client (`ipcInvoke`)
- **Purpose**: Single typed gateway for all Tauri `invoke` calls and canonical `FileNode` definition.
- **Location**: `src/types/ipc.ts`
- **Interfaces**:
  - `ipcInvoke<K extends IpcCommandName>(command: K, args?: IpcCommandMap[K]['args']): Promise<IpcCommandMap[K]['return']>`
- **Dependencies**: `@tauri-apps/api/core`
- **Reuses**: Existing `IpcCommandMap` and `formatIpcError`.

### Tab & Auto-Save Store (`tabStore.ts`)
- **Purpose**: Manage open tabs, active tab ID, `isSwitchingProject` guard, and per-tab `autoSaveTimeouts` `Map`.
- **Location**: `src/lib/stores/tabStore.ts`
- **Interfaces**:
  - `tabs`, `activeTabId`, `scheduleAutoSave`, `flushAutoSave`, `clearAllAutoSaves`
- **Dependencies**: `svelte/store`, `src/types/ipc.ts`
- **Reuses**: Existing `TabItem` shape from `App.svelte` / `projectStore.ts`.

### Modal Queue Store (`modalStore.ts`)
- **Purpose**: Manage `VeuModal` state and `Promise` resolvers outside `App.svelte`.
- **Location**: `src/lib/stores/modalStore.ts`
- **Interfaces**:
  - `modalState`, `showAlert`, `showConfirm`, `showPrompt`, `resolveModal`
- **Dependencies**: `svelte/store`, `src/lib/components/VeuModal.svelte`
- **Reuses**: Existing `ModalType` and `showAlert`/`showConfirm`/`showPrompt` signatures.

### Rust Workspace Path Validator & Async FS/Watcher
- **Purpose**: Enforce canonical workspace containment on `rollback_file_changes`, debounce `watcher_cmd.rs`, and run heavy FS/Git commands in `spawn_blocking`.
- **Location**: `src-tauri/src/commands/fs_cmd.rs`, `src-tauri/src/commands/watcher_cmd.rs`
- **Interfaces**:
  - `validate_path_in_workspace(root: &Path, relative_target: &str) -> Result<PathBuf, String>`
- **Dependencies**: `tauri::async_runtime::spawn_blocking`, `std::time::Instant`
- **Reuses**: `validate_safe_deletion_path` pattern in `fs_cmd.rs`.

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| `rollback_file_changes` receives `..` or outside path | Reject via `validate_path_in_workspace` with `Err(...)` | Operation blocked safely; error surfaced in status/modal. |
| `write_text_file` / `watch_file` fails | Propagate formatted error via `ipcInvoke` + `statusNotification` | User sees clear notification instead of silent failure. |

---

## Risks & Concerns

| Concern | Location (file:line) | Impact | Mitigation |
| --- | --- | --- | --- |
| `App.svelte` has 25 unit-test source assertions | `scripts/test_*.mjs` | Extracting functions out of `App.svelte` without preserving expected symbols could fail string-matching unit tests | Run `npm run test:unit` after `T9` and keep thin delegating wrappers in `App.svelte` where existing tests assert symbol names. |
| `spawn_blocking` requires `async fn` signature | `src-tauri/src/commands/fs_cmd.rs:19, 375, 573` | Rust compiler errors if callers expect sync | Only Tauri IPC invokes these commands; update `#[tauri::command] pub async fn`. |

---

## Tech Decisions (only non-obvious ones)

| Decision | Choice | Rationale |
| --- | --- | --- |
| Self-write suppression mechanism | Track `(path, Instant)` in `AppState` updated by `write_text_file` and checked in `watcher_cmd.rs` | Avoids changing frontend `saveTab` IPC signatures while suppressing OS bursts reliably. |
