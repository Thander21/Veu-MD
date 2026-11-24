# terminal-and-code-readability verification

**Verdict**: PASS
**Proofs**: `proofs.md` at `8a07c57`
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `src-tauri/src/commands/pty_cmd.rs` `test_pty_env_truecolor_and_utf8` | yes |
| C2 | `scripts/test_terminal_ux_and_cleanup.mjs` `TerminalPanel enforces Unicode fonts, stable auto-scroll, and native CLI prompts` | yes |
| C3 | `scripts/test_terminal_ux_and_cleanup.mjs` `TerminalPanel enforces Unicode fonts, stable auto-scroll, and native CLI prompts` | yes |
| C4 | `scripts/test_code_viewer.mjs` `Modo de leitura formatada read-only com seleção, cópia e auto-formatação (CODE-04)` | yes |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| `TerminalPanel.svelte` bypasses `resolve_default_shell()` so `pwsh.exe` is never prioritized | `TerminalPanel.svelte:173,394,863` pass `"powershell.exe"` to `createTerminalSession` -> `spawnTerminalIpc`, so `pty_cmd.rs:75` receives `Some("powershell.exe")` instead of `None` | Pass `undefined` (omit `shell`) by default in `createTerminalSession`, `ensureSessionForActiveProject`, and `runCommandInTerminal` so `pty_cmd.rs` uses `resolve_default_shell()`, and add a unit/integration test covering `resolve_default_shell` and `-NoLogo`/UTF-8 args | `8a07c57` (C1) |
| `CodeViewer.svelte` still has `color: ... !important` on `.cm-content` and `.cm-line` in `<style>` | `CodeViewer.svelte:514` and `CodeViewer.svelte:524` declare `color: var(--veu-text-color, #cdd6f4) !important;`; `scripts/test_code_viewer.mjs:105-106` only checked JS object literal syntax | Remove `!important` from `color` in `:global(.codemirror-mount-area .cm-content)` and `:global(.codemirror-mount-area .cm-line)` in `CodeViewer.svelte`, and assert in `test_code_viewer.mjs` (or a DOM test) that no `.cm-content`/`.cm-line` rule forces `color: ... !important` | `8a07c57` (C4) |
| `CodeViewer.svelte` reactive `$:` block reverts auto-formatted minified view and skips `rawOriginalContent` / language updates | `CodeViewer.svelte:264-275`: `initEditor()` formats `initialDoc` while `content` remains minified; on any subsequent reactive run `currentDoc !== content` dispatches raw `content` and triggers `onContentChange` | Track `lastPropContent` / `lastFileName` in `CodeViewer.svelte` (or re-run `resolveInitialDisplayContent` with `ignoreProgrammaticUpdate = true` when `content` prop changes externally) and test minified auto-format + `Original`/`Formatado` toggle at runtime | `8a07c57` (C4) |
| C2 and C3 rely on static file-content `includes()` checks without verifying WebGL `onContextLoss` fallback or runtime scroll behavior | `scripts/test_terminal_ux_and_cleanup.mjs:144-147` does not check `onContextLoss` fallback (TERM-01 AC 4) or `activeVersion = "11"`, and does not exercise scroll anchoring vs. scrolled-up state | Add assertions/tests for `onContextLoss` Canvas/DOM fallback, `activeVersion = "11"`, and runtime scroll-anchoring behavior (at-bottom vs. scrolled-up) | `8a07c57` (C2, C3) |
