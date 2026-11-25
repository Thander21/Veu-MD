# Performance Refactoring Specification

**Approved**: 2026-11-25 - user: "aprovado"

## Problem Statement

Keystroke and cursor-movement hot paths in `App.svelte`, `CodeViewer.svelte`, `Editor.svelte`, `proseMirrorSetup.ts`, and `Sidebar.svelte` trigger redundant array cloning, IPC calls, full-document formatting/scanning, and unguarded store subscriptions, while `CodeViewer.svelte` statically imports all `@codemirror/*` language bundles at startup. Additionally, `saveTab` can clear `isDirty` after an asynchronous write even when the user edited the document mid-save, and `handleSelectTab` reloads files without stripping YAML frontmatter.

## Goals

- [ ] Eliminate per-keystroke IPC storms, redundant reactive title/backlink recalculations, and `CodeViewer` re-formatting loops.
- [ ] Prevent silent data loss in `saveTab` race conditions and YAML frontmatter leakage in `handleSelectTab`.
- [ ] Eliminate subscription, timer, and window-listener leaks in `TerminalPanel.svelte` and `Sidebar.svelte`.
- [ ] Keep cold start `< 300ms` by lazy-loading `@codemirror/*` modules in `CodeViewer.svelte`, throttling `Editor.svelte` stats/headings to `docChanged`, and converting ProseMirror inline/block embeds in $O(N)$ single-pass reverse order.

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| --- | --- |
| `PERF-07` (`git diff` single-call optimization in `fs_cmd.rs` / `guardrails_cmd.rs`) | Moved to `.specs/backlog/04-analise-modulos-sdd-ide.md` (`SCP-01` / `SCP-02`) pending Ponto B decision to refactor or remove those modules. |
| Lazy-loading `mermaid` / `katex`, escaping `err?.message` in `mermaidNodeView.ts`, and resetting `veu-math-error` in `mathNodeView.ts` | Already implemented and verified in commit `564d718`. |
| Dead code removal (`IMAGE_EXTENSIONS`, `BINARY_EXTENSIONS`, `getFileIcon`, `isViewable`) in `Sidebar.svelte` | Already removed from the codebase prior to this spec. |

---

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Scope of `PERF-07` | Excluded from this spec and moved to `.specs/backlog/04-analise-modulos-sdd-ide.md` | User decided to evaluate refactor vs removal together with Ponto B modules. | y |
| Handling of already-delivered items (`PERF-04` `term-exit`, `PERF-06` `mermaid`/`katex`, `PERF-08` dead code) | Focus spec criteria on the remaining pending delta | Avoids duplicating completed work while keeping regression checks for the active targets. | y |
| Debounce interval for `Editor.svelte` headings/stats recalculation (`PERF-05`) | 200ms debounce gated by `docChanged` | Keeps `FloatingMenu` and `typewriterMode` instant on cursor moves while avoiding full-tree scans on rapid typing. | y |

**Open questions:** none - all resolved or logged above (required before the spec is confirmed).

---

## User Stories

### P1: Keystroke & Auto-Save Integrity (`PERF-01`, `PERF-02`, `PERF-03`) ⭐ MVP

**User Story**: As a writer editing Markdown or code files in Veu MD, I want typing to avoid redundant IPC/re-formatting work and auto-save/tab-switching to preserve concurrent edits and YAML frontmatter, so that editing feels instantaneous and never loses text or corrupts metadata.

**Why P1**: Directly eliminates keystroke lag, a silent data-loss race condition in `saveTab`, and YAML frontmatter corruption in `handleSelectTab`.

**Acceptance Criteria**:

1. WHEN the user types in an already-dirty tab THEN the system SHALL update `targetTab.content` without reassigning `tabs = [...tabs]`, only reassigning `tabs` when `isDirty` transitions from `false` to `true`.
2. WHEN `activeTab` content changes without changing `title`, `isDirty`, `projectName`, or `path` THEN the system SHALL skip calling `updateWindowTitle`, `refreshBacklinksForCurrentTab`, and `setActiveDocumentDir` via sentinel comparisons (`prevTitleKey`, `prevActivePath`, `prevActiveDirPath`).
3. WHEN `saveTab` writes to disk asynchronously THEN the system SHALL capture `savedContent` before `await fsService.writeTextFile` and SHALL clear `targetTab.isDirty = false` only if `targetTab.content === savedContent` after the `await` completes.
4. WHEN `handleSelectTab` reloads a clean Markdown tab from disk THEN the system SHALL parse the file with `extractFrontmatter(diskContent)` and store `body` in `targetTab.content` and `frontmatter` in `targetTab.frontmatter`.
5. The system SHALL route both primary and secondary editor content changes in `src/App.svelte` through a single parameterized helper function instead of duplicating `handleEditorContentChange` and `handleSecondaryEditorContentChange`.
6. WHEN the user edits text inside `CodeViewer.svelte` THEN the system SHALL synchronize `rawOriginalContent = val` inside `updateListener` so `$: resolveInitialDisplayContent` does not re-run on every keystroke.
7. WHILE `CodeViewer.svelte` displays a document THEN the system SHALL read `view.state.doc.lines` for `lineCount` instead of splitting `content` by `\n`.

**Independent Test**: Unit tests verify `saveTab` preserves `isDirty = true` when content mutates during async write, `handleSelectTab` strips YAML frontmatter via `extractFrontmatter`, `tabs` is not cloned on subsequent dirty keystrokes, and `CodeViewer` does not re-format on edit.

---

