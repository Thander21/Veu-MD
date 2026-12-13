# Codebase Cleanup 1.0.1 Specification

**Approved**: 2026-12-13 - user: "faça um analise rigorosa na arquitetura e no codigo limpanaod tudo aquilo que estiver sem uso, repetido pois o projeto esta quase concluito altere a versao para 1.0.1 e refatore o que identificar para melhorar o desempenho"

## Problem Statement

Pre-release audit (9 agents, 143 findings) shows dead code, duplication and perf debt across frontend, Rust and docs: unused dependencies, an idle-shell memory hog already fixed, per-keystroke full-document work, and stale docs. The 1.0.1 release needs a verified cleanup sweep with zero behavior change outside the listed refactors.

## Goals

- [ ] Remove 2 dead npm deps, 3 dead cargo deps and 1 dead 162KB asset
- [ ] Ship a single katex chunk and an entry chunk smaller than 1311179B
- [ ] Keep npm test 23/23, e2e 6/6, svelte-check 0/0, clippy clean, test:rust green
- [ ] Release version 1.0.1 triple-synced (package.json, tauri.conf.json, Cargo.toml)

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| ----------- | -------------- |
| LICENSE selection | Legal decision, needs explicit user call |
| BL-006 marketing engine | Unrelated GTM scope, stays in backlog |
| Entry-chunk module attribution | Needs visualizer build; bounded out |
| DevDependencies audit | Immaterial: wired build/test tools and type-only packages |
| allow-destroy re-verdict | Kept deliberately for OS close flow |

---

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | Any gate regresses after a slice | CLN-14 |
| N2 | A live feature is removed (dialog picker, git status, terminal) | CLN-14 |

## External behavior

None - no third parties; npm and crates registries are build infra pinned by lockfiles.

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

Only what no quoted reply settles: a default the code settles, one the user delegated or declined, and each question not yet asked (`n`). A question the user answered lives in `## Answers` and its criteria, never again here.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | --------------- | --------- | ---------- |

**Open questions:** none - Q1/Q2/Q3 answered in ## Answers on 2026-12-13.

## Answers

- Q1 scope tier: "Full 39 criteria" (selected via approval prompt) - criteria CLN-01 to CLN-39, full cleanup approved
- Q2 dead AI suites: "Delete dead suites" (selected via approval prompt) - criteria CLN-11
- Q3 user scratch: "Delete all three" (selected via approval prompt) - criteria CLN-38

## User Stories

### P1: Safe deletion sweep + 1.0.1 ⭐ MVP

**User Story**: As a maintainer, I want dead code, deps and assets removed so that 1.0.1 ships lean with identical behavior.

**Why P1**: Zero-risk weight loss and release hygiene; everything else builds on a clean tree.

**Acceptance Criteria** (each line is one EARS pattern, and starts with its requirement ID):

1. **CLN-01** WHEN the app builds THEN the dependency tree SHALL contain no plugin-fs or plugin-shell JS wrappers and no shell:default or fs:default grants, with dialog untouched
2. **CLN-02** WHEN the app is packaged THEN the installer SHALL NOT contain veu-logo.png while icon.png keeps working as the app icon
3. **CLN-03** WHEN the Rust workspace resolves THEN Cargo.toml SHALL contain no serde_json, dirs or uuid direct dependencies
4. **CLN-04** WHEN the backend compiles THEN the tool_path probing module SHALL NOT exist in the source tree
5. **CLN-05** WHEN the test suite runs THEN the tree SHALL contain no closeFolder, handleRunTerminalCommand, runCommandInTerminal, handleInjectActiveSpec, activeDocumentPath threading, onDuplicateEntry forwarding, Sidebar const exports or CodeViewer focus
6. **CLN-06** WHEN typecheck runs THEN the modules SHALL export no alignTypewriter, plugin keys, resolveDefaultVariables, detectConfirmationPrompt, applyThemeToDOM, default app, saveRecentProjects, TagStyle, XtermThemePalette, DiffAuditState, ModalQueueState, FrontmatterResult, FooterActions types or IpcCommandName beyond internal use
7. **CLN-07** WHEN typecheck runs THEN no module SHALL import symbols it never references
8. **CLN-08** WHEN the app builds THEN app.css SHALL contain no ai-mermaid-render, scope-tag or is-editor-empty rules and the print block SHALL hide the theme drawer
9. **CLN-09** WHEN the backend compiles THEN AppState SHALL contain no ai_processes map and WatcherState SHALL contain no write-only current_path
10. **CLN-10** WHEN the suite runs THEN GhostDiffViewer SHALL contain no fileName chain or unused idx and ipc.ts SHALL wire IpcError or delete it
11. **CLN-11** WHEN the suite runs THEN the tree SHALL contain no test asserting removed AI panels and STATE.md SHALL reference no missing spec files
12. **CLN-12** WHEN the tree is listed THEN empty src/lib/ai and src/stores directories SHALL NOT exist
13. **CLN-13** WHEN the version is read THEN package.json, tauri.conf.json, Cargo.toml and Cargo.lock SHALL all report 1.0.1
14. **CLN-14** IF any slice regresses npm test, e2e, svelte-check, clippy or test:rust THEN the system SHALL stop before commit

