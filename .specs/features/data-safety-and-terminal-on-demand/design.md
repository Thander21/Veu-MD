# Data Safety and Terminal On Demand Design

**Spec**: `.specs/features/data-safety-and-terminal-on-demand/spec.md`
**Status**: Draft
**Reviewed**: review.md

---

## Architecture Overview

Duas frentes independentes. Na de arquivos, cada edição passa a pertencer ao documento em que nasceu, e o Rust recusa as operações que destroem dados. Na de terminal, o shell passa a informar quando está parado, e o Veu só encerra o que ele confirma.

```mermaid
flowchart TD
    E[Editor ou CodeViewer com documentId] -->|onChange com id| A[updateTabContent da aba certa]
    T[Troca, fechamento, renomeação] --> C[commitPendingEdits] --> S[saveTab] --> R[write_text_file]
    W[watch_file: ativo e secundário] --> F[refreshTabFromDisk] --> E
    P[prompt do PowerShell: OSC 133] --> M[shellState] --> L[suspendIdleSessions] --> H[terminal_has_children] --> K[kill_terminal]
```

## Code Reuse Analysis

| Existing | Location | How to Use |
| --- | --- | --- |
| `flushPendingChange` / `flushAllEditors` | `Editor.svelte`, `App.svelte` | Base de `commitPendingEdits` |
| Recarga reativa do `CodeViewer` | `CodeViewer.svelte` | Mesmo padrão no `Editor` |
| `restoreProjectTabs` | `src/lib/app/projectTabs.ts` | Recebe as funções puras de remapear e descartar abas |
| `disposeTabResources`, `suspendIdleSessions` | `TerminalPanel.svelte` | Mantidos; muda só o filtro |
| Harness CDP da auditoria | scratchpad | Vira `scripts/live_*.mjs` para as provas no exe |

## Components

### Documento amarrado ao editor (SAFE-01, 02, 03)

`Editor.svelte` e `CodeViewer.svelte` recebem `documentId`, capturam `documentId` e `isMarkdown` na montagem e chamam `onChange(content, documentId)`. `updateTabContent` e `saveTab` resolvem a aba por id em `findTabById`, que procura nas abas atuais e nas de todos os projetos abertos; só um id descartado é ignorado. Quando o documento editado está nos dois painéis, `updateTabContent` invalida `tabs` com `tabs = tabs`, sem clonar, para o outro editor receber o texto. O `Editor` também faz flush no `blur`.

### commitPendingEdits (SAFE-02, 06)

`commitPendingEdits(): Promise<boolean>` em `App.svelte`: `flushAllEditors`, depois `saveTab` em toda aba suja. `saveTab` passa a devolver `false` quando a gravação falha, e as gravações de uma mesma aba são encadeadas, uma por vez. `closeProject` grava as abas sujas do projeto que está sendo fechado, mesmo que não seja o ativo.

Na falha de `closeTab`, `closeProject` ou `onCloseRequested`, o Veu mostra o erro e pergunta se descarta o texto; só a confirmação fecha (SAFE-06). `onCloseRequested` varre as abas de todos os projetos abertos e chama `preventDefault` até a resposta.

| Chamador | Com falha |
| --- | --- |
| `closeTab`, `closeProject`, fechar a janela | Pergunta antes de descartar |
| Renomear, mover, reverter | Cancela a operação e mostra o erro |
| `switchToProject`, `openProjectByPath`, `openFile`, `handleSelectTab`, select secundário | Segue; o texto fica na memória com a aba suja |

### Recarga a partir do disco (SAFE-04, 07)

