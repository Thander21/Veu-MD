# Backlog Item: BL-015 — Integridade de leitura e escrita

**Assunto**: Arquivos
**Prioridade**: P1 (Alta)
**Status**: Proposto
**Dependências**: Nenhuma
**Origem**: Auditoria de 2026-12-21, fora do escopo de `data-safety-and-terminal-on-demand`.

## Achados

- `write_text_file` não é atômico
- `read_text_file` não tem limite de tamanho

Todos vistos no código.
- Salvar um `.md` editado remove a quebra de linha final do arquivo (`proseMirrorSetup.ts`, `cleaned.trim()`), o que aparece no diff do git como `No newline at end of file`

## Pronto quando

Falha no meio da gravação preserva a versão anterior; arquivo acima do limite é recusado com aviso.
