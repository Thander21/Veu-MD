# performance-refactoring verification

**Verdict**: PASS
**Proofs**: `proofs.md` at 6cea056
**Verifier**: independent sub-agent (author != verifier)

## Checks

| Check | Test | Holds |
| --- | --- | --- |
| C1 | `scripts/test_performance_refactoring.mjs` `PERF-01 AC1: tabs array not cloned when already dirty` | yes |
| C2 | `scripts/test_performance_refactoring.mjs` `PERF-01 AC2: reactive title, backlink, and dir updates guarded by sentinels` | yes |
| C3 | `scripts/test_performance_refactoring.mjs` `PERF-02 AC3: saveTab preserves isDirty when content changes during async write` | yes |
| C4 | `scripts/test_performance_refactoring.mjs` `PERF-02 AC4: handleSelectTab strips YAML frontmatter via extractFrontmatter` | yes |
| C5 | `scripts/test_performance_refactoring.mjs` `PERF-02 AC5: unified content change handler used for both panes` | yes |
| C6 | `scripts/test_performance_refactoring.mjs` `PERF-03 AC6: CodeViewer syncs rawOriginalContent on edit` | yes |
| C7 | `scripts/test_performance_refactoring.mjs` `PERF-03 AC7: CodeViewer uses view.state.doc.lines for lineCount` | yes |
| C8 | `scripts/test_performance_refactoring.mjs` `PERF-05 AC1: selection-only updates skip headings and stats recalculation` | yes |
| C9 | `scripts/test_performance_refactoring.mjs` `PERF-05 AC2: docChanged triggers 200ms debounced headings and stats update` | yes |
| C10 | `scripts/test_performance_refactoring.mjs` `PERF-05 AC3: ProseMirror converters use single-pass reverse-order replacement` | yes |
| C11 | `scripts/test_performance_refactoring.mjs` `PERF-06 AC4: CodeViewer lazy-loads CodeMirror modules via dynamic import` | yes |
| C12 | `scripts/test_performance_refactoring.mjs` `PERF-04 AC1: taskLockStore subscriptions cleaned up on destroy` | yes |
| C13 | `scripts/test_performance_refactoring.mjs` `PERF-04 AC2: TerminalPanel timers and window resize listeners cleaned up in onDestroy` | yes |
| C14 | `scripts/test_performance_refactoring.mjs` `PERF-04 AC3: CodeViewer clears copyTimeout in onDestroy` | yes |
| C15 | `scripts/test_performance_refactoring.mjs` `PERF-08 AC4: Sidebar guards extractTasksFromMarkdown with activeTab === outline` | yes |

## Findings

| Finding | Evidence | Fix | Closed |
| --- | --- | --- | --- |
| `TerminalPanel.svelte` leaks `fitAll` and focus `setTimeout` timers on destroy | `src/lib/components/TerminalPanel.svelte:768-774`, `:943-947`, `:1005-1026` create untracked `setTimeout` calls not cleared in `onDestroy`; C13 only checks `copyTimeout`, `insertTimeout`, and `activeResizeCleanup` | Track all `fitAll`/focus/mount `setTimeout` handles in `trackedTimers`, clear all tracked handles in `onDestroy`, and assert tracked-timer cleanup in C13 | `6cea056` |
| `CodeViewer.svelte` `docLines` (`lineCount`) goes stale on programmatic updates (`toggleVisualFormat` and external `content` prop changes) | `src/lib/components/CodeViewer.svelte:275-293` and `:321-334` set `ignoreProgrammaticUpdate = true` before `view.dispatch`, skipping `docLines = update.state.doc.lines` in `updateListener` (`:257-266`); C7 only checks `view.state.doc.lines` exists | Update `docLines = update.state.doc.lines` on `update.docChanged` before `if (!ignoreProgrammaticUpdate)` in `updateListener`, and assert in C7 | `6cea056` |
| Checks C1–C4, C6, C8–C9, C11–C12, C14 rely on shallow file-level substring matching instead of runtime/unit assertions or scoped structural checks | `scripts/test_performance_refactoring.mjs:9-109`, `:147-166` pass even if guards are bypassed, `onDestroy` is empty, or runtime behavior breaks | Scope static checks to exact function/lifecycle blocks (`onDestroy`, `dispatchTransaction`, `updateListener`, `updateTabContent`, `saveTab`, `handleSelectTab`), verify all 11 `@codemirror/*` dynamic imports, and add CRLF `extractFrontmatter` runtime check | `6cea056` |