**Independent Test**: Fresh `npm test`, `npx playwright test`, `npm run check`, clippy and `test:rust` all green; `npm ls` shows no removed dep; dist lacks veu-logo.png.

---

### P2: Perf + correctness ⭐ MVP

**User Story**: As a user, I want faster boot, typing and search so that the editor stays instant on large files and repos.

**Why P1**: Core product promise (leve e rápido); measured hot paths, each with gate proof.

**Acceptance Criteria**:

1. **CLN-15** WHEN a document without math opens THEN the system SHALL load no KaTeX CSS or fonts
2. **CLN-16** WHEN the app boots offline THEN first paint SHALL NOT wait on Google Fonts
3. **CLN-17** WHEN the app cold-starts with the terminal closed THEN the entry chunk SHALL contain no xterm code
4. **CLN-18** WHEN a mermaid diagram renders THEN the loaded graph SHALL contain no elk layout chunk
5. **CLN-19** WHEN the app builds THEN the bundler SHALL emit a separate vendor chunk and the entry SHALL be smaller than 1311179B
6. **CLN-20** WHEN the app builds THEN dist SHALL contain exactly one katex chunk
7. **CLN-21** WHILE autosave timers are pending THEN closing or saving the tab SHALL cancel them via the store helpers
8. **CLN-22** WHEN the user types THEN the editor SHALL NOT serialize the whole document, recompute all task decorations, deep-compare the document or recompute metrics synchronously per keystroke
9. **CLN-23** WHEN search, tree or backlinks render THEN the system SHALL use precomputed indexes instead of repeated scans
10. **CLN-24** WHEN listing, searching or diffing THEN the backend SHALL hoist loop invariants, stream matches with early exit and avoid duplicate git spawns
11. **CLN-25** WHEN the PTY child exits or a kill is requested THEN kill_terminal SHALL NOT block on the child mutex, and shell resolution SHALL be cached per process
12. **CLN-26** WHEN file images render or math updates THEN the system SHALL version KaTeX renders, drop stale alt/title and skip redundant src resolution
13. **CLN-27** WHEN formatted copy runs THEN the system SHALL NOT depend on deprecated execCommand, and destroyed views SHALL clear the global editor ref
14. **CLN-28** WHEN projects save THEN saveProjectsToStorage SHALL document and run its real debounce path, and the smart-paste flag SHALL be a constant or a toggle

**Independent Test**: E2E 01/02/04 green; dist bytes decrease; no new console errors on boot, typing, search and diff flows.

---

### P3: Dedupe + splits + hygiene

**User Story**: As a maintainer, I want one canonical home per concept so that fixes land once and the codebase stays navigable.

**Why P2**: Important for maintainability but higher blast radius; runs last on a green tree.

**Acceptance Criteria**:

1. **CLN-29** WHEN editor commands run from any menu THEN they SHALL share one editorCommands module with a single insertTable and insertHorizontalRule
2. **CLN-30** WHEN file icons, colors or type lists resolve THEN they SHALL share one fileIcon module, one extension constant and one binary set
3. **CLN-31** WHEN any modal opens THEN its shell SHALL reuse VeuModal backdrop, card, close and Escape behavior
4. **CLN-32** WHEN documents convert THEN table serializers, collect-reverse-apply traversal and wiki/math regexes SHALL each exist exactly once with the reverse-apply shape preserved
5. **CLN-33** WHEN math, mermaid or paste flows run THEN they SHALL share one node-view base, one edit-mode helper and one image paste scan
6. **CLN-34** WHEN stores format THEN diff mapping, modal opening and template substitution SHALL each exist exactly once and token guards SHALL NOT duplicate estimateTokens
7. **CLN-35** WHEN trees walk, paths normalize, timers debounce, tabs mirror, IPC invokes, diffs type, lists navigate or files are created THEN each SHALL use its single canonical helper
8. **CLN-36** WHEN the app runs THEN App.svelte and TerminalPanel.svelte SHALL each be split into focused modules with identical behavior
9. **CLN-37** WHEN docs are read THEN README, Docs/c.md and the notebook flow SHALL contain no placeholders, scratch or removed-architecture references
10. **CLN-38** WHEN the tree is listed THEN the tracked .harness-eval run and .veu playbook SHALL be gone with runs gitignored, and user scratch SHALL follow the Q3 decision
11. **CLN-39** WHEN the check gate runs THEN it SHALL typecheck scripts and e2e in addition to src with zero errors

**Independent Test**: Full gates green; modal, editor and explorer E2E green; docs build/links verified by reading.

## Sources

- Audit workflow 2026-12-13 - 143 findings across 6 scopes - settles what and where
