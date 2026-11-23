# Guardrails Determinísticos, SPEC-REF & Runner de Testes Design

**Spec**: `.specs/features/guardrails-test-runner-spec-ref/spec.md`
**Status**: Approved

---

## Architecture Overview

O fluxo de guardrails opera inteiramente em processo local (Rust + Svelte 5) sem chamadas a LLMs e sem interferir no PTY interativo do xterm:

```mermaid
sequenceDiagram
    participant W as watcher_cmd (Rust)
    participant App as App.svelte
    participant GS as guardrailsStore.ts
    participant CMD as guardrails_cmd.rs (Rust)
    participant Child as Isolated Test Process
    participant PTY as xterm PTY stdin

    W->>App: file-changed-externally
    App->>GS: scheduleVerification(projectId, folderPath) (2000ms debounce)
    GS->>CMD: start_guardrails_verification(projectId, folderPath, hasLockedTask)
    CMD->>CMD: cancel previous PID if active
    CMD->>CMD: scan_workspace_spec_ref(folderPath)
    CMD->>Child: spawn detached test command (120s timeout)
    Child-->>CMD: stdout/stderr + exit code
    CMD-->>App: emit guardrails-result-{projectId}
    App->>GS: applyResult(projectId, result)
    Note over App: StatusBar & ActiveTaskBanner update badge
    App->>PTY: writeTerminalIpc(activeTabId, formattedFailure) [on 1-click]
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `AppState` | `src-tauri/src/state.rs` | Adicionar `guardrail_processes: Arc<Mutex<HashMap<String, u32>>>` seguindo o padrão de `ai_processes`. |
| Process-tree kill | `src-tauri/src/commands/ai_cmd.rs` | Reutilizar padrão `taskkill /F /T /PID` (Windows, `CREATE_NO_WINDOW`) e `kill -9` (Unix) para encerramento sem zumbis. |
| `ActiveTaskBanner` | `src/lib/components/ActiveTaskBanner.svelte` | Exibir badge Verde/Vermelho/Executando ao lado dos controles da tarefa travada. |
| `StatusBar` | `src/lib/components/StatusBar.svelte` | Exibir indicador persistente de status dos guardrails no grupo direito. |
| `taskLockStore` | `src/lib/stores/taskLockStore.ts` | Consultar tarefa travada (`id`, `title`) para decidir modo `enforced` vs `advisory` do `SPEC-REF`. |
| `terminalStore` / `writeTerminalIpc` | `src/lib/stores/terminalStore.ts` / `TerminalPanel.svelte` | Obter sessão PTY ativa do projeto e escrever diagnóstico formatado no `stdin`. |

### Integration Points

| System | Integration Method |
| --- | --- |
| Tauri IPC | Registrar `start_guardrails_verification` e `cancel_guardrails_verification` em `src-tauri/src/lib.rs` e tipar em `src/types/ipc.ts`. |
| File Watcher | Disparar `guardrailsStore.scheduleVerification` no handler `file-changed-externally` em `App.svelte`. |
| Project Lifecycle | Chamar `guardrailsStore.cancelProject(projectId)` e IPC `cancel_guardrails_verification` em `closeProject`. |

---

## Components

### `guardrails_cmd.rs` (Backend Rust)

- **Purpose**: Executar varredura determinística `SPEC-REF` sobre diffs Git e rodar o test runner detectado em processo filho isolado com timeout de 120s.
- **Location**: `src-tauri/src/commands/guardrails_cmd.rs`
- **Interfaces**:
  - `scan_spec_ref_in_diff(file_path: &str, diff_text: &str) -> Vec<SpecRefViolation>`
  - `detect_test_runner(folder_path: &Path) -> Option<DetectedTestRunner>`
  - `start_guardrails_verification(app, state, project_id, folder_path, has_locked_task, locked_task_id) -> Result<(), String>`
  - `cancel_guardrails_verification(state, project_id) -> Result<(), String>`
- **Dependencies**: `std::process::Command`, `std::time::{Duration, Instant}`, `tauri::{AppHandle, Emitter, State}`.
- **Reuses**: Padrão de `CREATE_NO_WINDOW` e `taskkill` de `ai_cmd.rs`.

### `guardrailsService.ts` & `guardrailsStore.ts` (Frontend)

- **Purpose**: Orquestrar debounce de 2000ms por projeto, armazenar resultados de verificação e formatar relatório para injeção no terminal.
- **Location**: `src/lib/services/guardrailsService.ts`, `src/lib/stores/guardrailsStore.ts`
- **Interfaces**:
  - `scheduleVerification(projectId: string, folderPath: string)`
  - `runNow(projectId: string, folderPath: string)`
  - `applyResult(projectId: string, result: GuardrailVerificationResult)`
  - `cancelProject(projectId: string)`
  - `formatFailureForCli(state: ProjectGuardrailState, taskId?: string): string`

### `GuardrailsModal.svelte` (UI)

- **Purpose**: Exibir violações `SPEC-REF`, saída do test runner e ações "Verificar Agora" e "Injetar Falha na CLI".
- **Location**: `src/lib/components/GuardrailsModal.svelte`
- **Accessibility**: Segue invariante do `AGENTS.md` (`role="dialog"`, `tabindex="-1"`, fechamento com `Escape` e clique no backdrop).

---

## Data Models

```typescript
export interface SpecRefViolation {
  file_path: string;
  line_number: number;
  symbol: string;
}

