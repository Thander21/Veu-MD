# Architecture Flow
> Tauri v2 + Rust backend with Svelte 5 + ProseMirror WYSIWYG frontend

Entry Frontend: `src/main.ts` → `src/App.svelte`
Entry Backend: `src-tauri/src/main.rs:main()` → `src-tauri/src/lib.rs:run()`

## 1. Core Editing Pipeline
- View layer: `src/lib/components/Editor.svelte` hosting `EditorView` (ProseMirror)
- Schema & Parser/Serializer: `src/lib/editor/proseMirrorSetup.ts:veuSchema`
  - Parser: `veuMarkdownParser` (markdown-it tokenizer with GFM tables + strikethrough)
  - Serializer: `veuMarkdownSerializer` (writes standard GFM Markdown to disk)
- Persistence: `src/lib/services/fsService.ts` calling Rust `src-tauri/src/commands/fs_cmd.rs` via `invoke()`

## 2. Terminal Engine (xterm.js único)
- Frontend: `src/lib/components/TerminalPanel.svelte` hosting one `@xterm/xterm` instance per tab
- Setup: `src/lib/terminal/xtermSetup.ts` (terminal options, Unicode11/fit/WebLinks addons, WebGL→Canvas→DOM fallback, key/context handlers)
- Config: `convertEol: false` + ConPTY backend (Windows), `scrollback: 500` memory ceiling per tab
- IPC backend: `src-tauri/src/commands/pty_cmd.rs:spawn_terminal()`, `write_terminal()`, `kill_terminal()` via crate `portable-pty`
- Streaming: async thread emitting `term-output-{termId}` events to frontend listeners (registered before spawn)

## 3. Multi-Project & Workspace Flow
- Store: `src/lib/stores/projectStore.ts` (localStorage debounce 500ms in `src/App.svelte:debouncedSaveProjects`)
- Isolated sessions: Terminal PTY sessions retain child handle in Rust `src-tauri/src/state.rs:TerminalSession` per `termId` (keyed by project)

Updated: 2026-12-13

