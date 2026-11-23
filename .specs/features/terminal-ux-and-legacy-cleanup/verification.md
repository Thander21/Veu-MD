# terminal-ux-and-legacy-cleanup verification

**Verdict**: PASS
**Proofs**: `proofs.md` at 08fcc37
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `scripts/test_terminal_ux_and_cleanup.mjs` `resolveFooterActionsState hides Aprovar/Abortar when idle and shows each only in context` | yes |
| C2 | `scripts/test_terminal_ux_and_cleanup.mjs` `TerminalPanel uses bottom footer bar without VeuLab or Chat IA references` | yes |
| C3 | `scripts/test_terminal_ux_and_cleanup.mjs` `TerminalPanel syncs theme, WebGL atlas, refresh, and focus on first open` | yes |
| C4 | `scripts/test_terminal_ux_and_cleanup.mjs` `AI_CLI_LAUNCH_MODES defines exact Normal and Full Permission commands with caution note for all 4 CLIs` | yes |
| C5 | `scripts/test_terminal_ux_and_cleanup.mjs` `AiLaunchModal renders both modes, caution warning, and Escape handler` | yes |
| C6 | `scripts/test_terminal_ux_and_cleanup.mjs` `Obsolete VeuLab and Chat IA files and triggers are absent` | yes |
| C7 | `scripts/test_terminal_ux_and_cleanup.mjs` `AGENTS.md reflects xterm-only terminal without VeuLab or Chat IA` | yes |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| `handleConfirmAiLaunch` silently drops the AI command when no active terminal session exists | `src/lib/components/TerminalPanel.svelte:92-99,413-420` — `injectToActiveTerminal` returns early when `getActiveTab()` is undefined, violating spec edge case ("ensure a terminal session is spawned before injecting the chosen command") | In `handleConfirmAiLaunch` (or `injectToActiveTerminal`), call `await createTerminalSession('powershell.exe', currentFolderPath \|\| undefined)` if `!getActiveTab()` before writing `command + "\r"`, and add a check/test for this path | 08fcc37 |
| C2 test does not verify absence of duplicate top Clear (`Limpar`) button | `scripts/test_terminal_ux_and_cleanup.mjs:108-113` — only checks `termPanelSrc.includes('terminal-footer-bar')`, so a duplicate `Limpar` / `handleClearTerminal` button in `.terminal-bar` or `.command-deck-bar` would still pass | Assert in `scripts/test_terminal_ux_and_cleanup.mjs` that `handleClearTerminal` appears only once in markup (inside `.terminal-footer-bar`) and not in `.terminal-bar` / `.command-deck-bar` | 08fcc37 |