- `TabItem.diskContent?: string`: texto bruto da última leitura ou gravação. Não é persistido.
- `refreshTabFromDisk(tab)`: lê o disco, faz `flushAllEditors` e só então testa `isDirty`, para não descartar teclas ainda no debounce de 150 ms. Igual a `diskContent`: nada faz. Diferente e aba limpa: atualiza `content`, `frontmatter` e `diskContent`. Diferente e aba suja: marca conflito.
- Um único ponto reativo chama `refreshTabFromDisk` sempre que `activeTabId`, `secondaryTabId` ou `splitActive` mudam, o que cobre troca, fechamento, descarte, troca de projeto e divisão da tela. Além dele, o watcher e a reversão.
- `Editor.svelte` passa a reagir a `content`: quando difere do último texto recebido ou emitido, troca só o intervalo que mudou, com `addToHistory: false`, sem chamar `onChange`.
- `watch_file(path, secondary?)` observa os dois painéis. Emite depois de 200 ms sem eventos ou 1 s após o primeiro, o que vier antes (thread com canal, encerrada quando o watcher é solto). A supressão de 600 ms sai: a comparação com `diskContent` descarta o eco.
- O que o watcher perder não é sobrescrito: a gravação compara o disco com o texto esperado (ver `write_text_file`).

### Conflito com o disco (SAFE-19 a 21)

`TabItem.conflict?: boolean`, ligado pela recarga ou por `CHANGED_ON_DISK` na gravação. Com conflito, o auto-save daquela aba não grava. `openChoiceModalStore` (novo tipo no `modalStore`, desenhado pelo `VeuModal`) oferece três saídas: manter o texto (grava sem `expected`), carregar o do disco (substitui `content` e `diskContent`, sem gravar) e Esc, que deixa a decisão para depois e nada destrói. A pergunta volta no `Ctrl+S`, ao ativar a aba e ao fechá-la.

### Imagem colada (SAFE-05)

`onPasteImage(base64, documentId, view)`. `handlePasteImage(base64Data, documentId?, view?)` usa o caminho daquela aba e insere naquela view, se ela ainda existe. Sem os dois opcionais, como no seletor de imagem da barra, usa o painel focado.

### Renomear, mover e excluir (SAFE-08, 09)

Funções puras em `projectTabs.ts`: `remapTabPaths(tabs, oldPath, newPath)` (arquivo e filhos, usada por renomear e mover) e `tabsUnder(tabs, path)`. Renomear e mover: `commitPendingEdits`, operação, remapear. Excluir: cancela os timers das abas afetadas, exclui e as remove **sem salvar** (`discardTabs`, nunca `closeTab`).

### Operações de arquivo no Rust (SAFE-10 a 18)

- `read_text_file`: `String::from_utf8`; erro começa com `NOT_UTF8:`. Os chamadores avisam citando o nome; `restoreProjectTabs` devolve a lista dos recusados.
- `write_text_file(path, content, create_new?, expected?)`: recusa gravar sobre arquivo existente que não é UTF-8. Com `create_new`, usa `OpenOptions::create_new`; modelo e wiki-link passam esse parâmetro. Com `expected`, se o arquivo existe e o conteúdo não é `expected` nem `content`, devolve `CHANGED_ON_DISK` sem gravar; `saveTab` passa `diskContent`.
- `rename_entry`: erro se o destino existe e não é o mesmo item (comparação de caminhos canônicos).
- `rollback_file_changes`, sempre com `git --literal-pathspecs`, rodando na raiz do repositório (`rev-parse --show-toplevel`) com caminhos relativos à raiz (`git_prefix_for_folder` mais o caminho recebido), nesta ordem:
  1. Sem `HEAD` em um repositório válido: nada está no último commit. Senão `git ls-tree -z HEAD -- <rel>`; saída não zero é erro.
  2. No `HEAD`: `git checkout HEAD -- <rel>`; falha devolve o stderr. Nada é apagado.
  3. Fora do `HEAD`: `git status --porcelain -z -uall`, sem pathspec; falha é erro. Renomeação vem como `R  novo\0antigo`: recusa se `antigo` já existe como outro arquivo; `git checkout HEAD -- antigo` primeiro e só então `git rm -f -- rel`. Só maiúsculas e minúsculas: `git mv -f rel antigo` e depois checkout.
  4. Senão, se não rastreado ou adicionado: tira do índice quando preciso e apaga. Arquivo que não existe é erro, não sucesso.
  Os testes cobrem um projeto aberto em subpasta do repositório.
