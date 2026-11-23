# Guardrails Determinísticos, SPEC-REF & Runner de Testes Tasks

## Execution Protocol (MANDATORY -- do not skip)

Implement these tasks with the `tlc-spec-driven` skill: **activate it by name and follow its Execute flow and Critical Rules.** Do not search for skill files by filesystem path. The skill is the source of truth for the full flow (per-task cycle, sub-agent delegation, the walk, check_proofs, the Verifier and the screens sub-agent).

**If the skill cannot be activated, STOP and tell the user - do not proceed without it.**

---

**Design**: `.specs/features/guardrails-test-runner-spec-ref/design.md`
**Status**: Done
**Approved**: 2026-11-23 - user: "aprovado"
**Build**: `npm run check; npm run check:rust; npm test; npm run test:rust`
**Run rust**: `npm run test:rust`
**Run unit**: `node scripts/test_guardrails_test_runner_spec_ref.mjs`

---

## Test Coverage Matrix

> Generated from codebase, project guidelines, and spec - confirm before Execute. Guidelines found: `AGENTS.md`, `package.json`, `scripts/run_all_tests.mjs`.

| Code Layer | Required Test Type | Coverage Expectation | Location Pattern | Run Command |
| --- | --- | --- | --- | --- |
| Rust Domain (`guardrails_cmd.rs`) | unit | Parsing de `SPEC-REF`, detecção de test runner (`Cargo.toml`, `package.json`, `pubspec.yaml`, `pytest`) e edge cases | `src-tauri/src/commands/guardrails_cmd.rs` (`#[cfg(test)]`) | `npm run test:rust` |
| Frontend Store/Service (`guardrailsStore.ts`, `guardrailsService.ts`) | unit | Contratos IPC, formatação de falhas para CLI e debounce por projeto | `scripts/test_guardrails_test_runner_spec_ref.mjs` | `npm test` |
| UI Components (`GuardrailsModal`, `ActiveTaskBanner`, `StatusBar`, `App.svelte`) | integration | Presença de elementos de status, acessibilidade de modal e wiring de injeção no PTY | `scripts/test_guardrails_test_runner_spec_ref.mjs` | `npm test` |
| Config / Types (`ipc.ts`, `state.rs`, `lib.rs`) | none | Build gate only (`svelte-check` + `cargo check`) | - | build gate only |

## Gate Check Commands

> Generated from codebase - confirm before Execute.

| Gate Level | When to Use | Command |
| --- | --- | --- |
| Quick | After tasks with unit tests only | `npm run test:rust` (Rust) ou `node scripts/test_guardrails_test_runner_spec_ref.mjs` (TS) |
| Full | After tasks with integration tests | `npm run check && npm test` |
| Build | After phase completion or config/type tasks | `npm run check && npm run check:rust && npm test && npm run test:rust` |

---

## Execution Plan

### Phase 1: Rust Backend (Scanner SPEC-REF & Isolated Test Runner)

```
T1 → T2
```

### Phase 2: Frontend Contracts & State Store

```
T2 → T3 → T4
```

### Phase 3: UI Telemetry & App Integration

```
T4 → T5 → T6 → T7
```

### Phase 4: End-to-End Feature Test Suite

```
T7 → T8
```

---

## Task Breakdown

### T1: Implement SPEC-REF scanner, test runner detector, and Rust unit tests

**What**: Add `guardrail_processes` to `AppState` and create `guardrails_cmd.rs` with pure `SPEC-REF` diff scanning, workspace test runner detection, and `#[cfg(test)]` unit tests.
**Where**: `src-tauri/src/commands/guardrails_cmd.rs`
**Depends on**: None
**Reuses**: `src-tauri/src/state.rs`
**Requirement**: GUARD-01, GUARD-02, GUARD-03, RUNNER-01

**Done when**:

- [x] `guardrail_processes: Arc<Mutex<HashMap<String, u32>>>` added to `src-tauri/src/state.rs`
- [x] `scan_spec_ref_in_diff` detects missing `SPEC-REF` on added public symbols across `.rs`, `.ts`, `.svelte`, `.js`, `.py`, `.dart`
- [x] `detect_test_runner` detects `cargo test`, `vitest run`/`npm test` (skipping npm init placeholder), `flutter test`, and `pytest`
- [x] Rust unit tests pass via `npm run test:rust` (5+ unit tests pass)

**Tests**: unit
**Gate**: quick

