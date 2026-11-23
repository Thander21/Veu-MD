# Captura de Decisões (ADR) & Sincronização de Checklists Context

**Gathered:** 2026-11-23
**Spec:** `.specs/features/adr-decision-capture-task-sync/spec.md`
**Status:** Ready for design

---

## Feature Boundary

Implementar no Véu MD o ciclo completo de documentação viva SDD:
1. Detecção de perguntas interativas e alternativas numeradas no stdout do PTY (`TerminalPanel`), exibindo um cartão compacto de decisão acoplado ao terminal.
2. Persistência automática da decisão aprovada em `## Decisões Tomadas` na `spec.md` (irmã do `taskLockStore.sourceFilePath` ou aba `spec.md` ativa) e envio simultâneo da resposta ao `stdin` do PTY.
3. Sincronização bidirecional de checklists (`- [ ]` → `- [x]`) em `tasks.md` via ação explícita em 1 clique ("Aprovar & Concluir Tarefa"), preservando buffers `isDirty` no ProseMirror e preparando o prompt da próxima tarefa pendente.

---

## Implementation Decisions

### Posicionamento do Cartão de Decisão (ADR)

- Card compacto acoplado ao `TerminalPanel` (mantendo o contexto do terminal visível enquanto o usuário escolhe ou digita a justificativa).

### Resolução do Arquivo `spec.md` Alvo

- Detectar automaticamente a `spec.md` irmã de `taskLockStore.sourceFilePath` ou, como fallback, a aba `spec.md` ativa no editor; permitir responder ao PTY mesmo quando nenhuma `spec.md` estiver disponível.

### Gatilho de Sincronização do Checklist `[x]` em `tasks.md`

- Ação explícita em 1 clique ("Aprovar & Concluir Tarefa") no `ActiveTaskBanner` e `AuditDiffModal`, atualizando `- [x]` no `tasks.md` e preparando o próximo item `- [ ]` no `Command Deck` / `taskLockStore`.

### Coordenação com Buffers Abertos no ProseMirror

- Atualizar no disco e sincronizar a aba aberta quando `isDirty === false`; se `isDirty === true`, avisar o usuário sem sobrescrever edições locais não salvas.

---

## Specific References

- `.specs/backlog/BL-005-adr-decision-capture-task-sync.md`
- `.specs/features/sdd-context-injection-task-lock/` (`taskLockStore.ts`, `ActiveTaskBanner.svelte`)
- `.specs/features/terminal-camaleao-command-deck/` (`TerminalPanel.svelte`)
- `.specs/features/filewatcher-ghost-diff-audit-panel/` (`AuditDiffModal.svelte`)