- Depois da reversão o frontend chama `refreshTabFromDisk` nas abas do projeto; aba de arquivo removido é descartada. Antes dela, `commitPendingEdits`.

### Integração com o shell (TERM-01 a 07)

- `pty_cmd.rs`: para PowerShell, o `-Command` atual ganha o script que envolve `prompt` (emite `OSC 133;A;<id>;<jobs>`) e `PSConsoleHostReadLine` (emite `133;C;<id>` a cada comando). O próprio script emite `133;H;<id>` ao instalar o segundo gancho, antes do primeiro prompt, e só se `PSConsoleHostReadLine` existir. O id é o da sessão, único e já conhecido pelos dois lados, passado ao shell em `VEU_TERM_ID`; um nonce no retorno de `spawn_terminal` chegaria depois dos primeiros marcadores. Sem perfil desativado.
- `src/lib/utils/shellState.ts` (puro): `applyMarker(state, payload)`, `noteWrite(state, data)`, `isConfirmedIdle(state)`. Parado = recebeu `H` alguma vez, o último marcador `A` ou `C` é `A` com 0 jobs, e nenhuma gravação com `\r` ou `\n` depois dele. O estado nasce como não confirmado.
- `terminalStore.writeTerminalIpc` chama `noteWrite`, então digitação, colagem, Aprovar e injeção passam pelo mesmo ponto. `Ctrl+C`, Abortar e Limpar não mudam esse estado.
- `TerminalPanel` registra `term.parser.registerOscHandler(133, …)`; um `A` confirmado também zera `runningBySession`.
- `terminal_has_children(term_id) -> bool`: a resposta é se há processo no console do shell além dele (`GetConsoleProcessList`, FFI direto, sem dependência nova, `console.rs`), mesmo que o pai já tenha terminado. Quem se liga ao console é uma cópia curta do exe, para um Ctrl+C no terminal não alcançar o Veu. Um Job Object não serve: o que o PowerShell da Microsoft Store inicia fica fora dele. Programa com janela própria não conta, porque encerrar o terminal não o afeta. Erro, ou fora do Windows, devolve `true`.
- `suspendIdleSessions`: todas as sessões, de todos os projetos, com `!runningBySession` e `isConfirmedIdle`; para cada uma, consulta os filhos e, antes de descartar, reconfere painel oculto, Lazy ligado e estado.
- Sessão ocultada antes do primeiro `A` fica marcada; no primeiro `A`, se o painel segue oculto, é suspensa.
- `cmd`, `bash` e PowerShell sem PSReadLine nunca são confirmados, logo nunca são encerrados.

### Terminal sob demanda (TERM-08 a 11, 13)

- `loadProjectsFromStorage` devolve todos os projetos com `terminalOpen: false`. A restauração por projeto durante a execução não muda.
- `App.svelte`: `terminalRequested` liga quando `terminalOpen` fica verdadeiro; o `{#await import(...)}` fica dentro de `{#if terminalRequested}` e o painel não é mais desmontado. O `{:catch}` avisa, fecha o terminal e desliga `terminalRequested`, então a próxima abertura importa de novo. Sandbox 2026-12-30 no exe: um `import()` que falhou carregou na segunda tentativa.
- Abrir numa pasta antes de o módulo carregar: o pedido fica em `pendingTerminalFolder`, passado como prop e consumido pela primeira criação de sessão no lugar da pasta do projeto. Com o painel carregado, segue por `terminalPanelRef.createTerminalSession`.

### Medição de memória (TERM-12)