**Commit**: `feat(guardrails): add SPEC-REF diff scanner and test runner detector`

---

### T2: Implement isolated background verification runner and register Tauri commands

**What**: Implement `start_guardrails_verification` and `cancel_guardrails_verification` with 120s timeout, process-tree kill, and register them in `commands/mod.rs` and `lib.rs`.
**Where**: `src-tauri/src/commands/guardrails_cmd.rs` (modify)
**Depends on**: T1
**Reuses**: `src-tauri/src/commands/ai_cmd.rs`
**Requirement**: RUNNER-02, RUNNER-03, RUNNER-04, RUNNER-05

**Done when**:

- [x] Previous verification PID for the same `project_id` is killed before spawning a new run
- [x] Child process exceeding 120s is terminated via process-tree kill and emits `test_status: "timeout"`
- [x] `start_guardrails_verification` and `cancel_guardrails_verification` registered in `lib.rs`
- [x] Gate check passes: `npm run check:rust && npm run test:rust`

**Tests**: unit
**Gate**: build

**Commit**: `feat(guardrails): add isolated background test runner with 120s timeout`

---

### T3: Add guardrails IPC contracts and service wrapper

**What**: Define `SpecRefViolation`, `GuardrailVerificationResult`, and IPC command signatures in `src/types/ipc.ts` and create `src/lib/services/guardrailsService.ts`.
**Where**: `src/lib/services/guardrailsService.ts`
**Depends on**: T2
**Reuses**: `src/types/ipc.ts`
**Requirement**: RUNNER-02, TELEM-01

**Done when**:

- [x] `SpecRefViolation` and `GuardrailVerificationResult` exported from `src/types/ipc.ts`
- [x] `guardrailsService.ts` wraps `start_guardrails_verification` and `cancel_guardrails_verification` via `ipcInvoke`
- [x] Gate check passes: `npm run check`

**Tests**: none
**Gate**: build

**Commit**: `feat(guardrails): add IPC types and guardrailsService`

---

### T4: Create guardrailsStore with per-project debounce and CLI failure formatter

**What**: Create `src/lib/stores/guardrailsStore.ts` managing per-project verification state, 2000ms debounce, and `formatFailureForCli` (truncating test output to last 60 lines).
**Where**: `src/lib/stores/guardrailsStore.ts`
**Depends on**: T3
**Reuses**: `src/lib/stores/taskLockStore.ts`
**Requirement**: GUARD-02, GUARD-03, RUNNER-02, TELEM-03

**Done when**:

- [x] `guardrailsStore` tracks per-project `status`, `spec_ref_violations`, `test_status`, and `test_output`
- [x] `scheduleVerification` debounces 2000ms per project and passes `hasLockedTask` / `lockedTaskId`
- [x] `formatFailureForCli` formats `SPEC-REF` violations and last 60 lines of test output
- [x] Gate check passes: `npm run check`

**Tests**: none
**Gate**: build

**Commit**: `feat(guardrails): add guardrailsStore with debounce and CLI failure formatter`

---

### T5: Create GuardrailsModal component with 1-click CLI injection action

**What**: Create `src/lib/components/GuardrailsModal.svelte` displaying `SPEC-REF` violations, test runner output, "Verificar Agora", and "Injetar Falha na CLI".
**Where**: `src/lib/components/GuardrailsModal.svelte`
**Depends on**: T4
**Reuses**: `src/lib/components/AuditDiffModal.svelte`
**Requirement**: TELEM-02, TELEM-03

**Done when**:

- [x] Modal declares `role="dialog"`, `tabindex="-1"`, `Escape` key handler, and backdrop close check
- [x] Renders `SPEC-REF` violations, test command, exit code, and output
- [x] Exposes "Verificar Agora" and "Injetar Falha na CLI" buttons
- [x] Gate check passes: `npm run check`

**Tests**: none
**Gate**: build

**Commit**: `feat(guardrails): add GuardrailsModal component`

---

### T6: Add Green/Red verification badges to ActiveTaskBanner and StatusBar

**What**: Add clickable guardrail status badges (running, passed, failed) to `ActiveTaskBanner.svelte` and `StatusBar.svelte`.
**Where**: `src/lib/components/StatusBar.svelte` (modify)
**Depends on**: T5
**Reuses**: `src/lib/components/ActiveTaskBanner.svelte`
**Requirement**: TELEM-01, TELEM-02

**Done when**:

- [x] `ActiveTaskBanner.svelte` displays running/passed/failed badge when verification state is active
- [x] `StatusBar.svelte` displays persistent guardrail status indicator opening `GuardrailsModal`
- [x] Gate check passes: `npm run check`

**Tests**: none
**Gate**: build

**Commit**: `feat(guardrails): add verification status badges to ActiveTaskBanner and StatusBar`

---

### T7: Wire guardrails verification, watcher debounce, project close cleanup, and PTY injection in App.svelte

**What**: Connect `guardrails-result-{projectId}` listener, `file-changed-externally` debounce trigger, `closeProject` cancellation, `GuardrailsModal`, and `handleInjectFailureToCli` to active PTY `stdin` in `App.svelte`.
**Where**: `src/App.svelte` (modify)
**Depends on**: T6
**Reuses**: `src/lib/components/TerminalPanel.svelte`
**Requirement**: RUNNER-02, RUNNER-05, TELEM-02, TELEM-03

**Done when**:

- [x] `file-changed-externally` triggers `guardrailsStore.scheduleVerification`
- [x] `closeProject` calls `guardrailsStore.cancelProject` and IPC `cancel_guardrails_verification`
- [x] `handleInjectFailureToCli` writes formatted failure to active terminal `stdin` or shows clear status warning if no PTY is active
- [x] Gate check passes: `npm run check`

**Tests**: none
**Gate**: build

**Commit**: `feat(guardrails): wire background verification and PTY failure injection in App`

---

### T8: Add automated verification test suite for BL-004

**What**: Create `scripts/test_guardrails_test_runner_spec_ref.mjs` covering stores, formatter, UI wiring, and IPC contracts, and register it in `scripts/run_all_tests.mjs`.
**Where**: `scripts/test_guardrails_test_runner_spec_ref.mjs`
**Depends on**: T7
**Reuses**: `scripts/run_all_tests.mjs`
**Requirement**: GUARD-01, GUARD-02, GUARD-03, RUNNER-01, RUNNER-02, RUNNER-03, RUNNER-04, RUNNER-05, TELEM-01, TELEM-02, TELEM-03

**Done when**:

- [x] `scripts/test_guardrails_test_runner_spec_ref.mjs` verifies contracts, formatter truncation (60 lines), UI badges, modal accessibility, and PTY wiring
- [x] Registered in `scripts/run_all_tests.mjs`
- [x] Full gate passes: `npm run check && npm run check:rust && npm test && npm run test:rust`

**Tests**: integration
**Gate**: full

**Commit**: `test(guardrails): add automated test suite for BL-004`

---

## Checks

**C1** - `scan_spec_ref_in_diff` detects missing `SPEC-REF` on added public symbols (GUARD-01, AC 1)
Proof: run rust | test commands::guardrails_cmd::tests::test_spec_ref_detects_missing_and_present_tags ... ok

**C2** - Missing `SPEC-REF` with active locked task sets `overall_status` to `failed` and advisory mode without task lock does not fail (GUARD-02, AC 2; GUARD-03, AC 3)
Proof: run rust | test commands::guardrails_cmd::tests::test_spec_ref_enforced_vs_advisory_status ... ok

**C3** - `detect_test_runner` identifies `Cargo.toml`, `package.json` (skipping npm init placeholder), `pubspec.yaml`, and `pytest` (RUNNER-01, AC 1; Edge Cases)
Proof: run rust | test commands::guardrails_cmd::tests::test_detect_test_runner_manifests ... ok

**C4** - `execute_runner_with_timeout` runs in isolated child process, cancels previous run, and enforces timeout without zombies (RUNNER-02, AC 2; RUNNER-03, AC 3; RUNNER-04, AC 4; RUNNER-05, AC 5)
Proof: run rust | test commands::guardrails_cmd::tests::test_runner_isolation_timeout_and_cancellation ... ok

**C5** - `guardrailsStore`, `ActiveTaskBanner`, `StatusBar`, `GuardrailsModal`, and `App.svelte` wire badges, 2000ms debounce, 60-line failure formatting, and PTY `stdin` injection with fallback warning (TELEM-01, AC 1-2; TELEM-02, AC 3-4; TELEM-03, AC 5-6)
Proof: run unit | ✓ BL-004 frontend store, UI telemetry, and PTY injection verified

---

## Handoff

**Settled mid-build:** none
**Dispatched:** Verifier subagent at HEAD f06a95d
**Walked:** none
