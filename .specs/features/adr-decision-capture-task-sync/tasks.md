# Captura de Decisões (ADR) & Sincronização de Checklists Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/adr-decision-capture-task-sync/design.md`
**Status**: Done
**Approved**: 2026-11-23 - user: "sim"
**Build**: `npm run check; npm test`
**Run unit**: `node scripts/test_adr_decision_capture_task_sync.mjs`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md`, `package.json`, `scripts/run_all_tests.mjs`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Domain Utilities (`adrAndChecklist.ts`) | unit | 1:1 com ACs de parser de terminal, ADR GFM append/dedup e checklist `[x]` sync + edge cases | `scripts/test_adr_decision_capture_task_sync.mjs` | `npm test` |
| UI Components (`TerminalDecisionCard`, `TerminalPanel`, `ActiveTaskBanner`, `AuditDiffModal`) | integration | Presença de controles, wiring de submit/dismiss e proteção `isDirty` em `App.svelte` | `scripts/test_adr_decision_capture_task_sync.mjs` | `npm test` |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | After unit-only tasks | `node scripts/test_adr_decision_capture_task_sync.mjs` |
| Full | After integration tasks | `npm run check && npm test` |
| Build | After phase completion | `npm run check && npm test` |

---

## Execution Plan

### Phase 1: Pure Domain Utilities (Parser, ADR Writer, Checklist Sync)

```
T1
```

### Phase 2: Terminal Decision Card & PTY Integration

```
T1 → T2 → T3
```

### Phase 3: Bidirectional Checklist Sync, App Wiring & Tests

```
T3 → T4 → T5 → T6
```

---

## Task Breakdown

### T1: Create pure ADR, terminal prompt parser, and checklist sync utilities

**What**: Create `src/lib/utils/adrAndChecklist.ts` with `parseTerminalDecisionPrompt`, `appendAdrToSpecMarkdown`, `markTaskCompletedInMarkdown`, and `resolveSiblingSpecPath`.
**Where**: `src/lib/utils/adrAndChecklist.ts`
**Depends on**: None
**Reuses**: `src/lib/stores/taskLockStore.ts`
**Requirement**: ADR-01, ADR-04, SYNC-01

**Done when**:

- [x] `parseTerminalDecisionPrompt` parses numbered options (`1. ...`, `2. ...`) and `[y/N]`/`Confirmar?` prompts after stripping ANSI
- [x] `appendAdrToSpecMarkdown` appends under existing `## Decisões Tomadas` or creates it once without duplicating
- [x] `markTaskCompletedInMarkdown` replaces `- [ ]` with `- [x]` preserving GFM and bold task IDs
- [x] Gate check passes: `npm run check`

**Tests**: none
**Gate**: build

**Commit**: `feat(adr): add pure terminal decision parser, ADR writer, and checklist sync utils`

---

### T2: Create TerminalDecisionCard component

**What**: Create `src/lib/components/TerminalDecisionCard.svelte` displaying the detected question, clickable option buttons, rationale input, submit button, and dismiss button.
**Where**: `src/lib/components/TerminalDecisionCard.svelte`
**Depends on**: T1
**Reuses**: `src/lib/utils/adrAndChecklist.ts`
**Requirement**: ADR-02

**Done when**:

- [x] Renders question, option buttons, rationale/custom input, and dismiss button
- [x] Calls `onSubmit` with chosen value + rationale and `onDismiss` without touching PTY
- [x] Gate check passes: `npm run check`

**Tests**: none
**Gate**: build

**Commit**: `feat(adr): add TerminalDecisionCard component`

---

### T3: Integrate decision parser and TerminalDecisionCard into TerminalPanel

**What**: Feed `term-output-${id}` chunks through `parseTerminalDecisionPrompt` in `TerminalPanel.svelte`, render `TerminalDecisionCard` per active tab, and forward submissions to PTY `stdin` + `onSubmitDecision` callback.
**Where**: `src/lib/components/TerminalPanel.svelte` (modify)
**Depends on**: T2
**Reuses**: `src/lib/components/TerminalDecisionCard.svelte`
**Requirement**: ADR-01, ADR-02, ADR-03

**Done when**:

- [x] `TerminalPanel.svelte` detects prompts per session and displays `TerminalDecisionCard`
- [x] Submitting sends `choice + '\r'` to `writeTerminalIpc` and invokes `onSubmitDecision`
- [x] Dismissing hides the card without writing to PTY
- [x] Gate check passes: `npm run check`

**Tests**: none
**Gate**: build

