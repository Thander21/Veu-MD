# Terminal UX and Legacy Cleanup Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/terminal-ux-and-legacy-cleanup/design.md`
**Status**: Done
**Approved**: 2026-11-23 - user: "sim aprovado"
**Build**: `npm run check; npm run build; npm run test:unit`
**Run unit**: `node scripts/test_terminal_ux_and_cleanup.mjs`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md`, `package.json`, `scripts/run_all_tests.mjs`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Domain / Utils (`terminalContext.ts`) | unit | 1:1 to spec ACs + edge cases | `scripts/test_terminal_ux_and_cleanup.mjs` | `node scripts/test_terminal_ux_and_cleanup.mjs` |
| UI Components (`TerminalPanel`, `AiLaunchModal`) | unit + typecheck | Svelte check + Vite build + DOM/source assertions | `scripts/test_terminal_ux_and_cleanup.mjs` | `npm run check; npm run build` |
| Docs (`AGENTS.md`, `STATE.md`) | none | build gate only | - | build gate only |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | After tasks with unit tests | `node scripts/test_terminal_ux_and_cleanup.mjs` |
| Full | After UI/integration changes | `npm run check; node scripts/test_terminal_ux_and_cleanup.mjs` |
| Build | After phase completion | `npm run check; npm run build; npm run test:unit` |

---

## Execution Plan

### Phase 1: Pure Context Rules & AI Launch Modal

```
T1 → T2
```

### Phase 2: TerminalPanel Refactoring

```
T2 → T3 → T4 → T5
```

### Phase 3: Chat IA Removal, Test Suite Sync & Documentation

```
T5 → T6 → T7 → T8
```

---

## Task Breakdown

### T1: [x] Create `terminalContext.ts` with footer state rules and 4-AI launch catalog
**Where**: `src/lib/utils/terminalContext.ts`
**Depends on**: none
**Tests**: `scripts/test_terminal_ux_and_cleanup.mjs`
**Gate**: `node scripts/test_terminal_ux_and_cleanup.mjs`
**Done When**: `terminalContext.ts` exports all 4 AI launch configs (`claude`, `agy`, `muse`, `codex`) and contextual footer state helpers, and all unit tests pass.

### T2: [x] Create `AiLaunchModal.svelte` for Normal vs Full Permission selection
**Where**: `src/lib/components/AiLaunchModal.svelte`
**Depends on**: T1
**Tests**: `scripts/test_terminal_ux_and_cleanup.mjs`
**Gate**: `npm run check; node scripts/test_terminal_ux_and_cleanup.mjs`
**Done When**: `AiLaunchModal.svelte` renders Normal and Full Permission modes with exact commands and caution warning, passes `svelte-check`.

### T3: [x] Refactor `TerminalPanel.svelte` footer, contextual `Aprovar`/`Abortar`, and 4-AI modal integration
**Where**: `src/lib/components/TerminalPanel.svelte`
**Depends on**: T2
**Tests**: `scripts/test_terminal_ux_and_cleanup.mjs`
**Gate**: `npm run check; node scripts/test_terminal_ux_and_cleanup.mjs`
**Done When**: `Aprovar`, `Abortar`, and `Limpar` live in the bottom footer bar, `Aprovar`/`Abortar` use `resolveFooterActionsState`, duplicate top `Limpar` is removed, and clicking any of the 4 AI buttons opens `AiLaunchModal`.

### T4: [x] Fix `TerminalPanel.svelte` first-open theme colors and blinking cursor initialization
**Where**: `src/lib/components/TerminalPanel.svelte`
**Depends on**: T3
**Tests**: `scripts/test_terminal_ux_and_cleanup.mjs`
**Gate**: `npm run check; node scripts/test_terminal_ux_and_cleanup.mjs`
**Done When**: First open of `TerminalPanel` reapplies active theme, clears WebGL texture atlas, refreshes buffer, and focuses with `cursorBlink: true` after container becomes visible with positive dimensions.

### T5: [x] Remove VeuLab (`TerminalVeuPanel.svelte` and dual-engine switcher)
**Where**: `src/lib/components/TerminalPanel.svelte`
**Depends on**: T4
**Tests**: `scripts/test_terminal_ux_and_cleanup.mjs`
**Gate**: `npm run check; node scripts/test_terminal_ux_and_cleanup.mjs`
**Done When**: `TerminalVeuPanel.svelte` is deleted and `TerminalPanel.svelte` has zero `terminalEngine` / `VeuLab` references.

### T6: [x] Remove Chat IA components, store, and triggers from `App.svelte`, `TopBar.svelte`, `ProjectSidebar.svelte`
**Where**: `src/App.svelte`
**Depends on**: T5
**Tests**: `scripts/test_terminal_ux_and_cleanup.mjs`
**Gate**: `npm run check; node scripts/test_terminal_ux_and_cleanup.mjs`
**Done When**: `AiAssistantPanel.svelte`, `AiMessageRenderer.svelte`, `AiWizardView.svelte`, `AiSettingsView.svelte`, `aiChatStore.ts`, `aiProviders.ts` are removed and all triggers (`aiAssistantOpen`, `Ctrl+L`, Chat/Wizard buttons) are removed from `App.svelte`, `TopBar.svelte`, `ProjectSidebar.svelte`, and `TerminalPanel.svelte`.

### T7: [x] Sync `scripts/run_all_tests.mjs` with removed VeuLab/Chat IA suites and new test suite
**Where**: `scripts/run_all_tests.mjs`
**Depends on**: T6
**Tests**: `scripts/test_terminal_ux_and_cleanup.mjs`
**Gate**: `npm run check; npm run build; npm run test:unit`
**Done When**: Obsolete VeuLab/Chat IA test entries are removed from `run_all_tests.mjs`, `test_terminal_ux_and_cleanup.mjs` is registered, and `npm run test:unit` passes 100%.

### T8: [x] Update `AGENTS.md` and `.specs/STATE.md` to reflect xterm-only terminal and Chat IA/VeuLab removal
**Where**: `AGENTS.md`
**Depends on**: T7
**Tests**: none (documentation only; verified via build gate)
**Gate**: `npm run check; npm run build; npm run test:unit`
**Done When**: `AGENTS.md` documents single-engine `xterm.js`, contextual footer actions, 4-AI launch mode prompt, and has no obsolete VeuLab/Chat IA invariants.

---

## Checks

**C1** - `Aprovar`, `Abortar`, and `Limpar` are in the terminal footer and `Aprovar`/`Abortar` visibility is strictly contextual (TERM-01, TERM-02, AC 1-8)
Proof: run unit | ✓ resolveFooterActionsState hides Aprovar/Abortar when idle and shows each only in context

**C2** - `TerminalPanel.svelte` renders footer bar at bottom without duplicate top Clear button or VeuLab switcher (TERM-01, CLEAN-01, AC 1)
Proof: run unit | ✓ TerminalPanel uses bottom footer bar without VeuLab or Chat IA references

**C3** - First-open terminal applies theme colors, clears WebGL texture atlas, refreshes buffer, and focuses blinking cursor (TERM-03, AC 1-3)
Proof: run unit | ✓ TerminalPanel syncs theme, WebGL atlas, refresh, and focus on first open

**C4** - All 4 AI CLIs (`claude`, `agy`, `muse`, `codex`) provide exact Normal and Full Permission commands with caution warning (TERM-04, AC 1-5)
Proof: run unit | ✓ AI_CLI_LAUNCH_MODES defines exact Normal and Full Permission commands with caution note for all 4 CLIs

**C5** - `AiLaunchModal.svelte` displays Normal/Full Permission options, warning, and closes on `Escape` (TERM-04, AC 1-5)
Proof: run unit | ✓ AiLaunchModal renders both modes, caution warning, and Escape handler

**C6** - VeuLab and Chat IA files and UI triggers are completely removed (CLEAN-01, AC 1-2)
Proof: run unit | ✓ Obsolete VeuLab and Chat IA files and triggers are absent

**C7** - `AGENTS.md` is updated to reflect single-engine `xterm.js` and removed VeuLab/Chat IA (DOC-01, AC 3)
Proof: run unit | ✓ AGENTS.md reflects xterm-only terminal without VeuLab or Chat IA

---

## Handoff

**Dispatched:** Verifier at 710553d (returned)