`scripts/measure_boot_memory.mjs`: perfil WebView2 isolado, grava o projeto com este repositório, 5 abas e terminal aberto, reinicia, espera 30 s, soma a memória privada (`WorkingSetPrivate`) da árvore de processos; 3 vezes, mediana. Cada medição mostra o papel e a memória de cada processo, o heap e os maiores scripts da página, e falha se houver um shell.

## Must never

| # | Mechanism |
| --- | --- |
| N1 | `documentId` capturado na montagem; `updateTabContent` por id |
| N2 | `rollback_file_changes` só apaga depois de confirmar ausência no `HEAD` |
| N3 | Guarda de destino existente em `rename_entry` |
| N4 | `create_new` no `write_text_file` |
| N5 | `write_text_file` recusa sobrescrever arquivo não UTF-8 |
| N6 | `Editor` reativo a `content`, `refreshTabFromDisk`, watcher dos dois painéis e `expected` na gravação |
| N7 | Só encerra com `isConfirmedIdle` e sem outro processo no console |
| N8 | Mesmo filtro aplicado a todos os projetos |

## Risks & Concerns

| Concern | Location | Impact | Mitigation |
| --- | --- | --- | --- |
| Envolver `prompt` pode alterar `$?` visto por oh-my-posh ou starship | `pty_cmd.rs` | Segmento de status errado | A fatia testa com um `prompt` que lê `$?`; se mudar, preservar como o VS Code faz |
| Tecla antes de a mudança externa chegar ao editor | `watcher_cmd.rs` | Texto digitado sobre a versão antiga | `expected` impede a gravação e o conflito é perguntado |
| GUI aberta pelo terminal não usa o console do shell | `terminal_has_children` | A sessão parada é encerrada e a GUI continua aberta | Aceito: nenhum trabalho se perde |
| Recriar o documento no `Editor` a cada mudança externa | `Editor.svelte` | Cursor pode saltar | Trocar só o intervalo que mudou (`findDiffStart`/`findDiffEnd`) |
| `App.svelte` com ~2000 linhas | `App.svelte` | Regressão | Regras novas em funções puras com teste |

## Test strategy

| Camada | Prova |
| --- | --- |
| Rust (arquivos, git) | `cargo test` em pasta temporária; cada teste imprime seu ID e o `Run` usa `--nocapture` |
| Interface | Playwright com o mock IPC estendido (falha injetada, `kill_terminal` e cwd registrados, marcadores OSC, mudança externa) |
| Terminal real e memória | `scripts/live_terminal_safety.mjs` e `measure_boot_memory.mjs` contra o exe de release |

Reapontamentos de testes existentes (nenhum removido): `test_performance_refactoring.mjs:91-92` (chamadas de `updateTabContent` com id) e `:78-86` (a recarga sai de `handleSelectTab` para `refreshTabFromDisk`), `test_escopo_fixes_e_essenciais.mjs:139` (`onCloseRequested` passa a receber o evento), `test_templates.mjs:136` e `test_wiki_links.mjs:82` (gravação com `create_new`), `test_terminal_lazy_suspend.mjs:54` (filtro passa a valer para todos os projetos), teste Rust do watcher (janela de silêncio no lugar da supressão, mesmo número de asserts).

## Tech Decisions

| Decision | Choice | Rationale |
| --- | --- | --- |
| Saber se o shell está parado | Marcadores OSC 133 mais processos filhos | A regex de prompt confunde `45%` com prompt; filhos sozinhos não veem comando interno. Sandbox 2026-12-30: `pwsh` e Windows PowerShell 5.1 emitiram `C` ao iniciar comando, inclusive digitado adiantado, e `A` com a contagem de jobs |
| Processos filhos | FFI direto | Sem dependência nova (anti-bloat) |

## Decisions this design follows

AD-044 (terminal fechado no boot) e AD-045 (Lazy em todos os projetos) em `.specs/STATE.md`, que substituem as cláusulas correspondentes de AD-039 e AD-043.