### P2: Editor Responsiveness, $O(N)$ Conversions & Lazy CodeMirror (`PERF-05`, `PERF-06`)

**User Story**: As a user opening large Markdown documents or code files, I want cursor movements, document parsing, and app startup to avoid unnecessary full-document scans and eager CodeMirror bundle loading, so that navigation stays smooth and startup stays under 300ms.

**Why P2**: Removes $O(N^2)$ ProseMirror node conversion overhead, stops full-document word/heading scans on arrow-key navigation, and preserves lightweight startup.

**Acceptance Criteria**:

1. WHEN the ProseMirror selection changes without `docChanged` THEN `Editor.svelte` SHALL update `FloatingMenu` coordinates and `typewriterMode` alignment without recalculating headings, word counts, or token estimates.
2. WHEN a ProseMirror transaction has `docChanged === true` THEN `Editor.svelte` SHALL recalculate headings and document stats (`words`, `chars`, `tokens`, `readTime`) using a debounced 200ms timer.
3. WHEN `convertWikiLinksInDoc`, `convertMathInDoc`, or `convertMermaidInDoc` processes a ProseMirror document in `src/lib/editor/proseMirrorSetup.ts` THEN each converter SHALL collect all matching ranges in a single document pass and apply replacements in reverse document order.
4. WHEN `CodeViewer.svelte` initializes THEN the system SHALL load `@codemirror/view`, `@codemirror/state`, `@codemirror/language`, `@codemirror/theme-one-dark`, and `@codemirror/lang-*` extensions asynchronously via dynamic `import()` rather than top-level static imports.

**Independent Test**: Unit tests verify `convertWikiLinksInDoc`, `convertMathInDoc`, and `convertMermaidInDoc` handle multiple matches per paragraph/document in a single pass, `Editor.svelte` selection changes without `docChanged` do not invoke stats callbacks, and `CodeViewer.svelte` uses dynamic `import()` for CodeMirror modules.

---

### P2: Subscription, Timer & Sidebar Task-Scan Hygiene (`PERF-04`, `PERF-08`)

**User Story**: As a user switching projects, resizing terminals, or browsing files in the Explorer, I want unmounted components to release store subscriptions, timers, and window listeners and the Sidebar to skip task parsing when Outline is hidden, so that memory usage and CPU stay flat over long sessions.

**Why P2**: Prevents memory leaks from uncleaned subscriptions/timers/listeners and eliminates unnecessary Markdown task regex scans while the Explorer tab is active.

**Acceptance Criteria**:

1. WHEN `TerminalPanel.svelte` or `Sidebar.svelte` mounts THEN the system SHALL manage `taskLockStore` via Svelte auto-subscription (`$taskLockStore`) or store the unsubscribe callback and invoke it in `onDestroy`.
2. WHEN `TerminalPanel.svelte` is destroyed THEN the system SHALL clear all active component timers (`copyTimeout`, `insertTimeout`, and tracked `fitAll`/focus timeouts) and remove any active `window` `mousemove`/`mouseup` resize listeners.
3. WHEN `CodeViewer.svelte` is destroyed THEN the system SHALL clear `copyTimeout` if pending.
4. WHILE `Sidebar.svelte` has `activeTab !== 'outline'` THEN the system SHALL skip executing `extractTasksFromMarkdown(activeDocumentContent, activeDocumentPath)`, evaluating it only when `activeTab === 'outline'`.

**Independent Test**: Static/unit checks verify `onDestroy` cleanup of `taskLockStore` subscriptions, timers, and window listeners in `TerminalPanel.svelte`, `Sidebar.svelte`, and `CodeViewer.svelte`, plus the `activeTab === 'outline'` guard in `Sidebar.svelte`.

---

## Edge Cases

- IF `CodeViewer.svelte` is destroyed while a dynamic `import()` of `@codemirror/*` is still in flight THEN the system SHALL abort mounting `EditorView` without throwing into an unmounted container.
- IF `Editor.svelte` is destroyed while a debounced stats/headings timer is pending THEN `onDestroy` SHALL clear the pending timer.
- IF `saveTab` throws an error during `fsService.writeTextFile` THEN `targetTab.isDirty` SHALL remain `true` and the error status notification SHALL be displayed.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| PERF-01 | P1: Keystroke & Auto-Save Integrity | Execute | Verified |
| PERF-02 | P1: Keystroke & Auto-Save Integrity | Execute | Verified |
| PERF-03 | P1: Keystroke & Auto-Save Integrity | Execute | Verified |
| PERF-04 | P2: Subscription, Timer & Sidebar Task-Scan Hygiene | Execute | In Progress |
| PERF-05 | P2: Editor Responsiveness, $O(N)$ Conversions & Lazy CodeMirror | Execute | Verified |
| PERF-06 | P2: Editor Responsiveness, $O(N)$ Conversions & Lazy CodeMirror | Execute | Verified |
| PERF-08 | P2: Subscription, Timer & Sidebar Task-Scan Hygiene | Specify | Pending |

**Coverage:** 7 total, 0 mapped to tasks, 7 unmapped ⚠️

---

## Sources

- `.specs/backlog/02-refatoracao-performance.md` - source backlog items `PERF-01`–`PERF-08` (with `PERF-07` moved to `.specs/backlog/04-analise-modulos-sdd-ide.md`).

---

## Success Criteria

- [ ] `npm run check` passes with 0 TypeScript/Svelte errors.
- [ ] `npm test` passes all existing and new unit test suites without skipped assertions.
- [ ] `npm run build` succeeds and separates CodeMirror chunks from the main entry bundle.
