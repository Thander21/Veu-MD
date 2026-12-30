# LESSONS - auto-maintained by scripts/lessons.py

> Machine-owned. Do NOT hand-edit. Changes are overwritten on the next `lessons.py` write.
> Canonical state lives in `.specs/lessons.json`. Edit lessons only via the script.
> promote_threshold=2 distinct features · window_days=45 · quarantine_threshold=2

## Confirmed (load these at Plan/Checks)

Corroborated across multiple features. Safe to apply as guidance.

_none_

## Candidates (under observation - do NOT load as guidance yet)

Seen once or not yet corroborated. Tracked, not trusted.

### L-010 - Todo diálogo que espera resposta precisa de um teste em que outro diálogo se abre por cima, provando que a primeira pergunta ainda é respondida.
- signal: `ac_gap` · recurrence: 1 feature(s) · scope: `frontend/dialogs` · harmful: 0
- features: data-safety-and-terminal-on-demand
- evidence: SAFE-06 (frontend/dialogs)
- last seen: 2026-12-30T22:41:28Z

### L-011 - Teste de operação assíncrona sobre um arquivo deve também fechar a aba durante a espera e conferir o disco no fim.
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `frontend/save` · harmful: 0
- features: data-safety-and-terminal-on-demand
- evidence: SAFE-09 (frontend/save)
- last seen: 2026-12-30T22:41:28Z

### L-012 - Caminho devolvido pelo backend deve ser testado contra a forma usada por quem chamou, incluindo pasta de rede e junção.
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `backend/paths` · harmful: 0
- features: data-safety-and-terminal-on-demand
- evidence: SAFE-08 (backend/paths)
- last seen: 2026-12-30T22:41:28Z

### L-013 - Teste que decide se um shell está parado deve incluir um programa cujo processo pai já terminou, com o shell padrão da máquina.
- signal: `weak_test` · recurrence: 1 feature(s) · scope: `backend/terminal` · harmful: 0
- features: data-safety-and-terminal-on-demand
- evidence: TERM-04 (backend/terminal)
- last seen: 2026-12-30T22:41:28Z

## Quarantined (failed when applied - ignore)

A confirmed lesson that recurred alongside failure. Kept for the maintainer to review.

_none_
