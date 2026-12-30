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
- **Perde texto** (reproduzido no Playwright): `Shift+Alt+F` descarta o que foi digitado nos 150 ms anteriores, porque `handleFormatDocument` não chama `flushAllEditors()` antes de formatar
- Abrir um arquivo de uma pasta enquanto ela é renomeada cria a aba com o caminho antigo, e a edição seguinte recria o arquivo nele (reproduzido no Playwright com disco lento); em `openFile`, ler o arquivo depois de `commitBeforeLeaving`
- O id de aba `tab-${Date.now()}` pode repetir se dois arquivos abrirem no mesmo milissegundo (visto só no mock)
- Arquivo aberto e sem edição que deixa de ser UTF-8 segue mostrando o texto antigo, sem aviso; os bytes ficam intactos (visto no código)

## Pronto quando

Falha no meio da gravação preserva a versão anterior; arquivo acima do limite é recusado com aviso.