**Commit**: `feat(adr): integrate TerminalDecisionCard into TerminalPanel`

---

### T4: Add "Aprovar & Concluir Tarefa" action to ActiveTaskBanner and AuditDiffModal

**What**: Update `ActiveTaskBanner.svelte` and `AuditDiffModal.svelte` to expose "Aprovar & Concluir Tarefa" triggering task completion and checklist sync.
**Where**: `src/lib/components/AuditDiffModal.svelte` (modify)
**Depends on**: T3
**Reuses**: `src/lib/components/ActiveTaskBanner.svelte`
**Requirement**: SYNC-01

**Done when**:

- [x] `ActiveTaskBanner.svelte` and `AuditDiffModal.svelte` expose "Aprovar & Concluir Tarefa" callback
- [x] Gate check passes: `npm run check`

**Tests**: none
**Gate**: build

**Commit**: `feat(adr): add approve and complete task action in banner and audit modal`

---

### T5: Wire ADR persistence, checklist sync, isDirty guards, and next-task preparation in App.svelte

**What**: Connect `onSubmitDecision` (resolving sibling/open `spec.md`, checking `isDirty`, writing ADR) and `handleCompleteLockedTask` (updating `tasks.md` `- [x]`, refreshing non-dirty tabs, preparing next `- [ ]` task) in `App.svelte`.
**Where**: `src/App.svelte` (modify)
**Depends on**: T4
**Reuses**: `src/lib/utils/adrAndChecklist.ts`
**Requirement**: ADR-03, ADR-04, ADR-05, SYNC-01, SYNC-02, SYNC-03

**Done when**:

- [x] `spec.md` receives `## Decisões Tomadas` entry when `!isDirty`; warns without overwriting when `isDirty`
- [x] `tasks.md` updates `- [ ]` to `- [x]` when `!isDirty`; warns without overwriting when `isDirty`
- [x] Next pending `- [ ]` task is extracted and prepared after completion
- [x] Gate check passes: `npm run check`

**Tests**: none
**Gate**: build

**Commit**: `feat(adr): wire ADR persistence, checklist sync, and next task prep in App`

---

### T6: Add automated test suite for BL-005

**What**: Create `scripts/test_adr_decision_capture_task_sync.mjs` testing all pure utilities by transpiling/executing TypeScript and verifying component/App integration, and register in `scripts/run_all_tests.mjs`.
**Where**: `scripts/test_adr_decision_capture_task_sync.mjs`
**Depends on**: T5
**Reuses**: `scripts/run_all_tests.mjs`
**Requirement**: ADR-01, ADR-02, ADR-03, ADR-04, ADR-05, SYNC-01, SYNC-02, SYNC-03

**Done when**:

- [x] Transpiles and executes `parseTerminalDecisionPrompt`, `appendAdrToSpecMarkdown`, `markTaskCompletedInMarkdown`, and `resolveSiblingSpecPath`
- [x] Verifies UI/App wiring and `isDirty` protection
- [x] Registered in `scripts/run_all_tests.mjs` and `npm run check && npm test` passes

**Tests**: integration
**Gate**: full

**Commit**: `test(adr): add automated test suite for BL-005`

---

## Checks

**C1** - `parseTerminalDecisionPrompt` extracts numbered choices and confirmation prompts after ANSI stripping (ADR-01, AC 1)
Proof: run unit | ✓ BL-005 terminal decision prompt parser verified

**C2** - `TerminalDecisionCard` and `TerminalPanel` render detected decisions, support dismiss without PTY write, and submit answers to PTY `stdin` (ADR-02, AC 2-3; ADR-03, AC 1)
Proof: run unit | ✓ BL-005 decision card UI and PTY stdin submit verified

**C3** - `appendAdrToSpecMarkdown` and `resolveSiblingSpecPath` persist structured ADRs under `## Decisões Tomadas` without duplicating headings, and `App.svelte` guards `isDirty` tabs (ADR-04, AC 2-3; ADR-05, AC 4; Edge Cases)
Proof: run unit | ✓ BL-005 ADR markdown writer and isDirty guard verified

**C4** - `markTaskCompletedInMarkdown` atomically checks `- [x]` on matching tasks (including bold IDs), refreshes clean tabs, guards `isDirty` tabs, and prepares the next pending `- [ ]` task (SYNC-01, AC 1; SYNC-02, AC 2-3; SYNC-03, AC 4; Edge Cases)
Proof: run unit | ✓ BL-005 bidirectional checklist sync and next-task prep verified

---

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier subagent at HEAD fe52550
**Walked:** none