export type TestRunnerStatus =
  | 'idle'
  | 'running'
  | 'passed'
  | 'failed'
  | 'timeout'
  | 'not_detected'
  | 'cancelled';

export interface GuardrailVerificationResult {
  project_id: string;
  overall_status: 'running' | 'passed' | 'failed';
  spec_ref_mode: 'enforced' | 'advisory';
  spec_ref_violations: SpecRefViolation[];
  spec_ref_note?: string | null;
  test_status: TestRunnerStatus;
  test_command?: string | null;
  test_exit_code?: number | null;
  test_output: string;
  duration_ms: number;
}
```

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Workspace não é repositório Git | `scan_workspace_spec_ref` retorna lista vazia + `spec_ref_note` | Verificação não quebra; exibe nota informativa. |
| Arquivo binário, deletado ou > 512 KB | Ignorado com segurança antes da varredura | Sem travamentos ou erros de UTF-8. |
| Timeout > 120s no test runner | `taskkill /F /T /PID` encerra árvore de processos e emite `test_status: 'timeout'` | Badge vermelho com diagnóstico de timeout. |
| Nenhum terminal ativo ao injetar falha | `handleInjectFailureToCli` exibe notificação clara na `StatusBar` | Nenhum erro não tratado; usuário é orientado a abrir o terminal. |

---

## Risks & Concerns

| Concern | Location | Impact | Mitigation |
| --- | --- | --- | --- |
| Falsos positivos de `SPEC-REF` em comentários ou strings | `guardrails_cmd.rs` | Poderia marcar símbolos inexistentes | Ignorar linhas comentadas (`//`, `#`, `*`) e focar em assinaturas no início da linha (`pub fn`, `export function`, etc.). |
| Acúmulo de processos em trocas rápidas de arquivo | `guardrails_cmd.rs` | Múltiplos `cargo test` concorrentes | Debounce de 2000ms no frontend + cancelamento explícito do PID anterior no backend antes de spawnar novo processo. |

---

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Parser `SPEC-REF` sem crate `regex` | Varredura de linhas/prefixos em Rust puro | Mantém o binário leve (~5 MB) sem adicionar dependências externas ao `Cargo.toml`. |
| Execução assíncrona via `std::thread::spawn` + evento IPC | Emite `guardrails-result-{project_id}` ao finalizar | Evita bloquear a thread de UI do WebView2 durante testes de longa duração. |
