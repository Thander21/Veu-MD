# Data Safety and Terminal On Demand Specification

**Approved**: 2026-12-30 - user: "aprovado, pode começar a implementação"

## Problem Statement

A auditoria de 2026-12-21 reproduziu, no exe de release 1.0.1, caminhos em que o Veu MD grava texto no arquivo errado, apaga ou sobrescreve arquivos e desfaz mudanças feitas por outros programas, além de encerrar comandos em execução ao ocultar o terminal. A mesma auditoria mediu 151–159 MB quando o terminal reabre no boot, contra 97–110 MB sem ele. Esta feature elimina essas perdas e faz o terminal consumir memória só depois que o usuário o abre.

## Goals

- [ ] Nenhuma edição, reversão, renomeação ou criação altera um arquivo que o usuário não escolheu
- [ ] Nenhum comando em execução é encerrado ao ocultar o terminal
- [ ] Boot com projeto que foi fechado com o terminal aberto: no máximo 200 MB (TERM-12)
- [ ] Nenhum shell e nenhum código do xterm antes da primeira abertura do terminal

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| --- | --- |
| `exit` que não encerra a aba, UTF-8 cortado, controle de fluxo, PTY órfão, WebGL por sessão | BL-012, etapa 3 |
| Abas, árvores, diffs e `git status` retidos ou repetidos; comandos Rust síncronos | BL-013, etapa 3 |
| CSP do IPC, `connect-src` aberta, imagens locais, nomes com acento no git | BL-014, etapa 3 |
| Escrita atômica e limite de tamanho na leitura | BL-015, etapa 3 |
| Citação, Modo Zen, checkbox em split, sublinhado, SlashMenu, variáveis CSS, busca | BL-016, etapa 4 |
| Remoção de código morto | BL-017, etapa 4 |
| Mesclar automaticamente mudança externa com edição local | O Veu pergunta qual versão manter (SAFE-19) |
| Reduzir memória abaixo do piso do WebView2 (~98 MB) | Limite do runtime |
| Abrir o PowerShell sem o perfil do usuário | Removeria aliases e prompt personalizados |

---

## Must never

| # | Must never | Criterion |
| --- | --- | --- |
| N1 | Texto digitado em um documento ser gravado em outro arquivo | SAFE-01 |
| N2 | Reverter apagar um arquivo que existe no último commit | SAFE-10 |
| N3 | Renomear destruir um arquivo existente | SAFE-14 |
| N4 | Criar um documento destruir um arquivo existente | SAFE-16 |
| N5 | Salvar por cima de um arquivo cujo texto foi lido com perda | SAFE-18 |
| N6 | Uma tecla desfazer a mudança que outro programa gravou | SAFE-07 |
| N7 | Ocultar o terminal encerrar um comando em execução | TERM-01 |
| N8 | Ocultar o terminal perder uma sessão em execução de outro projeto | TERM-05 |

## External behavior

| Behavior relied on | Verified by | Evidence |
| --- | --- | --- |
| `git checkout HEAD -- <arquivo>` falha quando existe `.git/index.lock` | sandbox | 2026-12-21, exe de release: a reversão caiu no caminho de exclusão e removeu `r.md` |
| `std::fs::rename` no Windows substitui o destino existente | sandbox | 2026-12-21, exe de release: renomear `a.md` para `b.md` deixou `b.md` com o conteúdo de `a.md` |
| Um comando interno do PowerShell roda sem criar processo filho do shell | sandbox | 2026-12-21, exe de release: `Start-Sleep 300` tinha só o `pwsh.exe`, e ocultar o painel o encerrou |
| Marcadores OSC 133 emitidos pelo prompt atravessam o ConPTY na ordem certa | sandbox | 2026-12-21, exe de release com `pwsh`: zero marcadores durante um comando que imprimiu `45%`, um par depois que ele terminou |

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |

**Open questions:** none - Q2 e Q3 respondidas em `## Answers`.

## Answers

- Q1 escrever a spec das etapas 1 e 2 com o terminal sempre fechado ao iniciar: "sim" - criteria TERM-08, TERM-09
- Q2 arquivo que não é UTF-8, recomendação apresentada "recusar com aviso": "aprovado" - criteria SAFE-17, SAFE-18
- Q3 ocultar o terminal encerra as sessões paradas de todos os projetos, recomendação apresentada "sim": "aprovado" - criteria TERM-05, TERM-06
- Q4 arquivo muda no disco com texto não salvo: "Perguntar (Recomendado)" - criteria SAFE-19, SAFE-20, SAFE-21
- Q5 gravação falha ao fechar aba, projeto ou janela: "Confirmar descarte (Recomendado)" - criteria SAFE-06
- Q6 trazer a correção do monitor de arquivos para esta entrega: "Incluir (Recomendado)" - criteria SAFE-07, SAFE-22
- Q7 teto de memória no início, medido entre 122 e 131 MB contra os 120 MB aprovados: "teto de 200 mas vamso sempre entendendo o que esta consumindo" - criteria TERM-12

