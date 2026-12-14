# Backlog Item: BL-011 — Tripla de feedback de cópia duplicada no terminal

**Assunto**: Terminal / dedupe
**Prioridade**: P3 (Baixa)
**Status**: Proposto
**Dependências**: Nenhuma
**Origem**: /learn 2026-12-14 da feature codebase-cleanup-101 (S12) — `flashCopiedFeedback` (1200ms) unificou key-handler + contextmenu; `handleCopySelection` mantém triple própria de 1500ms (timing distinto, fora de escopo do slice).

## Pronto quando

Um helper com timeout parametrizado cobre os 3 sites sem mudar timings, com suíte e2e 04 verde.
