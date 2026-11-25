# Performance Refactoring Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: Skipped (straightforward optimization & bug-fix refactoring)
**Status**: Done
**Approved**: 2026-11-25 - user: "aprovado"
**Build**: `npm run check; npm run build`
**Run unit**: `node scripts/test_performance_refactoring.mjs`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines (`AGENTS.md`), and spec - confirm before Execute. Guidelines found: `AGENTS.md`, `package.json`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| App State & Tab Lifecycle (`src/App.svelte`) | unit | 1:1 to spec ACs (`PERF-01`, `PERF-02`) + edge cases | `scripts/test_*.mjs` | `npm run test:unit` |
| Editor & ProseMirror (`src/lib/components/Editor.svelte`, `src/lib/editor/proseMirrorSetup.ts`) | unit | 1:1 to spec ACs (`PERF-05`) + multi-match single-pass | `scripts/test_*.mjs` | `npm run test:unit` |
| Viewers & Panels (`CodeViewer.svelte`, `TerminalPanel.svelte`, `Sidebar.svelte`) | unit | 1:1 to spec ACs (`PERF-03`, `PERF-04`, `PERF-06`, `PERF-08`) + cleanup | `scripts/test_*.mjs` | `npm run test:unit` |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | After tasks with unit tests | `npm run check; npm run test:unit` |
| Full | After multi-component integration | `npm run check; npm run test:unit; npm run build` |
| Build | After phase completion | `npm run check; npm run test:unit; npm run build` |

---

## Execution Plan

Phases are ordered and run sequentially - each phase completes before the next begins, and tasks within a phase execute in order.

### Phase 1: `App.svelte` Keystroke & Auto-Save Integrity

Eliminates per-keystroke array cloning/IPC storms and fixes `saveTab` / `handleSelectTab` bugs.

```
T1 → T2
```

### Phase 2: `CodeViewer`, `Editor` & ProseMirror Performance

Fixes `CodeViewer` keystroke loop + lazy CodeMirror, throttles `Editor` stats, and refactors ProseMirror converters to $O(N)$.

```
T3
T4
T5
```

### Phase 3: Component Hygiene & Full Verification

Cleans up subscriptions/timers/listeners, guards `Sidebar` task scan, and consolidates verification proofs.

```
T6
T2 → T7
T3 → T7
T4 → T7
T5 → T7
T6 → T7
```

---

## Task Breakdown

### T1: Guard `tabs` reassignment and reactive `$:` blocks in `App.svelte`

**What**: Reassign `tabs = [...tabs]` only when `isDirty` transitions `false -> true` and guard `updateWindowTitle`, `refreshBacklinksForCurrentTab`, and `setActiveDocumentDir` with sentinel variables (`prevTitleKey`, `prevActivePath`, `prevActiveDirPath`).
**Where**: `src/App.svelte`
**Depends on**: None
**Reuses**: Existing `updateWindowTitle`, `refreshBacklinksForCurrentTab`, and `setActiveDocumentDir` in `src/App.svelte`
**Requirement**: PERF-01

**Done when**:

- [x] `tabs = [...tabs]` is skipped when `isDirty` is already `true`
- [x] `prevTitleKey`, `prevActivePath`, and `prevActiveDirPath` sentinels prevent redundant reactive runs on content-only edits
- [x] Unit tests in `scripts/test_performance_refactoring.mjs` cover `PERF-01` AC 1 and AC 2
- [x] Gate check passes: `npm run check; npm run test:unit`

**Tests**: unit
**Gate**: quick

---

### T2: Fix `saveTab` race condition, `handleSelectTab` frontmatter, and unify handlers in `App.svelte`

**What**: Capture `savedContent` before `await` in `saveTab` before clearing `isDirty`, apply `extractFrontmatter` in `handleSelectTab`, and unify `handleEditorContentChange` and `handleSecondaryEditorContentChange` into a single parameterized helper.
**Where**: `src/App.svelte`
**Depends on**: T1
**Reuses**: `extractFrontmatter` in `src/lib/utils/frontmatter.ts`
**Requirement**: PERF-02

**Done when**:

- [x] `saveTab` only sets `targetTab.isDirty = false` when `targetTab.content === savedContent`
- [x] `handleSelectTab` strips YAML frontmatter via `extractFrontmatter(diskContent)` for Markdown tabs
- [x] Primary and secondary content changes use one shared parameterized helper
- [x] Unit tests in `scripts/test_performance_refactoring.mjs` cover `PERF-02` AC 3, AC 4, AC 5
- [x] Gate check passes: `npm run check; npm run test:unit`

**Tests**: unit
**Gate**: quick

