# Captura de Decisões (ADR) & Sincronização de Checklists Design

**Spec**: `.specs/features/adr-decision-capture-task-sync/spec.md`
**Status**: Approved

---

## Architecture Overview

```mermaid
sequenceDiagram
    participant PTY as xterm PTY stdout
    participant TP as TerminalPanel.svelte
    participant DC as TerminalDecisionCard.svelte
    participant App as App.svelte
    participant Util as adrAndChecklist.ts
    participant Disk as fsService (spec.md / tasks.md)

    PTY->>TP: term-output (opções numeradas / confirmação)
    TP->>Util: parseTerminalDecisionPrompt(chunk)
    Util-->>TP: ParsedDecisionPrompt
    TP->>DC: Exibe Card acoplado ao terminal
    DC->>App: onSubmitDecision(choice, rationale, question)
    App->>PTY: writeTerminalIpc(activeTabId, choice + "\r")
    App->>Util: appendAdrToSpecMarkdown(specContent, entry)
    App->>Disk: writeTextFile(specPath, updated) [se !isDirty]
```

---

## Code Reuse Analysis

### Existing Components to Leverage

| Component | Location | How to Use |
| --- | --- | --- |
| `taskLockStore` & `extractTasksFromMarkdown` | `src/lib/stores/taskLockStore.ts` | Obter `sourceFilePath` da tarefa ativa e extrair próxima tarefa `- [ ]` após conclusão. |
| `TerminalPanel` | `src/lib/components/TerminalPanel.svelte` | Estender listener `term-output-${id}` para alimentar `TerminalDecisionCard` e escrever resposta no `stdin`. |
| `ActiveTaskBanner` & `AuditDiffModal` | `src/lib/components/ActiveTaskBanner.svelte`, `AuditDiffModal.svelte` | Expor ação "Aprovar & Concluir Tarefa" conectada ao `handleCompleteLockedTask` em `App.svelte`. |
| `fsService` | `src/lib/services/fsService.ts` | Ler e gravar `spec.md` e `tasks.md` com fidelidade GFM no disco. |

---

## Components

### `adrAndChecklist.ts` (Pure Domain Utilities)

- **Purpose**: Parsing determinístico de perguntas no stdout do PTY, gravação GFM de ADRs em `spec.md` e marcação `[x]` em `tasks.md`.
- **Location**: `src/lib/utils/adrAndChecklist.ts`
- **Interfaces**:
  - `parseTerminalDecisionPrompt(rawChunk: string): ParsedDecisionPrompt | null`
  - `appendAdrToSpecMarkdown(specContent: string, entry: AdrEntry): string`
  - `markTaskCompletedInMarkdown(tasksContent: string, taskId: string, taskTitle?: string): { updated: string; changed: boolean }`
  - `resolveSiblingSpecPath(sourceFilePath?: string | null, openTabPaths?: string[]): string | null`

### `TerminalDecisionCard.svelte` (UI)

- **Purpose**: Cartão compacto acoplado ao `TerminalPanel` exibindo pergunta detectada, opções clicáveis, campo de justificativa e botões de enviar/dispensar.
- **Location**: `src/lib/components/TerminalDecisionCard.svelte`

---

## Error Handling Strategy

| Error Scenario | Handling | User Impact |
| --- | --- | --- |
| Aba `spec.md` ou `tasks.md` aberta com `isDirty === true` | Aborta gravação automática no disco e exibe notificação | Edições locais não salvas são preservadas. |
| Nenhuma `spec.md` encontrada | Envia resposta normalmente ao PTY e exibe aviso informativo | Fluxo do terminal não é bloqueado. |