## User Stories

### P1: Meus arquivos nunca são trocados, apagados ou corrompidos ⭐ MVP

**User Story**: Como usuário, quero que editar, reverter, renomear e criar só alterem o arquivo que escolhi, para confiar no auto-save.

**Why P1**: São perdas silenciosas de dados; as principais foram reproduzidas no app real.

**Acceptance Criteria** (each line is one EARS pattern, and starts with its requirement ID):

1. **SAFE-01** WHEN o usuário digita em um documento e, antes do auto-save, troca de documento, fecha a aba, troca de projeto ou fecha o projeto THEN o sistema SHALL manter todos os outros arquivos com o conteúdo que tinham no disco
2. **SAFE-02** WHEN o usuário digita em qualquer painel e, antes do auto-save, troca de documento, fecha a aba, troca, abre ou fecha um projeto, ou fecha a janela THEN o sistema SHALL gravar o texto no arquivo em que ele foi digitado
3. **SAFE-03** WHEN o usuário sai de um `.md` para um `.txt` logo após digitar THEN o sistema SHALL gravar o `.md` com a formatação Markdown intacta
4. **SAFE-04** WHILE o mesmo documento está nos dois painéis, WHEN o usuário edita um painel e depois o outro THEN o sistema SHALL manter no arquivo as duas edições
5. **SAFE-05** WHEN o usuário cola uma imagem em um painel THEN o sistema SHALL inserir a imagem somente no documento desse painel
6. **SAFE-06** IF a gravação falha ao fechar uma aba, um projeto ou a janela THEN o sistema SHALL mostrar o erro e descartar o texto somente com a confirmação do usuário
7. **SAFE-07** WHEN um arquivo aberto sem edição pendente muda no disco, por outro programa ou por reversão, inclusive enquanto outra aba ou outro projeto estava ativo, THEN o sistema SHALL mostrar o conteúdo novo no editor antes de aceitar a próxima edição
8. **SAFE-08** WHEN o usuário renomeia ou move um arquivo ou pasta com documentos abertos THEN o sistema SHALL gravar as edições desses documentos somente no caminho novo
9. **SAFE-09** WHEN o usuário exclui um arquivo ou pasta com documentos abertos THEN o sistema SHALL manter o item excluído fora do disco, sem recriá-lo por auto-save
10. **SAFE-10** IF a reversão falha, ou o sistema não consegue confirmar que o arquivo está ausente do último commit, THEN o sistema SHALL manter o arquivo no disco com o conteúdo que ele tinha
11. **SAFE-11** IF a reversão falha THEN o sistema SHALL mostrar o erro ao usuário, com a mensagem do git quando ela existir
12. **SAFE-12** WHEN o usuário reverte um arquivo não rastreado ou recém-adicionado ao índice THEN o sistema SHALL remover o arquivo do disco
13. **SAFE-13** WHEN o usuário reverte um arquivo renomeado no índice THEN o sistema SHALL restaurar o arquivo com o nome e o conteúdo do último commit
14. **SAFE-14** IF o novo nome já pertence a outro arquivo ou pasta THEN o sistema SHALL recusar a renomeação com um erro que cita esse nome
15. **SAFE-15** WHEN o usuário muda somente maiúsculas e minúsculas de um nome THEN o sistema SHALL concluir a renomeação
16. **SAFE-16** IF o arquivo a criar por modelo ou wiki-link já existe THEN o sistema SHALL recusar a criação com um erro que cita o nome
17. **SAFE-17** IF um arquivo que não é imagem não é UTF-8 válido, ao ser aberto ou restaurado no boot, THEN o sistema SHALL avisar o usuário, citando o nome, em vez de abrir uma aba editável
18. **SAFE-18** IF um arquivo não é UTF-8 válido no disco, inclusive quando deixa de ser com a aba já aberta, THEN o sistema SHALL manter todos os seus bytes inalterados
19. **SAFE-19** IF um arquivo com edição não gravada muda no disco THEN o sistema SHALL pausar a gravação desse arquivo e perguntar se mantém o texto do editor ou carrega o do disco
20. **SAFE-20** WHEN o usuário responde que quer manter o texto do editor THEN o sistema SHALL gravar esse texto no arquivo
21. **SAFE-21** WHEN o usuário responde que quer carregar o do disco THEN o sistema SHALL mostrar o conteúdo do disco no editor sem gravar o arquivo
22. **SAFE-22** WHEN outro programa grava várias vezes seguidas em um arquivo visível em qualquer painel THEN o sistema SHALL mostrar o conteúdo da última gravação sem exigir troca de aba

**Independent Test**: Em uma pasta descartável com git, repetir as reproduções de 2026-12-21 e comparar os arquivos byte a byte.

---

### P1: O terminal só consome memória quando eu abro ⭐ MVP

**User Story**: Como usuário, quero que o Veu inicie sem terminal e que ocultá-lo não derrube o que está rodando, para gastar menos memória sem perder trabalho.

