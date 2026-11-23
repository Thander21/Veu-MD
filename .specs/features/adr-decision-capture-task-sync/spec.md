# Captura de Decisões (ADR) & Sincronização de Checklists Specification

**Approved**: 2026-11-23 - user: "sim"

## Problem Statement

Durante o trabalho com agentes CLI no terminal integrado, perguntas de esclarecimento e escolhas de design impressas no stdout ficam perdidas no histórico rolado do terminal, e a conclusão de tarefas exige editar `tasks.md` manualmente. O Véu MD precisa capturar decisões interativas via cartão acoplado ao terminal, gravar ADRs estruturados em `spec.md` e sincronizar checkboxes `[x]` em `tasks.md` com preparação automática da próxima tarefa.

## Goals

- [ ] Detectar perguntas interativas / opções numeradas no stdout do PTY e oferecer um cartão compacto de decisão acoplado ao `TerminalPanel`.
- [ ] Gravar decisões submetidas pelo usuário sob `## Decisões Tomadas` na `spec.md` alvo e enviar a resposta para o `stdin` do PTY ativo.
- [ ] Sincronizar atomically `- [ ]` → `- [x]` no `tasks.md` ao aprovar/concluir a tarefa ativa e preparar o prompt da próxima tarefa pendente.

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| --- | --- |
| Sobrescrita silenciosa de abas `isDirty === true` no ProseMirror | Deve preservar edições locais não salvas e avisar o usuário. |
| Detecção semântica por LLM de perguntas no terminal | O parser deve ser determinístico e leve (regex/padrões de texto puro, zero tokens). |

---

## Assumptions & Open Questions

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Posicionamento do cartão ADR | Card compacto acoplado ao `TerminalPanel` | Mantém o log do terminal visível durante a resposta. | y |
| Resolução da `spec.md` alvo | Irmã de `taskLockStore.sourceFilePath` ou aba `spec.md` ativa; responde ao PTY mesmo sem `spec.md` | Não bloqueia o fluxo do terminal fora de pastas `.specs/`. | y |
| Gatilho de marcação `[x]` | Ação explícita em 1 clique ("Aprovar & Concluir Tarefa") | Garante controle humano sobre aprovação de diff e testes. | y |
| Coordenação ProseMirror/Disco | Sincroniza aba se `isDirty === false`; alerta se `isDirty === true` | Evita perda de dados digitados pelo usuário. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Parser de Perguntas no Terminal & Cartão de Decisão ⭐ MVP

**User Story**: As a developer interacting with a CLI in xterm, I want interactive clarification questions or numbered options to surface in a compact decision card so that I can answer quickly with rationale.

**Why P1**: Transforma prompts bloqueantes do terminal em interface estruturada sem perder contexto.

**Acceptance Criteria**:

1. WHEN PTY output contains numbered choice options (e.g., `1. ...` / `2. ...`) OR a blocking confirmation/question prompt (`[y/N]`, `(y/n)`, `[Y/n]`, `Confirmar?`, `Aprovar?`, or trailing `?` line) THEN the system SHALL parse the question and options into a pending decision state for that terminal session.
2. WHILE a terminal session has a pending decision, the `TerminalPanel` SHALL display a compact Decision Card docked in the terminal area with the detected question, clickable option buttons, a rationale/custom answer input, and a dismiss action.
3. WHEN the user dismisses the Decision Card THEN the system SHALL hide the card without writing to the PTY or modifying `spec.md`.

**Independent Test**: Feed sample CLI numbered-option output into the decision parser and verify the Decision Card renders the question and options inside `TerminalPanel`.

---

### P1: Registro Automático de ADR em `spec.md` & Envio ao PTY ⭐ MVP

**User Story**: As a developer answering a CLI question via the Decision Card, I want my choice and rationale recorded in `spec.md` and sent to the terminal `stdin` simultaneously so that architectural decisions are never lost.

**Why P1**: Fecha o loop de documentação viva entre terminal e especificação Markdown GFM.

**Acceptance Criteria**:

1. WHEN the user submits a decision from the Decision Card THEN the system SHALL write the selected answer (followed by newline `\r`) to the active terminal PTY `stdin`.
2. WHEN a target `spec.md` is resolved (sibling of `taskLockStore.sourceFilePath` or active `spec.md` tab) AND the user submits a decision THEN the system SHALL append a structured ADR entry under `## Decisões Tomadas` in that `spec.md` preserving all existing GFM sections.
3. IF no `spec.md` is resolved when the user submits a decision THEN the system SHALL still write the answer to the PTY `stdin` and notify that no `spec.md` was linked.
4. IF the target `spec.md` is open in an editor tab with `isDirty === true` THEN the system SHALL NOT overwrite the unsaved tab buffer and SHALL show a clear warning notification.

**Independent Test**: Submit a decision with a mocked/temp `spec.md`, verify `## Decisões Tomadas` is appended cleanly in GFM and PTY receives the response.

---

### P1: Sincronização Bidirecional de Checklists (`tasks.md`) & Próxima Tarefa ⭐ MVP

**User Story**: As a developer finishing a locked task, I want to click "Aprovar & Concluir Tarefa" so that `tasks.md` marks `- [x]` atomically and prepares the next `- [ ]` task prompt.

**Why P1**: Mantém o progresso em `tasks.md` sincronizado com o trabalho concluído e acelera a transição para a próxima tarefa.

**Acceptance Criteria**:

1. WHEN the user clicks "Aprovar & Concluir Tarefa" in `ActiveTaskBanner` or `AuditDiffModal` with an active locked task THEN the system SHALL locate the matching `- [ ]` item in `tasks.md` and update it to `- [x]` on disk while preserving all surrounding Markdown formatting.
2. WHEN `tasks.md` is updated on disk and is open in an editor tab with `isDirty === false` THEN the system SHALL refresh that tab's content in memory without triggering false dirty state.
3. IF `tasks.md` is open in an editor tab with `isDirty === true` THEN the system SHALL warn the user and avoid overwriting unsaved editor changes.
4. WHEN a task is marked `- [x]` THEN the system SHALL parse the next pending `- [ ]` task from `tasks.md`, expose a ready-to-send prompt trigger (or lock/pre-load it in `ActiveTaskBanner` / Command Deck), and display its title in the status notification.

**Independent Test**: Lock a task from a `tasks.md` with two `- [ ]` items, trigger "Aprovar & Concluir Tarefa", verify the first becomes `- [x]` on disk and the second is prepared as the next task.

---

## Edge Cases

- IF `spec.md` already contains a `## Decisões Tomadas` section THEN the ADR writer SHALL append the new entry under that existing heading instead of creating a duplicate heading.
- IF a task ID in `tasks.md` uses bold formatting (e.g., `- [ ] **T1**: ...` or `- [ ] T1 - ...`) THEN the checklist sync helper SHALL match and replace only `- [ ]` with `- [x]` on that task's line.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| ADR-01 | P1: Parser de Perguntas no Terminal & Cartão de Decisão | Execute | Verified |
| ADR-02 | P1: Parser de Perguntas no Terminal & Cartão de Decisão | Execute | Verified |
| ADR-03 | P1: Registro Automático de ADR em `spec.md` & Envio ao PTY | Execute | Verified |
| ADR-04 | P1: Registro Automático de ADR em `spec.md` & Envio ao PTY | Execute | Verified |
| ADR-05 | P1: Registro Automático de ADR em `spec.md` & Envio ao PTY | Execute | Verified |
| SYNC-01 | P1: Sincronização Bidirecional de Checklists (`tasks.md`) | Execute | Verified |
| SYNC-02 | P1: Sincronização Bidirecional de Checklists (`tasks.md`) | Execute | Verified |
| SYNC-03 | P1: Sincronização Bidirecional de Checklists (`tasks.md`) | Execute | Verified |

**Coverage:** 8 total, 8 mapped to tasks, 0 unmapped

---

## Sources

- `.specs/backlog/BL-005-adr-decision-capture-task-sync.md` - Escopo inicial e critérios EARS preliminares.
- `.specs/features/adr-decision-capture-task-sync/context.md` - Decisões de UX confirmadas pelo usuário.

---

## Success Criteria

- [ ] Perguntas interativas no terminal exibem cartão de decisão sem obstruir a saída do xterm.
- [ ] Respostas submetidas gravam ADR estruturado em `spec.md` e chegam ao `stdin` do PTY.
- [ ] Aprovação de tarefa marca `- [x]` no `tasks.md` sem corromper GFM nem sobrescrever buffers `isDirty`, preparando a próxima tarefa.
