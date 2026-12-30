# Backlog Item: BL-012 — Robustez e fluxo do terminal

**Assunto**: Terminal / PTY
**Prioridade**: P1 (Alta)
**Status**: Proposto
**Dependências**: Nenhuma
**Origem**: Auditoria de 2026-12-21, fora do escopo de `data-safety-and-terminal-on-demand`.

## Achados

- `exit` não encerra a aba: o aviso não aparece e o `conhost` fica vivo (reproduzido) - `pty_cmd.rs`
- UTF-8 cortado entre leituras de 4 KB vira caractere inválido (código)
- Um evento por leitura, sem agrupamento nem controle de fluxo (código)
- PTY órfão ao fechar a aba durante a criação (código)
- Um contexto WebGL por sessão, mesmo oculta (código)

## Pronto quando

`exit` mostra o encerramento e não deixa processo; saída longa com acentos chega intacta; saída intensa não acumula memória sem limite.