**Why P1**: É o pedido original; o terminal reaberto no boot responde por cerca de 50 MB.

**Acceptance Criteria**:

1. **TERM-01** WHILE um comando está em execução, inclusive comando interno do shell com saída terminada em `%`, `$`, `#` ou `>`, WHEN o usuário oculta o terminal THEN o sistema SHALL manter o processo dessa sessão vivo
2. **TERM-02** WHILE está em execução um comando iniciado por colagem, ou que continuou após Ctrl+C, Abortar ou Limpar, WHEN o usuário oculta o terminal THEN o sistema SHALL manter o processo dessa sessão vivo
3. **TERM-03** WHILE uma CLI de IA está aberta aguardando entrada, ou um job do PowerShell roda em segundo plano, WHEN o usuário oculta o terminal THEN o sistema SHALL manter o processo dessa sessão vivo
4. **TERM-04** IF o sistema não consegue confirmar que uma sessão está parada no prompt THEN o sistema SHALL manter o processo dessa sessão vivo ao ocultar o terminal
5. **TERM-05** WHEN o usuário oculta e reabre o terminal THEN o sistema SHALL mostrar as sessões em execução, de todos os projetos abertos, com a saída que já tinham
6. **TERM-06** WHEN o usuário oculta o terminal com o Lazy ligado THEN o sistema SHALL encerrar os shells confirmados como parados no prompt, em todos os projetos abertos
7. **TERM-07** WHEN o usuário oculta o terminal com o Lazy ligado enquanto uma sessão está sendo criada THEN o sistema SHALL encerrar essa sessão quando ela chegar ao prompt com o painel ainda oculto
8. **TERM-08** WHEN o Veu inicia THEN o sistema SHALL mostrar o terminal fechado em todos os projetos, mesmo nos que foram fechados com ele aberto
9. **TERM-09** WHILE o terminal ainda não foi aberto desde o início do Veu, o sistema SHALL manter zero shells e zero carregamentos do módulo do terminal
10. **TERM-10** WHEN o usuário abre o terminal pela primeira vez, pelo botão ou pelo comando de uma pasta do Explorer, THEN o sistema SHALL criar uma única sessão, na pasta do projeto ou na pasta escolhida
11. **TERM-11** IF o módulo do terminal não carrega THEN o sistema SHALL avisar o usuário e tentar de novo na próxima abertura
12. **TERM-12** WHEN o exe de release inicia com este repositório, 5 abas e o terminal salvo como aberto THEN o sistema SHALL somar no máximo 200 MB de memória privada entre `veu-md.exe` e seus descendentes, na mediana de 3 medições feitas 30 s após o início
13. **TERM-13** WHILE o Veu está aberto, WHEN o usuário volta a um projeto em que deixou o terminal aberto THEN o sistema SHALL mostrar o terminal aberto nesse projeto

**Independent Test**: Fechar o Veu com o terminal aberto e reiniciar: nenhum shell existe, a memória respeita TERM-12 e o terminal abre no primeiro clique.

---

## Implicit dimensions

- Falha parcial: SAFE-06, SAFE-10, SAFE-11, TERM-11
- Concorrência e ordem: SAFE-01, SAFE-02, SAFE-04, SAFE-07, SAFE-19 a SAFE-22, TERM-07
- Transições de estado: TERM-01 a TERM-13
- Limites e validação de entrada: SAFE-14, SAFE-16, SAFE-17; tamanho máximo de arquivo fica em BL-015
- Ciclo de vida dos dados: SAFE-08, SAFE-09; `terminalOpen` salvo por versões anteriores é coberto por TERM-08
- Autenticação, limites de taxa, idempotência e dependência de rede: N/A porque o app é local e não chama serviços externos
- Observabilidade: N/A porque os erros relevantes já são exigidos na interface

## Sources

- Pedido do usuário, 2026-12-21: "deixra o veu mais leve consumindo menos memoria com o uso do terminal? ou validar de consumir somente com terminal aberto pois quanod inicia sem uso do terminal ja consome mais de 150mb" - define a história do terminal
- Análise de 2026-12-21 no exe de release 1.0.1 - reproduziu SAFE-01, SAFE-07, SAFE-10, SAFE-14, TERM-01 e, com Ctrl+C, TERM-02; confirmou no app a leitura com perda de SAFE-17
- Revisão independente por dois agentes, 2026-12-21 - SAFE-03 a SAFE-06, SAFE-08, SAFE-09, SAFE-13 e SAFE-16 vêm de leitura do código e serão reproduzidos por teste antes da correção
- `AGENTS.md`, terminal multi-projeto e modo Lazy - o painel, uma vez montado, nunca é destruído ao ocultar
- AD-039 e AD-043 em `.specs/STATE.md` - TERM-08 substitui a restauração de `terminalOpen` no boot; TERM-06 amplia o Lazy para todos os projetos
- `.specs/features/terminal-lazy-suspend/spec.md` - continua valendo no que TERM-01 a TERM-07 não mudam
