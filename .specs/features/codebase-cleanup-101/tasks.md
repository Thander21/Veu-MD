# Codebase Cleanup 1.0.1 Tasks

**Approved**: 2026-12-13 - user: "Approve and execute" (selected via approval prompt)
**Slice gate**: `node scripts/test_cleanup_101.mjs`
**Run cleanup**: `node scripts/test_cleanup_101.mjs`
**Run unit**: `npm test`
**Run e2e**: `npx playwright test`
**Run rust**: `npm run test:rust`
**Build**: `npm run build; npm run check; npm run check:clippy; npm test`

## Slices

- [x] **S1** Rust dead-code sweep + standing gate - CLN-01, CLN-03, CLN-04, CLN-09, CLN-14
  Where: `src-tauri/Cargo.toml`, `src-tauri/src/lib.rs`, `src-tauri/src/utils/tool_path.rs` (delete), `src-tauri/src/state.rs`, `src-tauri/capabilities/default.json`, `package.json` (drop 2 JS deps)
  Gate also runs: `npm run check:clippy`, `npm run test:rust`
- [x] **S2** File/version hygiene + 1.0.1 - CLN-02, CLN-11, CLN-12, CLN-13
  Where: `public/veu-logo.png` (delete), `scripts/test_ai_*.mjs` (delete 2, `Test deleted:` trailers), `.specs/STATE.md` (AD-040/041), `src/lib/ai` + `src/stores` (remove dirs), `npm run set-version 1.0.1`
- [x] **S3** Frontend dead-code sweep - CLN-05, CLN-06, CLN-07, CLN-10
  Where: `src/App.svelte`, `src/lib/components/TerminalPanel.svelte`, `src/lib/components/Sidebar.svelte`, `src/lib/components/CodeViewer.svelte`, `src/lib/components/GhostDiffViewer.svelte`, `src/types/ipc.ts`, `src/lib/editor/proseMirrorSetup.ts`
- [x] **S4** CSS + boot assets + katex dedupe - CLN-08, CLN-15, CLN-16, CLN-20
  Where: `src/app.css`, `src/main.ts`, `src/lib/editor/mathNodeView.ts`, `index.html`, `package.json`
  Gate also runs: `npm run build` (dist asserts)
- [x] **S5** Bundle surgery - CLN-17, CLN-18, CLN-19
  Where: `src/App.svelte`, `src/lib/components/TerminalPanel.svelte`, `src/lib/editor/mermaidNodeView.ts`, `vite.config.ts`
  Gate also runs: `npm run build`, `npx playwright test 01_wysiwyg_editor 02_projects_and_tabs 04_terminal_and_ai`
- [x] **S6** Correctness fixes - CLN-21, CLN-26, CLN-27, CLN-28
  Where: `src/App.svelte`, `src/lib/stores/tabStore.ts`, `src/lib/editor/mathNodeView.ts`, `src/lib/editor/proseMirrorSetup.ts`, `src/lib/components/Editor.svelte`, `src/lib/stores/projectStore.ts`
- [x] **S7** Editor + search hot paths - CLN-22, CLN-23
  Where: `src/lib/components/Editor.svelte`, `src/lib/editor/proseMirrorSetup.ts`, search/tree/backlink modules
- [x] **S8** Backend hot paths - CLN-24, CLN-25
  Where: `src-tauri/src/commands/fs_cmd.rs`, `src-tauri/src/commands/pty_cmd.rs`, `src-tauri/src/commands/watcher_cmd.rs`, `src-tauri/src/utils/base64.rs`
  Gate also runs: `npm run check:clippy`, `npm run test:rust`
- [x] **S9** Editor + file + modal modules - CLN-29, CLN-30, CLN-31
  Where: `src/lib/editor/editorCommands.ts` (new), `src/lib/fileIcon.ts` (new), `src/lib/components/VeuModal.svelte` (new) + 5 modal shells
- [x] **S10** Converter + node-view merges - CLN-32, CLN-33
  Where: converters, `src/lib/editor/proseMirrorSetup.ts`, node-view base (new)
- [x] **S11** Small dedupes - CLN-34, CLN-35
  Where: stores, `src/lib/services/fsService.ts`, `src/types/ipc.ts`, `src/App.svelte`, shared utils
- [ ] **S12** Monolith splits - CLN-36
  Where: `src/App.svelte` into focused modules; `src/lib/components/TerminalPanel.svelte` into focused modules
  Gate also runs: full `npx playwright test`
- [ ] **S13** Docs, scratch, tsconfig - CLN-37, CLN-38, CLN-39
  Where: `README.md`, `Docs/c.md`, `.notebook/`, `.harness-eval` (git rm + gitignore), `.veu/veu-orchestrator.md` (delete), `image.png` (delete), `tsconfig.json`

## Handoff

The feature's live state, written as it happens - a compaction gives no warning.

**Settled mid-build:** none
**Dispatched:** none
**Walked:** none
