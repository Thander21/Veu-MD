# Backlog Item: BL-009 — Nome `img_*.png` para qualquer formato colado/selecionado

**Assunto**: Imagens / assets
**Prioridade**: P3 (Baixa)
**Status**: Proposto
**Dependências**: Nenhuma
**Origem**: /learn 2026-12-14 da feature codebase-cleanup-101 (S13) — `handlePasteImage` (src/App.svelte) sempre grava `.png`, mesmo para jpg/svg/gif; fix mínimo aprovado manteve o comportamento.

## Pronto quando

Helper mime→ext deriva a extensão do prefixo do data URL, picker + clipboard salvam com a extensão real, e assert de regressão no bloco FEAT-02 (`test_escopo_fixes_e_essenciais.mjs`) cobre o caso.
