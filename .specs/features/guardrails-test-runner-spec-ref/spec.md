# Guardrails Determinísticos, SPEC-REF & Runner de Testes Specification

**Approved**: 2026-11-23 - user: "sim"

## Problem Statement

Agentes de IA executados no terminal integrado frequentemente omitem tags de rastreabilidade (`SPEC-REF`) exigidas pela especificação ou encerram ciclos de edição sem validar a suíte de testes local, exigindo revisão manual repetitiva. O Véu MD precisa aplicar guardrails determinísticos locais em Rust sem consumir tokens de LLM, exibindo telemetria imediata (Verde/Vermelho) e permitindo injetar o relatório exato de falhas no `stdin` do terminal ativo com um clique.

## Goals

- [ ] Validar deterministicamente em Rust a presença de anotações `SPEC-REF` em novos símbolos públicos adicionados em arquivos modificados quando uma tarefa SDD estiver travada.
- [ ] Detectar automaticamente e executar em processo filho desacoplado a suíte de testes local do projeto com timeout rígido de 120 segundos e zero processos zumbis.
- [ ] Exibir status de verificação (executando, aprovado, reprovado) no `ActiveTaskBanner` e na `StatusBar`, com detalhes da falha e ação em 1 clique "Injetar Falha na CLI".

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| --- | --- |
| Validação semântica via AST completo (tree-sitter/syn) | Escopo exige varredura leve e determinística por regex em Rust sem inflar o binário (~5 MB). |
| Configuração persistente de comando de teste customizado por projeto | Detecção automática via manifestos atende ao MVP definido na especificação. |
| Execução automática de autocorreção sem clique do usuário | O envio de instruções ao PTY ativo deve exigir confirmação explícita via botão "Injetar Falha na CLI". |

---

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Gatilho automático pós-edição | Debounce de 2000ms após alterações em disco (`file-changed-externally` / `diffAuditStore`) + botão manual "Verificar Agora" | Funciona tanto com CLIs interativas em REPL quanto com comandos únicos no PTY. | y |
| Exigência de `SPEC-REF` | Obrigatório somente quando houver Tarefa Ativa travada (`taskLockStore`); apenas aviso informativo sem tarefa travada | Evita falsos positivos negativos fora de fluxo SDD estruturado. | y |
| Onde exibir badge e botão "Injetar Falha na CLI" | Badge no `ActiveTaskBanner` + indicador na `StatusBar` abrindo modal/popover de detalhes | Mantém visibilidade contínua mesmo quando nenhuma tarefa estiver travada. | y |
| Detecção e timeout do Test Runner | Detecção automática (`Cargo.toml`, `package.json`, `pubspec.yaml`, `pyproject.toml`/`pytest.ini`) com timeout de 120s | Protege contra loops infinitos mantendo compatibilidade com as principais stacks. | y |
| Concorrência entre execuções | Nova verificação cancela/aborta a execução anterior do mesmo projeto antes de iniciar | Garante que apenas o resultado mais recente reflita o estado atual do disco. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Porteiro de Rastreabilidade (`SPEC-REF`) ⭐ MVP

**User Story**: As a developer using SDD Task Lock, I want modified code files to be scanned automatically for `SPEC-REF` annotations so that AI agents never forget traceability tags.

**Why P1**: Garante governança determinística imediata sobre o código produzido durante uma tarefa travada sem custo de LLM.

**Acceptance Criteria**:

1. WHEN modified code files (`.rs`, `.ts`, `.svelte`, `.js`, `.py`, `.dart`) are scanned with an active locked task THEN the system SHALL inspect added public functions, structs, classes, or exported types for a `SPEC-REF` comment annotation within the preceding 3 lines or inline.
2. WHILE an active task is locked in `taskLockStore`, IF one or more newly added public symbols lack a `SPEC-REF` annotation THEN the system SHALL record each missing symbol with file path, line number, and symbol name and mark the guardrail status as failed.
3. WHILE no active task is locked, IF modified code files lack `SPEC-REF` annotations THEN the system SHALL report them as informational warnings without marking the overall verification status as failed.

**Independent Test**: Lock a task, add a public Rust/TypeScript function without `SPEC-REF` in a tracked workspace, run the guardrail scan, and verify the missing symbol report is returned.

---

### P1: Runner Silencioso de Testes Locais ⭐ MVP

**User Story**: As a developer, I want the workspace test suite to run silently in the background after edits stabilize so that I know immediately if tests pass or fail without leaving the editor.

**Why P1**: Fecha o ciclo de verificação TDD local sem interromper a sessão interativa do xterm.

**Acceptance Criteria**:

1. WHEN a project workspace contains a supported manifest (`Cargo.toml`, `package.json` with test/vitest script, `pubspec.yaml`, or `pyproject.toml`/`pytest.ini`) THEN the system SHALL auto-detect the corresponding test command (`cargo test`, `vitest run` or `npm test`, `flutter test`, or `pytest`).
2. WHEN disk file changes stabilize for 2000ms OR the user clicks "Verificar Agora" THEN the system SHALL execute the detected test command in an isolated child process detached from the interactive PTY session.
3. IF the background test process exceeds 120 seconds THEN the system SHALL terminate the entire child process tree, report a timeout failure, and leave zero zombie processes.
4. WHEN a new verification run starts while a previous run is active for the same project THEN the system SHALL terminate the previous verification child process before spawning the new one.
5. WHEN a project is closed in the workspace THEN the system SHALL terminate any active background verification process belonging to that project.
6. IF no supported test runner is detected in the workspace THEN the system SHALL report the test runner state as skipped (`not_detected`) without failing the verification.

**Independent Test**: Trigger verification in a workspace with `Cargo.toml` or `package.json`, confirm the test process runs detached from xterm, and verify pass/fail/timeout results are emitted.

---

### P1: Telemetria e Autocorreção em 1 Clique ("Injetar Falha na CLI") ⭐ MVP

**User Story**: As a developer, I want a clear Green/Red status badge and a 1-click "Injetar Falha na CLI" action so that I can send exact failure diagnostics straight to the active AI CLI.

**Why P1**: Transforma falhas detectadas em feedback acionável imediato dentro do fluxo do terminal xterm.

**Acceptance Criteria**:

1. WHILE a verification run is in progress THEN the system SHALL display a running indicator on the `ActiveTaskBanner` (when visible) and on the `StatusBar`.
2. WHEN all active checks pass (tests passed or skipped, and zero `SPEC-REF` errors) THEN the system SHALL display a Green passed badge on the `ActiveTaskBanner` and `StatusBar`.
3. IF the test runner fails, times out, OR `SPEC-REF` validation fails with an active locked task THEN the system SHALL display a Red failed badge on the `ActiveTaskBanner` and `StatusBar`.
4. WHEN the user clicks the verification badge THEN the system SHALL open a details modal showing the `SPEC-REF` violations, test command output/exit code, and a "Verificar Agora" button.
5. WHILE the verification status is failed, WHEN the user clicks "Injetar Falha na CLI" THEN the system SHALL format the `SPEC-REF` violations and truncated test failure output (last 60 lines) with a correction instruction and write it directly to the active terminal PTY `stdin`.
6. IF no active terminal PTY session is available when the user clicks "Injetar Falha na CLI" THEN the system SHALL display a clear status warning without throwing an unhandled error.

**Independent Test**: Simulate a test or `SPEC-REF` failure, verify the Red badge appears in `StatusBar` and `ActiveTaskBanner`, open details, and click "Injetar Falha na CLI" to confirm formatted text is written to `writeTerminalIpc`.

---

## Edge Cases

- IF the workspace is not a Git repository THEN the `SPEC-REF` scanner SHALL return an empty result with a diagnostic note instead of failing with a Git error.
- IF a modified file is binary, deleted, or exceeds 512 KB THEN the `SPEC-REF` scanner SHALL skip that file safely.
- IF `package.json` contains a `"test"` script equal to the npm init placeholder `"echo \"Error: no test specified\" && exit 1"` and no `vitest` dependency THEN the system SHALL treat the project as having no configured test runner (`not_detected`).

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| GUARD-01 | P1: Porteiro de Rastreabilidade (`SPEC-REF`) | Execute | Verified |
| GUARD-02 | P1: Porteiro de Rastreabilidade (`SPEC-REF`) | Execute | Verified |
| GUARD-03 | P1: Porteiro de Rastreabilidade (`SPEC-REF`) | Execute | Verified |
| RUNNER-01 | P1: Runner Silencioso de Testes Locais | Execute | Verified |
| RUNNER-02 | P1: Runner Silencioso de Testes Locais | Execute | Verified |
| RUNNER-03 | P1: Runner Silencioso de Testes Locais | Execute | Verified |
| RUNNER-04 | P1: Runner Silencioso de Testes Locais | Execute | Verified |
| RUNNER-05 | P1: Runner Silencioso de Testes Locais | Execute | Verified |
| TELEM-01 | P1: Telemetria e Autocorreção em 1 Clique | Execute | Verified |
| TELEM-02 | P1: Telemetria e Autocorreção em 1 Clique | Execute | Verified |
| TELEM-03 | P1: Telemetria e Autocorreção em 1 Clique | Execute | Verified |

**Coverage:** 11 total, 11 mapped to tasks, 0 unmapped

---

## Sources

- `.specs/backlog/BL-004-guardrails-test-runner-spec-ref.md` - Escopo inicial e critérios EARS preliminares.
- `.specs/features/guardrails-test-runner-spec-ref/context.md` - Decisões de produto e gatilhos confirmados pelo usuário.

---

## Success Criteria

- [ ] Alterações sem `SPEC-REF` durante uma tarefa travada disparam alerta determinístico com arquivo, linha e símbolo exatos.
- [ ] Testes locais rodam em background sem interferir no PTY do xterm e sem deixar processos zumbis após timeout ou fechamento de projeto.
- [ ] Usuário consegue enviar o diagnóstico de falha formatado para o terminal ativo com 1 clique em "Injetar Falha na CLI".
