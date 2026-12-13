# Terminal Lazy Suspend Specification

> Nota: spec registrada retroativamente em 2026-12-13 a partir da mudança implementada e do diálogo do chat; escopo Medium (spec breve, fatias implícitas).

**Approved**: 2026-12-13 - user: "aplique o modo lazy e vamos para refatoração de codigo tentar identificar ladores de memoria ou processos sem uso dentro do veu"

## Problem Statement

Sessões de terminal (xterm + addons WebGL + processo ConPTY por projeto) permaneciam residentes mesmo com o painel oculto, elevando o consumo de memória do Veu MD. É preciso devolver essa memória ao ocultar o painel sem interromper comandos em execução.

## Goals

- [ ] Painel oculto com shell ocioso consome zero memória de terminal (sem xterm e sem PTY)
- [ ] Comando em execução sobrevive a ocultar/mostrar o painel sem perda de saída
- [ ] Reabrir o painel sempre entrega uma sessão utilizável no projeto ativo

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| ----------- | -------------- |
| Botão de terminal externo (`wt.exe`) | Decisão de UX pendente; proposta futura |
| Runner só-leitura sem PTY | Complemento futuro; fora do lazy |
| Suspensão ao trocar de projeto | Troca com painel visível preserva sessões por desenho |
| Remoção do WebGL | Testes exigem WebGL + fallback; descarte já libera a GPU |

---

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | Comando em execução morto por ocultar o painel | TLS-03 |

## External behavior

None - sem terceiros; apenas PTY local (ConPTY) e xterm.js embutido.

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

Only what no quoted reply settles: a default the code settles, one the user delegated or declined, and each question not yet asked (`n`). A question the user answered lives in `## Answers` and its criteria, never again here.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --------------------- | --------------- | --------- | ---------- |
| Teto de scrollback por aba | 500 linhas | Metade do padrão xterm (1000); cobre CLIs interativos com metade do buffer | y - Q1 delegated |
| Shell ocioso perde cwd/histórico ao suspender | Sessão recriada do zero ao reabrir | Manter PTY vivo anularia a economia de memória, que é o objetivo | y - Q1 delegated |

**Open questions:** none - Q1 quoted in ## Answers settles scope and details.

## Answers

- Q1 implement lazy hybrid: "aplique o modo lazy e vamos para refatoração de codigo tentar identificar ladores de memoria ou processos sem uso dentro do veu" - criteria TLS-01, TLS-02, TLS-03, TLS-04, TLS-05, TLS-06, TLS-07
- Q2 apply remaining gaps: "ok aplqieu os gaps restantes pra mlehoria e correção conforme reocmendado" - criteria TLS-08

## User Stories

### P1: Suspensão lazy do terminal ⭐ MVP

**User Story**: As a user, I want hidden idle terminal sessions suspended so that Veu MD stays light and fast.

**Why P1**: Core do pedido: memória de volta sem perder trabalho em curso.

**Acceptance Criteria** (each line is one EARS pattern, and starts with its requirement ID):

1. **TLS-01** WHEN the panel is hidden THEN the system SHALL kill the PTY of every idle session of the active project
2. **TLS-02** WHEN the panel is hidden THEN the system SHALL dispose the xterm frontend of every idle session of the active project
3. **TLS-03** WHILE a command is running, WHEN the panel is hidden THEN the system SHALL keep its session alive
4. **TLS-04** WHEN the panel is reopened with no live session THEN the system SHALL spawn a fresh session for the active project
5. **TLS-05** The system SHALL cap xterm scrollback at 500 lines per tab
6. **TLS-06** WHEN a session is disposed THEN the system SHALL remove its keys from running, output-tail and exit state
7. **TLS-07** WHILE zen mode is active the system SHALL keep all PTY sessions alive
8. **TLS-08** WHERE lazy suspend is disabled the system SHALL keep idle sessions of the active project when the panel is hidden

**Independent Test**: Hide the panel with an idle shell and confirm no session remains; reopen and confirm a fresh prompt; hide mid-command and confirm it keeps running.

---

## Sources

- Chat 2026-12-13 - user directive quoted in Q1 - settles scope and approval

## Slices & Proofs (Medium - implicit slices)

- S1: suspend-on-hide + descarte centralizado + scrollback 500 (closes TLS-01, TLS-02, TLS-03, TLS-04, TLS-05, TLS-06, TLS-07)
- S2: opt-out do lazy com persistência (closes TLS-08)
- **Build**: `npm run check`
- **Run lazy**: `node scripts/test_terminal_lazy_suspend.mjs`
- **Run suite**: `npm test`
