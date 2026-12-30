# Backlog Item: BL-014 — IPC, CSP, imagens locais e acentos no git

**Assunto**: Tauri / git
**Prioridade**: P1 (Alta)
**Status**: Proposto
**Dependências**: Nenhuma
**Origem**: Auditoria de 2026-12-21, fora do escopo de `data-safety-and-terminal-on-demand`.

## Achados

- A CSP bloqueia `http://ipc.localhost` e o Tauri cai no `postMessage` (reproduzido)
- `connect-src` libera `ws:`, `wss:` e `https:` sem uso (código)
- Imagens locais não aparecem: falta o protocolo de assets (reproduzido)
- Nomes com acento ficam sem marcação do git: falta `core.quotepath=false` (reproduzido)

## Pronto quando

O console do release não registra bloqueio de IPC; `./assets/img.png` aparece no editor; `ação.md` modificado mostra a marca na árvore.
