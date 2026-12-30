# Data Safety and Terminal On Demand verification

verified_sha: f03df20d1d6a13f50ca4f3c016fe8a129a7dc90a
fix_pass_sha: 235cd7504e3296320da50e325de115eb99eea767
**Verdict**: FAIL
**Proofs**: `proofs.md` at f03df20
**Verifier**: independent sub-agent (author != verifier)

## Findings

| Finding | Probe | Fix | Closed |
| --- | --- | --- | --- |
| Um aviso aberto por cima da pergunta de conflito apaga a pergunta para sempre: o texto nunca mais é gravado e nem a aba nem a janela fecham (SAFE-06, SAFE-19). `openAlertModalStore`, `openPromptModalStore` e `openConfirmModalStore` substituem `activeResolve` sem responder ao diálogo anterior, e `conflictQuestions` guarda a promessa que nunca termina | Playwright: digitar em `notas.md`, abrir "Novo Arquivo", outro programa grava `notas.md`, confirmar um nome que já existe. O alerta "Erro ao Criar Arquivo" ocupou o lugar da pergunta. Depois do OK: `Ctrl+S` não perguntou, 2 pedidos de fechar a janela deram 0 `destroy`, fechar a aba não fechou, e o disco seguiu sem o texto (esperado: a pergunta volta e a janela fecha após a resposta) | Em `modalStore.ts`, fazer todo diálogo esperar o que está visível, com a espera de `whenModalIsFree` dentro dos `open*`; no mínimo, responder ao diálogo anterior como cancelado antes de trocar `activeResolve` | 31715e4 |
| Fechar a aba enquanto a exclusão do arquivo ainda corre recria o arquivo excluído (SAFE-09). Depois da exclusão, `saveTab` só confere se a aba ainda existe quando há gravação anterior; na segunda volta de `commitPendingEdits` não há, e `writeTab` grava | Playwright com disco lento: excluir `notas.md`, digitar, fechar a aba, liberar o disco. `notas.md` existia de novo com `# Notas Alpha DURANTE` (esperado: arquivo ausente) | Em `saveTab`, conferir `findTabById` também sem gravação anterior, e tirar da lista de `commitPendingEdits` as abas que já não existem | 31715e4 |
| Mover um arquivo aberto aponta a aba para um caminho que não é o da árvore, porque `move_entry` devolve o caminho canônico. Em pasta de rede as edições vão para um arquivo perdido (SAFE-08); em projeto aberto por junção, excluir o arquivo movido o recria (SAFE-09) | Exe de release. Projeto em `\\localhost\C$\...`: após mover `a.md`, a aba ficou com `UNC\localhost\C$\...`, `pasta/a.md` seguiu `# Alfa` e `# Alfa DEPOIS` foi gravado em uma pasta `UNC\` criada no diretório de trabalho do Veu. Projeto por junção: mover, excluir pela árvore com edição pendente, e `pasta/a.md` voltou com `# Alfa DEPOIS RESTO`, com a aba aberta | Em `move_entry`, manter os caminhos canônicos só para as validações e devolver `destination_folder` recebido mais o nome do arquivo | 31715e4 |
| Ocultar o terminal encerra um programa em execução cujo processo pai já terminou (TERM-01, TERM-04, N7). `has_child_process` só vê filhos diretos do shell | Exe de release: `dev.cmd` com `start /b ping -n 300 127.0.0.7`. Antes de ocultar, o ping rodava com pai diferente do shell; 4 s depois de ocultar, nenhum ping e 0 sessões (esperado: ping vivo e sessão mantida) | Associar o shell a um Job Object no `spawn_terminal`, sem encerrar ao fechar, e responder `true` quando `ActiveProcesses` passar de 1 ou a consulta falhar | 235cd75 |

## Notes

- Abrir um arquivo de uma pasta enquanto ela é renomeada cria a aba com o caminho antigo; a edição seguinte recria `pasta/fora.md` com o texto, e `arquivo/fora.md` fica sem ele (confirmado no Playwright com disco lento). O documento não estava aberto quando a renomeação começou, por isso não entra em SAFE-08. Correção sugerida: em `openFile`, ler o arquivo depois de `commitBeforeLeaving`.
- `Shift+Alt+F` descarta o que foi digitado nos 150 ms anteriores: `handleFormatDocument` formata `activeTab.content` sem `flushAllEditors` e `setEditorContent` cancela a mudança pendente (confirmado: `DIGITADO` sumiu do editor e do disco). O código é anterior a esta feature e nenhum critério o cobre, mas é perda de texto; basta chamar `flushAllEditors()` no início.
- O id da aba é `tab-${Date.now()}` e agora decide em qual arquivo o texto entra. Dois arquivos abertos no mesmo milissegundo travam a barra de abas no mock (`each_key_duplicate`); no exe, 30 tentativas com dois cliques seguidos não repetiram o id. Um sufixo aleatório, como em `projectTabs.ts`, elimina o risco.
- Só por leitura: se um arquivo aberto e sem edição deixa de ser UTF-8, o editor segue com o texto antigo sem avisar; a gravação é recusada e os bytes ficam intactos.
- Só por leitura: `Ctrl+S` grava a aba do painel primário mesmo com o foco no secundário; um conflito adiado no secundário não volta por esse atalho.
- Só por leitura: `git add -N` gera o estado ` A`, que a reversão recusa com erro; nada é apagado.
- Só por leitura: trabalho em runspace criado à mão no PowerShell não conta como job nem como processo, então a sessão pode ser encerrada.
- 350 mudanças externas encadeadas entre títulos, listas, tabelas, código, Mermaid, fórmulas e citações chegaram ao editor iguais ao disco, sem erro e sem gravação do Veu.
