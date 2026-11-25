# Architecture & Structural Hardening verification

**Verdict**: PASS
**Proofs**: `proofs.md` at 7732884
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `scripts/test_arch_hardening.mjs` `ARCH-01: comandos IPC unificados + ipcInvoke + FileNode único` | yes |
| C2 | `src-tauri/src/commands/fs_cmd.rs` `tests::test_rollback_rejects_path_traversal` | yes |
| C3 | `scripts/test_arch_hardening.mjs` `ARCH-03 & ARCH-04: projectStore, tabStore, modalStore (runtime) e bind:this` | yes |
| C4 | `src-tauri/src/commands/watcher_cmd.rs` `tests::test_watcher_debounce_and_self_write_suppression` | yes |
| C5 | `src-tauri/src/commands/fs_cmd.rs` `tests::test_async_fs_and_diff_commands` | yes |
| C6 | `scripts/test_arch_hardening.mjs` `ARCH-06: Split View focusedPane routing` | yes |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| `C3` does not verify `tabStore`/`modalStore` runtime behavior and misses local `tabs`/`activeTabId` in `App.svelte` | `scripts/test_arch_hardening.mjs:43-48` only runs `includes(...)` on source text; `src/App.svelte:86-87` still declares `let tabs: TabItem[] = []` and `let activeTabId: string or null = null` | Either migrate `tabs`/`activeTabId` fully into `tabStore.ts` or add runtime unit tests for `tabStore.ts` (`scheduleTabAutoSave`/`clearTabAutoSave`) and `modalStore.ts` (`openPromptModalStore`/`openConfirmModalStore`/`confirmActiveModal`/`cancelActiveModal`) | 7732884 |
| `C5` proves only 1 of 3 async `spawn_blocking` commands | `src-tauri/src/commands/fs_cmd.rs:814-825` (`test_search_empty_query`) only calls `search_in_files` with `"   "`; `read_dir_tree` and `get_workspace_diff` have no Rust unit tests | Add Rust unit tests invoking `read_dir_tree` and `get_workspace_diff` via `tauri::async_runtime::block_on` on a temp directory | 7732884 |
| `C6` assertion is looser than AC 1 and AC 2 | `scripts/test_arch_hardening.mjs:52-58` passes even if `focusedEditorView` ignores `secondaryEditorView`, only one component receives `editorView={focusedEditorView}`, or closing split view does not reset `focusedPane` | Assert `focusedEditorView` ternary derivation, both `TopBar` and `FindReplaceBar` bindings, and `focusedPane = 'primary'` inside split-close handling (or test via Playwright E2E) | 7732884 |