---

### T3: Fix `CodeViewer.svelte` keystroke loop, `lineCount`, cleanup, and lazy CodeMirror

**What**: Sync `rawOriginalContent = val` in `updateListener`, read `view.state.doc.lines` for `lineCount`, clear `copyTimeout` in `onDestroy`, and lazy-load `@codemirror/*` packages via dynamic `import()` with unmount guard.
**Where**: `src/lib/components/CodeViewer.svelte`
**Depends on**: None
**Reuses**: Existing `formatDocument` and CodeMirror setup in `src/lib/components/CodeViewer.svelte`
**Requirement**: PERF-03, PERF-04, PERF-06

**Done when**:

- [x] `rawOriginalContent = val` is updated inside `updateListener`
- [x] `lineCount` uses `view.state.doc.lines`
- [x] `copyTimeout` is cleared in `onDestroy`
- [x] `@codemirror/*` modules are loaded via dynamic `import()` with an unmount guard
- [x] Unit tests in `scripts/test_performance_refactoring.mjs` cover `PERF-03`, `PERF-04` (AC 3), and `PERF-06`
- [x] Gate check passes: `npm run check; npm run test:unit`

**Tests**: unit
**Gate**: quick

---

### T4: Gate `Editor.svelte` stats/headings on `docChanged` with 200ms debounce

**What**: Split `handleSelection` so cursor-only changes update `FloatingMenu` and `typewriterMode` immediately, while headings/word/token recalculation runs only on `docChanged` with a 200ms debounced timer cleared in `onDestroy`.
**Where**: `src/lib/components/Editor.svelte`
**Depends on**: None
**Reuses**: Existing `alignTypewriter` and `estimateTokens` in `src/lib/components/Editor.svelte`
**Requirement**: PERF-05

**Done when**:

- [x] Selection changes without `docChanged` do not call `onHeadingsChange` or `onStatsChange`
- [x] `docChanged === true` triggers a 200ms debounced recalculation of headings and stats
- [x] Pending debounce timer is cleared in `onDestroy`
- [x] Unit tests in `scripts/test_performance_refactoring.mjs` cover `PERF-05` AC 1 and AC 2
- [x] Gate check passes: `npm run check; npm run test:unit`

**Tests**: unit
**Gate**: quick

---

### T5: Refactor ProseMirror converters to $O(N)$ single-pass reverse order

**What**: Refactor `convertWikiLinksInDoc`, `convertMathInDoc`, and `convertMermaidInDoc` in `src/lib/editor/proseMirrorSetup.ts` to collect all matching ranges in one pass and apply replacements in reverse document order.
**Where**: `src/lib/editor/proseMirrorSetup.ts`
**Depends on**: None
**Reuses**: Existing regexes and node/mark builders in `src/lib/editor/proseMirrorSetup.ts`
**Requirement**: PERF-05

**Done when**:

- [x] All three converters collect matches in a single `doc.descendants` traversal
- [x] Replacements are applied in reverse position order on a single `Transaction`
- [x] Unit tests in `scripts/test_performance_refactoring.mjs` and `scripts/test_wiki_links.mjs` / `scripts/test_math_katex.mjs` / `scripts/test_mermaid_diagrams.mjs` pass
- [x] Gate check passes: `npm run check; npm run test:unit`

**Tests**: unit
**Gate**: quick

---

### T6: Clean up `taskLockStore`, timers, and `window` resize listeners in `TerminalPanel.svelte`

**What**: Store and invoke the `taskLockStore.subscribe` unsubscribe function, track and clear component `setTimeout` handles, and remove active `window` `mousemove`/`mouseup` resize listeners in `onDestroy`.
**Where**: `src/lib/components/TerminalPanel.svelte`
**Depends on**: None
**Reuses**: Existing `onDestroy` block in `src/lib/components/TerminalPanel.svelte`
**Requirement**: PERF-04

**Done when**:

- [x] `taskLockStore` subscription is unsubscribed in `onDestroy`
- [x] `copyTimeout`, `insertTimeout`, and tracked resize/focus timers are cleared in `onDestroy`
- [x] Active `window` resize listeners (`mousemove`/`mouseup`) are removed in `onDestroy`
- [x] Unit tests in `scripts/test_performance_refactoring.mjs` cover `PERF-04` AC 1 and AC 2
- [x] Gate check passes: `npm run check; npm run test:unit`

**Tests**: unit
**Gate**: quick

---

### T7: Clean up `Sidebar.svelte` subscription, guard task scan, and finalize build verification

**What**: Unsubscribe `taskLockStore` in `onDestroy`, guard `extractTasksFromMarkdown` with `activeTab === 'outline'`, and run full build + unit verification.
**Where**: `src/lib/components/Sidebar.svelte`
**Depends on**: T2, T3, T4, T5, T6
**Reuses**: Existing `activeTab` and `taskLockStore` in `src/lib/components/Sidebar.svelte`
**Requirement**: PERF-04, PERF-08

**Done when**:

- [x] `taskLockStore` subscription in `Sidebar.svelte` is unsubscribed in `onDestroy` (or via `$taskLockStore`)
- [x] `extractTasksFromMarkdown` only executes when `activeTab === 'outline'`
- [x] `scripts/test_performance_refactoring.mjs` passes all 15 check assertions
- [x] Full build gate passes: `npm run check; npm run test:unit; npm run build`

**Tests**: unit
**Gate**: build

---

## Checks

**C1** - `tabs` is not reassigned on subsequent keystrokes when `isDirty` is already `true` (PERF-01, AC 1)
Proof: run unit | ✓ PERF-01 AC1: tabs array not cloned when already dirty

**C2** - Sentinel guards skip `updateWindowTitle`, `refreshBacklinksForCurrentTab`, and `setActiveDocumentDir` on content-only edits (PERF-01, AC 2)
Proof: run unit | ✓ PERF-01 AC2: reactive title, backlink, and dir updates guarded by sentinels

**C3** - `saveTab` captures `savedContent` before `await` and preserves `isDirty = true` if content changed mid-save (PERF-02, AC 3)
Proof: run unit | ✓ PERF-02 AC3: saveTab preserves isDirty when content changes during async write

**C4** - `handleSelectTab` parses disk content through `extractFrontmatter` for Markdown tabs (PERF-02, AC 4)
Proof: run unit | ✓ PERF-02 AC4: handleSelectTab strips YAML frontmatter via extractFrontmatter

**C5** - Primary and secondary editor changes share one parameterized handler in `App.svelte` (PERF-02, AC 5)
Proof: run unit | ✓ PERF-02 AC5: unified content change handler used for both panes

**C6** - `CodeViewer.svelte` syncs `rawOriginalContent = val` inside `updateListener` (PERF-03, AC 6)
Proof: run unit | ✓ PERF-03 AC6: CodeViewer syncs rawOriginalContent on edit

**C7** - `CodeViewer.svelte` reads `view.state.doc.lines` for `lineCount` (PERF-03, AC 7)
Proof: run unit | ✓ PERF-03 AC7: CodeViewer uses view.state.doc.lines for lineCount

**C8** - `Editor.svelte` selection changes without `docChanged` skip headings and stats recalculation (PERF-05, AC 1)
Proof: run unit | ✓ PERF-05 AC1: selection-only updates skip headings and stats recalculation

**C9** - `Editor.svelte` `docChanged` transactions recalculate headings and stats with a 200ms debounce (PERF-05, AC 2)
Proof: run unit | ✓ PERF-05 AC2: docChanged triggers 200ms debounced headings and stats update

**C10** - `convertWikiLinksInDoc`, `convertMathInDoc`, and `convertMermaidInDoc` collect in 1 pass and apply in reverse order (PERF-05, AC 3)
Proof: run unit | ✓ PERF-05 AC3: ProseMirror converters use single-pass reverse-order replacement

**C11** - `CodeViewer.svelte` loads `@codemirror/*` packages via dynamic `import()` (PERF-06, AC 4)
Proof: run unit | ✓ PERF-06 AC4: CodeViewer lazy-loads CodeMirror modules via dynamic import

**C12** - `TerminalPanel.svelte` and `Sidebar.svelte` unsubscribe `taskLockStore` on destroy (PERF-04, AC 1)
Proof: run unit | ✓ PERF-04 AC1: taskLockStore subscriptions cleaned up on destroy

**C13** - `TerminalPanel.svelte` clears timers and `window` resize listeners in `onDestroy` (PERF-04, AC 2)
Proof: run unit | ✓ PERF-04 AC2: TerminalPanel timers and window resize listeners cleaned up in onDestroy

**C14** - `CodeViewer.svelte` clears `copyTimeout` in `onDestroy` (PERF-04, AC 3)
Proof: run unit | ✓ PERF-04 AC3: CodeViewer clears copyTimeout in onDestroy

**C15** - `Sidebar.svelte` runs `extractTasksFromMarkdown` only when `activeTab === 'outline'` (PERF-08, AC 4)
Proof: run unit | ✓ PERF-08 AC4: Sidebar guards extractTasksFromMarkdown with activeTab === outline

---

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier at `d013c5a` returned (findings closed at `6cea056`)
**Walked:** none
