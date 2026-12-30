# Project State & Memory

## Decisions

### AD-001
- **Decision**: Adotar Tauri v2 + Rust para o runtime desktop multiplataforma e shell de sistema.
- **Reason**: Proporciona binários leves (~15MB), inicialização instantânea e pegada de memória de ~35MB a 50MB, sem o overhead do Electron.
- **Trade-off**: Requer toolchain Rust (rustc/cargo) e MSVC C++ no ambiente de desenvolvimento.
- **Scope**: Backend desktop, empacotamento, distribuição.
- **Date**: 2026-11-06
- **Status**: active

### AD-002
- **Decision**: Utilizar Svelte 5 + TypeScript + Vite para a interface gráfica (UI).
- **Reason**: Compilação para DOM cirúrgico direto sem Virtual DOM (Zero VDOM), trazendo latência mínima e consumo mínimo de JS heap.
- **Trade-off**: Ecossistema de bibliotecas React preexistentes não é utilizável diretamente, exigindo componentes nativos em Svelte ou bibliotecas vanilla.
- **Scope**: Frontend, componentes visuais, abas, árvore de arquivos, temas.
- **Date**: 2026-11-06
- **Status**: active

### AD-003
- **Decision**: Utilizar ProseMirror Core direto para o motor de edição WYSIWYG estilo Word com serialização GFM pura.
- **Reason**: É o padrão da indústria (em produção desde 2015), 100% agnóstico de framework, permitindo ocultar tags na tela enquanto preserva integridade byte-a-byte do Markdown no disco.
- **Trade-off**: Requer configuração manual de esquemas e plugins em vez de usar um wrapper de alto nível fechado.
- **Scope**: Editor central, renderização de blocos e marks, importação/exportação Markdown.
- **Date**: 2026-11-06
- **Status**: active

### AD-004
- **Decision**: Integrar terminal com crate Rust `portable-pty` transmitindo saída para `xterm.js` WebGL no frontend.
- **Reason**: Fornece emulação de terminal nativa (PowerShell, CMD, Git Bash) contextualizada na pasta aberta com zero dependência de Node.js em runtime.
- **Trade-off**: Requer canal IPC de streaming em background entre threads Rust e o frontend.
- **Scope**: Painel inferior retrátil de terminal.
- **Date**: 2026-11-06
- **Status**: active

### AD-005
- **Decision**: Motor de cores por tag e temas baseado 100% em CSS Custom Properties (:root) aceleradas por GPU.
- **Reason**: Alterações de cores e tipografia no painel lateral são renderizadas em menos de 0,1ms pelo compositor gráfico, sem re-renderizar nós do editor ProseMirror.
- **Trade-off**: Todo elemento estilizável deve mapear para classes semânticas CSS fixas.
- **Scope**: Theming, painel de aparência, leitura e exportação.
- **Date**: 2026-11-06
- **Status**: active

### AD-006
- **Decision**: Adotar `tlc-spec-driven` do Tech Lead's Club como framework orquestrador de desenvolvimento dirigido por especificações (SDD).
- **Reason**: Fornece validação determinística via scripts Python com portões de qualidade (gates), rastreabilidade de requisitos EARS e verificação independente.
- **Trade-off**: Exige disciplina de especificações e tarefas atômicas antes da execução.
- **Scope**: Processo de engenharia, governança, testes e entrega.
- **Date**: 2026-11-06
- **Status**: active

### AD-007
- **Decision**: Fatiar o projeto em fases, concentrando a primeira especificação no MVP funcional e arquitetura limpa de ponta a ponta.
- **Reason**: Reduz complexidade inicial, permite validar a cadeia de integração ProseMirror + Tauri + Svelte 5 + PTY antes de refinar detalhes secundários.
- **Trade-off**: Recursos de visualização avançada de diff inline e exportações complexas ficam para a fase seguinte.
- **Scope**: Planejamento de entrega, roadmap, definição de escopo do MVP.
- **Date**: 2026-11-06
- **Status**: active

### AD-008
- **Decision**: Adotar salvamento automático com debounce de 1000ms após cessar digitação, mantendo atalho imediato `Ctrl + S`.
- **Reason**: Evita perda de dados do usuário e dispensa cliques contínuos de salvamento sem saturar I/O do disco.
- **Trade-off**: Dispara escritas assíncronas no disco em arquivos grandes se o debounce for muito curto; 1000ms é o ponto de equilíbrio ótimo.
- **Scope**: Editor, persistência de arquivos, ciclo de vida do documento.
- **Date**: 2026-11-06
- **Status**: active

### AD-009
- **Decision**: Criação obrigatória prévia de arquivos no workspace antes da edição e resolução de assets colados em `./assets/`.
- **Reason**: Garante que todo documento ativo possua caminho absoluto no sistema de arquivos, viabilizando persistência determinística e imediata de imagens coladas via clipboard (`Ctrl + V`).
- **Trade-off**: O usuário não inicia em um buffer puramente efêmero na memória sem pasta definida; ao clicar em novo arquivo, `novo_arquivo.md` é criado no diretório ativo.
- **Scope**: Gerenciamento de arquivos, explorer lateral, área de transferência.
- **Date**: 2026-11-06
- **Status**: active

### AD-010
- **Decision**: Sincronização externa básica no MVP recarregando o documento e emitindo notificação na status bar.
- **Reason**: Fornece consistência imediata com operações externas (ex: comandos git no terminal embutido) com implementação enxuta e confiável.
- **Trade-off**: Diff inline visual com cores de adição/remoção é postergado para a fase de refinamento.
- **Scope**: File watcher, status bar, sincronização com terminal.
- **Date**: 2026-11-06
- **Status**: active

### AD-011
- **Decision**: Manter sessões de terminal e processos PTY isolados por projeto (`Map<ProjectId, TerminalSession>`) com visibilidade alternada via CSS sem recriar nós do DOM.
- **Reason**: Evita que comandos de longa duração (compilações, servidores locais, scripts de IA) sejam interrompidos ao navegar entre múltiplos projetos abertos no workspace.
- **Trade-off**: Retém contêineres e buffers leves de xterm na memória para cada projeto aberto ativo, encerrando-os apenas ao fechar o projeto.
- **Scope**: Terminal nativo, gerenciamento multi-projeto, ciclo de vida de PTY.
- **Date**: 2026-11-07
- **Status**: active

### AD-012
- **Decision**: Aperfeiçoar o terminal integrado com seleção contínua de mouse, proteção de recalculo de `fitAddon` (apenas em containers com largura/altura > 0) e barra de ações rápidas ("Copiar Seleção", "Limpar", "Inserir no Cursor").
- **Reason**: O xterm clássico cru dificulta seleção de texto com mouse, quebra métricas de colunas quando redimensionado oculto e intimida usuários leigos.
- **Trade-off**: Adiciona pequenas camadas de botões e listeners de clipboard no componente Svelte, mantendo overhead < 1 MB de RAM.
- **Scope**: TerminalPanel.svelte, usabilidade, seleção e clipboard.
- **Date**: 2026-11-07
- **Status**: active

### AD-013
- **Decision**: Reorganizar semântica da TopBar, movendo Salvar, Imprimir e Copiar HTML para o grupo de formatação do editor e dedicando o topo esquerdo para o assistente IA Wizard (`Wand2`) e busca rápida (`Ctrl+P`).
- **Reason**: Desacopla ações de arquivo único do seletor de pastas de projetos e elimina botões redundantes com a barra lateral de arquivos.
- **Trade-off**: Usuários acostumados com "Salvar" no canto esquerdo encontram agora a ação no fluxo de formatação junto a desfazer/refazer.
- **Scope**: TopBar.svelte, App.svelte, ações do documento.
- **Date**: 2026-11-07
- **Status**: active

### AD-014
- **Decision**: Eliminar gatilho redundante de terminal da barra de ferramentas do Explorer (`Sidebar.svelte`).
- **Reason**: O terminal já é acessível tanto no topo direito (`TopBar`) quanto no rodapé (`StatusBar`), evitando poluição visual nas ações de pasta/arquivo.
- **Trade-off**: Usuários que preferiam clicar no terminal dentro da barra de arquivos usam os atalhos ou os botões dedicados de topo/rodapé.
- **Scope**: Sidebar.svelte, Explorer toolbar.
- **Date**: 2026-11-07
- **Status**: active

### AD-015
- **Decision**: Remover o botão de fechar sobreposto (`X`) no topo dos avatares de projeto em `ProjectSidebar.svelte`, padronizando o fechamento via clique com botão direito ou pelo botão vermelho `X` pós-nome no Explorer.
- **Reason**: O botão sobreposto anterior obstruía o clique no avatar e causava fechamentos acidentais de projetos ativos.
- **Trade-off**: O fechamento na activity bar agora ocorre via menu de contexto / botão direito ou na barra de título do Explorer.
- **Scope**: ProjectSidebar.svelte, Sidebar.svelte, ergonomia de projetos.
- **Date**: 2026-11-07
- **Status**: active

### AD-016
- **Decision**: Adotar o tema oficial "Veu MD" (`veumd`) inspirado na paleta Crepúsculo Editorial Obsidian (`#0e0b16`, `#f472b6`, `#c084fc`, `#7c3aed`), definindo-o como tema padrão e utilizando seletor dropdown com comutação automática para "Personalizado".
- **Reason**: Estabelece a identidade visual canônica da marca com zero atrito de configuração manual para usuários que alteram qualquer valor de cor ou layout.
- **Trade-off**: Altera o tema inicial de primeiro uso de `veu` para `veumd`.
- **Scope**: defaultThemes.ts, themeStore.ts, ThemeSettings.svelte.
- **Date**: 2026-11-07
- **Status**: active

### AD-017
- **Decision**: Substituir a emulação CRT de xterm.js pelo Terminal Veu com fluxo sequencial, linha do tempo de blocos de comando/saída formatada com parser ANSI nativo e prompt interativo editável ao final do fluxo com bloqueio de concorrência.
- **Reason**: Atende aos dois princípios centrais do produto (leveza e uso intuitivo) e elimina a rigidez de edição de texto do xterm, prevenindo confusão de comandos concorrentes e entregando leitura editorial limpa sem poluição de códigos ANSI.
- **Trade-off**: Programas de tela cheia baseados em ncurses/TUI (como vim puro ou htop) não são suportados, priorizando desenvolvedores e redatores que executam comandos sequenciais de compilação, testes, git, scripts e IA.
- **Scope**: TerminalPanel.svelte, ansiParser.ts, ergonomia de terminal.
- **Date**: 2026-11-07
- **Status**: active

### AD-018
- **Decision**: Redesenhar a interface do Veu MD com barra lateral esquerda de ponta a ponta (topo ao rodapé), redimensionável dinamicamente (180px a 600px), remoção de logo/título da TopBar, migração das ações de projeto ("Trocar Projeto", Wizard desativado, Lupa) para o cabeçalho do Sidebar e splash screen dark com logo Crepúsculo durante o boot para eliminar tela branca do WebView2.
- **Reason**: Remove ruídos visuais do topo, unifica o contexto de projeto diretamente sobre a árvore de arquivos, permite acomodar caminhos e nomes longos de arquivos através de redimensionamento e elimina o flash branco indesejado na abertura do aplicativo.
- **Trade-off**: A TopBar agora atua estritamente sobre a área do documento/editor central, e o cabeçalho do sidebar se oculta por completo quando recolhido.
- **Scope**: index.html, tauri.conf.json, App.svelte, Sidebar.svelte, ProjectSidebar.svelte, TopBar.svelte.
- **Date**: 2026-11-07
- **Status**: active

### AD-019
- **Decision**: Centralizar contratos e interfaces de comunicação IPC (TypeScript ↔ Rust) sob `src/types/ipc.ts`.
- **Reason**: Assegura tipagem estrita de argumentos e retornos em chamadas `invoke()`, prevenindo incompatibilidade de chaves em tempo de execução e eliminando tipos `any` soltos.
- **Trade-off**: Exige atualização do contrato TypeScript ao alterar ou adicionar comandos no Rust.
- **Scope**: src/types/ipc.ts, src-tauri/src/commands/, frontend stores e componentes.
- **Date**: 2026-11-09
- **Status**: active

### AD-020
- **Decision**: Implementar Ring-Buffer de retenção de blocos históricos na timeline do Terminal Veu com descarte FIFO após 500 blocos.
- **Reason**: Previne vazamento de memória e acúmulo desnecessário de centenas de nós DOM no WebView2 durante sessões longas de desenvolvimento, compilação ou streaming de logs.
- **Trade-off**: Histórico superior a 500 comandos/saídas não é retido indefinidamente em memória da UI.
- **Scope**: terminalStore.ts, TerminalPanel.svelte, gerenciamento de timeline.
- **Date**: 2026-11-09
- **Status**: active

### AD-021
- **Decision**: Estabelecer a adoção progressiva de Runes do Svelte 5 (`$state`, `$derived`) em novos módulos de estado e refatorações, mantendo retrocompatibilidade com stores existentes.
- **Reason**: Alinha o código-fonte ao padrão nativo do Svelte 5, reduzindo boilerplate de subscrição manual e otimizando a granularidade reativa.
- **Trade-off**: Convivência temporária de módulos com stores legados e módulos baseados em Runes durante o período de transição.
- **Scope**: src/stores/, reatividade frontend, Svelte 5.
- **Date**: 2026-11-09
- **Status**: active

### AD-022
- **Decision**: Isolar o timer de auto-save por aba (`Map<string, Timeout>`) e descarregar persistência síncrona na troca de abas e no fechamento.
- **Reason**: Elimina race condition onde alternar abas antes de 1000ms salvava a aba errada e perdia digitação.
- **Trade-off**: Requer gerenciar a limpeza de múltiplos timeouts em `onDestroy`.
- **Scope**: App.svelte, ciclo de vida de abas, auto-save.
- **Date**: 2026-11-09
- **Status**: active

### AD-023
- **Decision**: Preservar o Terminal Veu e o xterm.js simultaneamente no DOM via CSS display (`.hidden`), eliminando desmontagem condicional via `{#if}`.
- **Reason**: Mantém histórico de timeline e evita processos PTY órfãos no Windows ao fechar projetos com xterm selecionado.
- **Trade-off**: Retém contêineres leves no DOM mesmo quando ocultos.
- **Scope**: TerminalPanel.svelte, TerminalVeuPanel.svelte, dual-engine.
- **Date**: 2026-11-09
- **Status**: active

### AD-024
- **Decision**: Implementar ciclo de vida completo de encerramento de PTY no Rust com emissão de `term-exit-{id}` e remoção automática de `state.terminals` ao atingir EOF.
- **Reason**: Impede acúmulo de sessões finalizadas em memória e notifica a interface imediatamente sobre o término do shell.
- **Trade-off**: Exige clonagem do Arc de terminals para a thread de leitura.
- **Scope**: src-tauri/src/commands/pty_cmd.rs, PTY lifecycle.
- **Date**: 2026-11-09
- **Status**: active

### AD-025
- **Decision**: Mapear caminhos relativos de imagem no ProseMirror para o protocolo de assets do Tauri v2 via `convertFileSrc` e `createImageNodeView`.
- **Reason**: Evita erros 404 em documentos Markdown existentes que referenciam assets locais (`./assets/img.png`), preservando a fidelidade WYSIWYG.
- **Trade-off**: Imagens relativas requerem resolução contra o diretório do documento ativo.
- **Scope**: proseMirrorSetup.ts, Editor.svelte, App.svelte.
- **Date**: 2026-11-09
- **Status**: active

### AD-026
- **Decision**: Extração desacoplada de Frontmatter YAML no ciclo de carregamento e reconstituição fiel na persistência em disco.
- **Reason**: Protege documentos com metadados (Jekyll, Hugo, Astro, Obsidian) de terem delimitadores `---` corrompidos ou transformados em linhas divisórias no ProseMirror, preservando a integridade byte-a-byte no disco e a leitura limpa WYSIWYG.
- **Trade-off**: Requer manutenção de metadados em campo dedicado no estado da aba (`TabItem.frontmatter`).
- **Scope**: src/lib/utils/frontmatter.ts, src/lib/components/FrontmatterBanner.svelte, src/App.svelte, src/lib/types.ts.
- **Date**: 2026-11-10
- **Status**: active

### AD-027
- **Decision**: Contador determinístico de tokens na StatusBar e empacotador XML de contexto de projeto (Context Dropper) com coleta seletiva e zero-bloat.
- **Reason**: Permite estimar o consumo de contexto de LLMs (~4 caracteres por token) com custo zero de CPU/memória e sem embutir dicionários Tiktoken volumosos no binário, além de empacotar arquivos/pastas no formato XML canônico reconhecido por todos os modelos de IA.
- **Trade-off**: A contagem de tokens é uma aproximação heurística de alta fidelidade (margem de ±5%) e não uma tokenização BPE exata de um modelo específico.
- **Scope**: src/lib/utils/aiContext.ts, src/lib/components/StatusBar.svelte, src/lib/components/Editor.svelte, src/lib/components/FileTreeNode.svelte, src/App.svelte.
- **Date**: 2026-11-10
- **Status**: active

### AD-028
- **Decision**: Sincronização em nuvem local-first via protocolo aberto WebDAV em segundo plano desacoplado com fila offline-first e proteção de abas ativas.
- **Reason**: Proporciona sincronização de notas e documentos sem servidor proprietário contra Nextcloud/ownCloud/WebDAV, garantindo privacidade total, custo zero de infraestrutura e zero bloqueio de digitação ou salvamento em disco.
- **Trade-off**: Requer configuração de credenciais WebDAV pelo usuário nas configurações do app.
- **Scope**: src/lib/services/cloudSyncService.ts, src/lib/components/CloudSyncModal.svelte, src/lib/components/StatusBar.svelte, src/App.svelte, src-tauri/tauri.conf.json.
- **Date**: 2026-11-10
- **Status**: active

### AD-029
- **Decision**: Resiliência e aceleração do motor xterm.js via WebglAddon, garantia de cursor persistente com `cursorInactiveStyle: 'block'` e eliminação de race conditions no cold start através de inversão de escuta IPC (`listen` antes de `spawn_terminal`) e retries adaptativos de montagem DOM.
- **Reason**: Impede a perda do banner/prompt inicial do PowerShell durante o boot do PTY no Windows ConPTY, elimina o bug de cursor invisível quando o painel perde o foco e garante inicialização imediata ao reabrir o app com o terminal ativo, mesmo antes da resolução de caminhos de pasta.
- **Trade-off**: Requer captura e descarte explícito do addon WebGL com fallback gracioso para DOM caso a GPU/WebView2 perca o contexto.
- **Scope**: src/lib/components/TerminalPanel.svelte, src/types/ipc.ts, scripts/test_architecture_resilience.mjs.
- **Date**: 2026-11-10
- **Status**: active

### AD-030
- **Decision**: Busca textual global no workspace em Rust nativo (`search_in_files`) com exclusão automática de pastas de build/dependências, acionada via `Ctrl + Shift + F` com preview agrupado e navegação direta, acompanhada da expansão de avatares de projeto para as 4 primeiras letras (`ProjectSidebar.svelte`).
- **Reason**: Resolve a limitação de busca restrita a arquivo único ou nomes de arquivos (`Ctrl+P`), permitindo localizar qualquer termo no acervo do workspace em < 100ms sem overhead de banco de dados FTS permanente, além de facilitar a identificação visual imediata de múltiplos projetos na barra lateral.
- **Trade-off**: Varredura direta linha-a-linha no disco sem indexação permanente, otimizada para projetos de até dezenas de milhares de arquivos sem consumo de memória em repouso.
- **Scope**: src-tauri/src/commands/fs_cmd.rs, src/lib/components/GlobalSearchModal.svelte, src/lib/components/ProjectSidebar.svelte, src/App.svelte, scripts/test_workspace_search.mjs.
- **Date**: 2026-11-10
- **Status**: active

### AD-031
- **Decision**: Particionamento do palco central em Split View (vertical/horizontal) com painel primário e secundário desacoplados, alça de redimensionamento (`.split-resizer`) com limites entre 20% e 80%, atalho `Ctrl + \`, botão de alternância na TopBar e auto-save assíncrono independente por aba (`handleSecondaryEditorContentChange`).
- **Reason**: Viabiliza escrita comparativa, tradução simultânea e consulta de anotações técnicas sem exigir a alternância constante de abas e sem quebrar o isolamento de debounce de salvamento em disco.
- **Trade-off**: Exige coordenação reativa da lista de abas para manter consistência caso o mesmo arquivo seja selecionado em ambos os painéis.
- **Scope**: src/App.svelte, src/lib/components/TopBar.svelte, scripts/test_split_view.mjs.
- **Date**: 2026-11-11
- **Status**: active

### AD-032
- **Decision**: Catálogo embutido de templates (Ata de Reunião, Especificação Técnica/PRD, Diário de Bordo, Artigo de Blog) com suporte a templates personalizados na pasta `.templates/` do projeto, interpolação determinística de variáveis dinâmicas (`{{date}}`, `{{time}}`, `{{datetime}}`, `{{title}}`, `{{project}}`), modal flutuante acessível (`TemplateModal.svelte`) e acionamento integrado na barra do Explorer (`Sidebar.svelte`).
- **Reason**: Elimina o atrito inicial de documentos em branco e a digitação repetitiva de estruturas de anotação, garantindo consistência editorial sem introduzir engines de template pesados ou dependências externas (zero-bloat).
- **Trade-off**: Variáveis restritas a substituições diretas sem laços de repetição avançados, perfeitamente alinhadas com a proposta leve do Veu MD.
- **Scope**: src/lib/utils/templateRegistry.ts, src/lib/components/TemplateModal.svelte, src/lib/components/Sidebar.svelte, src/App.svelte, scripts/test_templates.mjs.
- **Date**: 2026-11-11
- **Status**: active

### AD-033
- **Decision**: Marca rica `wiki_link` no ProseMirror com atributos `target` e `alias`, conversão instantânea sem colchetes brutos em digitação via `InputRule` e em notas existentes via `convertWikiLinksInDoc`, navegação direta com `Ctrl + Clique` no editor, criação sob demanda de notas não existentes e scanner nativo de Backlinks no painel de Sumário da barra lateral.
- **Reason**: Habilita a construção de bases de conhecimento interconectadas (Zettelkasten / estilo Obsidian) com fidelidade canônica GFM de disco e sem violação do invariante WYSIWYG de zero poluição de formatação bruta.
- **Trade-off**: O clique requer `Ctrl` para evitar que a navegação desvie o cursor durante a digitação contínua de texto.
- **Scope**: src/lib/editor/proseMirrorSetup.ts, src/lib/components/Editor.svelte, src/lib/utils/backlinkScanner.ts, src/lib/components/Sidebar.svelte, src/App.svelte, scripts/test_wiki_links.mjs.
- **Date**: 2026-11-11
- **Status**: active

### AD-034
- **Decision**: Modo Zen / Foco Sem Distrações com ocultação integral não-destrutiva de barras (`.zen-mode-active` via CSS `display: none`), atalhos globais `F11` e `Ctrl + Shift + Enter`, botão dedicado na `TopBar` e pílula translúcida flutuante no topo com contagem em tempo real de palavras e saída instantânea via `Escape` ou clique.
- **Reason**: Proporciona imersão total e conforto visual para escrita contínua e deep work, sem risco de fechamento acidental de terminais ou recarregamento de abas.
- **Trade-off**: Esconde momentaneamente botões de formatação do topo, incentivando o uso de atalhos e do menu flutuante por seleção.
- **Scope**: src/App.svelte, src/lib/components/TopBar.svelte, scripts/test_zen_mode.mjs.
- **Date**: 2026-11-11
- **Status**: active

### AD-035
- **Decision**: Adotar CodeMirror 6 (`@codemirror/view`, `@codemirror/state`, etc.) dedicado à leitura formatada e com realce sintático de arquivos estruturados (JSON, HTML, TS/JS, CSS) sem regredir ou alterar o motor ProseMirror para Markdown.
- **Reason**: Atende à necessidade de leitura de arquivos de código gerados no workspace com virtualização nativa (+20.000 linhas a 60 FPS), numeração de linhas e cores padrão sem impactar a leveza do app (~150 KB modulares) e mantendo a prioridade do Markdown.
- **Trade-off**: Adiciona pacotes modulares `@codemirror/*` ao package.json (~150 KB tree-shakable).
- **Scope**: package.json, src/lib/components/CodeViewer.svelte, src/App.svelte, scripts/test_code_viewer.mjs.
- **Date**: 2026-11-12
- **Status**: active

### AD-036
- **Decision**: Implementar modo Máquina de Escrever (Typewriter Scrolling) e Foco por Parágrafo (Focus Mode) diretamente na camada de visualização do ProseMirror (`Editor.svelte`) sem dependências externas.
- **Reason**: Proporciona ergonomia de escrita de alta concentração mantendo a linha ativa centralizada verticalmente no viewport (~45%-50%) e atenuando blocos inativos para 0.35 de opacidade com transição CSS suave, com zero impacto na serialização de arquivos Markdown no disco.
- **Trade-off**: Requer cálculo de coordenadas de cursor em tempo real via `coordsAtPos` e padding vertical adaptativo no editor.
- **Scope**: src/lib/components/Editor.svelte, src/lib/components/TopBar.svelte, src/App.svelte, src/app.css, scripts/test_typewriter_and_focus.mjs.
- **Date**: 2026-11-13
- **Status**: active

### AD-037
- **Decision**: Integrar KaTeX (`katex`) com nós `math_inline` e `math_block` no ProseMirror para renderização e edição interativa de fórmulas matemáticas.
- **Reason**: Habilita tipografia matemática de alta precisão em tempo real ocultando delimitadores brutos `$` e `$$` no modo WYSIWYG, mantendo fidelidade absoluta ao formato Markdown padrão GFM em disco.
- **Trade-off**: Adiciona dependência `katex` (<100 KB) e seus estilos CSS ao bundle do frontend.
- **Scope**: package.json, src/lib/editor/proseMirrorSetup.ts, src/lib/editor/mathNodeView.ts, src/lib/components/Editor.svelte, src/lib/components/TopBar.svelte, scripts/test_math_katex.mjs.
- **Date**: 2026-11-13
- **Status**: active

---

### AD-038
- **Decision**: Renderização vetorial SVG de diagramas Mermaid (`mermaid`) com nó atom dedicado `mermaid_block`, alternância instantânea entre visualização gráfica e editor de código com `Ctrl+Enter`, e serialização fiel em disco como ```` ```mermaid ````.
- **Reason**: Permite aos usuários visualizar diagramas de arquitetura, fluxo, sequência e estado diretamente integrados ao documento WYSIWYG, preservando a portabilidade absoluta do Markdown canônico no disco.
- **Trade-off**: Adiciona a biblioteca `mermaid` com renderização assíncrona desacoplada na thread do navegador.
- **Scope**: src/lib/editor/proseMirrorSetup.ts, src/lib/editor/mermaidNodeView.ts, src/lib/components/Editor.svelte, src/lib/components/SlashMenu.svelte, src/app.css, scripts/test_mermaid_diagrams.mjs.
- **Date**: 2026-11-13
- **Status**: active

---

### AD-039
- **Decision**: Resiliência de Cold Start no xterm e camada tripla de aceleração gráfica (WebGL -> Canvas -> DOM) com `@xterm/addon-web-links`, `@xterm/addon-canvas`, inicialização síncrona de `terminalOpen` no `App.svelte` e retries adaptativos de estabilização de layout com `term.refresh()`.
- **Reason**: Corrige a falha em que reabrir o app com o terminal ativo gerava tela congelada/em branco por tentativa de medição de fontes em container com dimensões zero, além de habilitar links HTTP/HTTPS clicáveis no terminal e fallback instantâneo de renderização caso a GPU sofra perda de contexto.
- **Trade-off**: Adiciona `@xterm/addon-canvas` e `@xterm/addon-web-links` como dependências leves oficiais do xterm.
- **Scope**: src/App.svelte, src/lib/components/TerminalPanel.svelte, package.json, scripts/test_architecture_resilience.mjs.
- **Date**: 2026-11-13
- **Status**: active, superseded in part by AD-044 (inicialização de `terminalOpen`)

---

### AD-040
- **Decision**: Experiência nativa de Chat IA com Hero Card de metadados, streaming higienizado em tempo real via `stripAnsi`, renderização Markdown com blocos de código estilo IDE (cópia e inserção no documento) e gavetas retráteis de raciocínio (`<thinking>`).
- **Reason**: Proporciona uma experiência moderna e fluida equivalente aos SDKs oficiais de LLMs locais (`agy`, `claude`, `muse`), aproveitando o PTY existente sem sequestrar comandos de terminal e enriquecendo a leitura editorial no Markdown.
- **Trade-off**: Requer segmentação em blocos de texto e código durante o streaming para atualizar a interface reativamente.
- **Scope**: (removed by terminal-ux-and-legacy-cleanup; was chat IA panels + tool probing).
- **Date**: 2026-11-13
- **Status**: superseded by terminal-ux-and-legacy-cleanup

---

### AD-041
- **Decision**: Inserção rica WYSIWYG de respostas de IA via `veuMarkdownParser.parse` com `replaceSelection(slice)`, transporte resiliente de prompts grandes (> 4000 caracteres) via stdin no Win32 ConPTY, continuidade multi-turno no `aiChatStore` para CLIs sem persistência por flag, 4 chips de ação rápida editorial no empty state e renderização visual direta de diagramas Mermaid (`mermaid.render`) e fórmulas LaTeX (`katex.renderToString`) no `AiMessageRenderer.svelte`.
- **Reason**: Elimina marcações Markdown brutas no corpo do texto ProseMirror (invariante do AGENTS.md), protege contra estouro de argumentos no Win32 `CreateProcessW` / `cmd.exe`, restaura contexto em diálogos contínuos com Claude/Gemini/Muse e oferece prévia gráfica e valor editorial imediato ao escritor.
- **Trade-off**: Requer inicialização assíncrona sob demanda do engine Mermaid e compilação de fórmulas KaTeX no card de mensagens da IA.
- **Scope**: (removed by terminal-ux-and-legacy-cleanup; was chat store + commands + panels).
- **Date**: 2026-11-18
- **Status**: superseded by terminal-ux-and-legacy-cleanup

---

### AD-042
- **Decision**: Sempre gerar arquivo dedicado de backlog (`BL-XXX-*.md`) em `.specs/backlog/` para quaisquer pendências, erros residuais ou bloqueios identificados fora do escopo da tarefa atual.
- **Reason**: Evita que falhas não-bloqueantes (como working tree sujo herdado de ciclos anteriores ou débitos técnicos descobertos durante `validate_verification.py`) sejam esquecidas apenas no histórico do chat.
- **Trade-off**: Adiciona um arquivo Markdown pequeno por pendência identificada, mantendo rastreabilidade contínua no backlog.
- **Scope**: .specs/backlog/BL-*.md, .specs/STATE.md.
- **Date**: 2026-11-23
- **Status**: active

---

### AD-043
- **Decision**: Suspender sessões ociosas do terminal do projeto ativo ao ocultar o painel (modo lazy): descarta frontend xterm + PTY das ociosas, preserva sessões com comando em execução e de outros projetos, recria ao reabrir; scrollback limitado a 500 linhas por aba.
- **Reason**: Devolve memória (xterm + WebGL + ConPTY por projeto) sem interromper trabalho em curso; descarte centralizado em `disposeTabResources` elimina vazamento de listeners e chaves de estado.
- **Trade-off**: Shell ocioso perde cwd/histórico ao fechar o painel; sessão recriada parte do zero. Modo Zen (CSS-only) não suspende. Botão Lazy oferece opt-out com padrão ligado.
- **Scope**: TerminalPanel.svelte, scripts/test_terminal_lazy_suspend.mjs, .specs/features/terminal-lazy-suspend/.
- **Date**: 2026-12-13
- **Status**: active, superseded in part by AD-045 (recorte por projeto e detecção de sessão parada)

---

### AD-044
- **Decision**: O Veu inicia com o terminal fechado em todos os projetos; o módulo do terminal só é carregado na primeira abertura e, depois disso, nunca é desmontado. Substitui, de AD-039, apenas a inicialização de `terminalOpen` a partir do armazenamento.
- **Reason**: O terminal reaberto no boot levava a memória de ~100 MB para 151–159 MB (medição de 2026-12-21).
- **Trade-off**: Quem deixava o terminal aberto precisa abri-lo com um clique.
- **Scope**: App.svelte, projectStore.ts, TerminalPanel.svelte.
- **Date**: 2026-12-30
- **Status**: active

---

### AD-045
- **Decision**: Ao ocultar o terminal, o modo Lazy encerra as sessões confirmadas como paradas de todos os projetos abertos; sessão que não se consegue confirmar como parada é preservada. Substitui, de AD-043, o recorte "só o projeto ativo" e a detecção por regex de prompt.
- **Reason**: Pedido do usuário de consumir memória só com o terminal aberto (resposta Q3, "aprovado", 2026-12-30), e a regex encerrava comandos em execução.
- **Trade-off**: Sessão parada de outro projeto perde pasta atual e histórico; `cmd` e `bash` nunca são suspensos.
- **Scope**: TerminalPanel.svelte, shellState.ts, pty_cmd.rs.
- **Date**: 2026-12-30
- **Status**: active

---

## Testing

Como este repo testa (linhas `Run`/`Build` em `tasks.md` rodam via Git Bash — sintaxe POSIX):

- `npm test` — suíte estática completa (`node scripts/run_all_tests.mjs`, assertions sobre `src/` + runtime via `vite ssrLoadModule`)
- `npm run check` — `svelte-check` (0 erros exigido)
- `"$USERPROFILE/.cargo/bin/cargo.exe" test --manifest-path src-tauri/Cargo.toml` — testes Rust
- `"$USERPROFILE/.cargo/bin/cargo.exe" clippy --manifest-path src-tauri/Cargo.toml` — lint Rust
- `npx playwright test` — E2E em navegador real (após mudança em contratos de UI, lazy-loading ou assinaturas)

## Handoff

- **Feature**: codebase-cleanup-101 (S1–S10 commitados)
- **Phase / Task**: Execute — S10 converter+node-view merges; suite 24/24, e2e 7/7, svelte-check 0/0
- **Completed**:
  - S1: plugins shell/fs removidos (JS + grants + Rust), serde/dirs/uuid removidos, tool_path e campos mortos deletados, suíte test_cleanup_101 criada
  - S2: veu-logo.png deletado (icon.png virou fonte), 2 suítes IA deletadas, AD-040/041 superseded, dirs vazios removidos, 1.0.1 nos manifestos
  - S3: handlers/props mortos removidos, símbolos internos desexportados, imports Editor limpos, cadeia GhostDiff + IpcError removidos
  - S4: CSS morto removido, KaTeX CSS lazy, fontes via injeção runtime, katex deduplicado (0.18 única)
  - S5: TerminalPanel dynamic-import (entry 1.3MB→202KB máx), dagre fixado (fim do fetch elk 1.5MB), vendor chunk separado
  - S6: autosave via helpers do store (Map local shadow removido), katex versionado, alt/title frescos, copy sem execCommand, debounce documentado; ARC-01 e FEAT-03 reapontados com aprovação
  - S7: serialize debounced 150ms + flush (saveTab/selectTab/destroy), task decos em plugin-state com map, seleção O(1), índices em search/tree/backlinks
  - S8: sort cached-key, busca fundida com early-exit, prefixo git sem spawn, kill try_lock, shell OnceLock, tabela base64 const; rust 16/16
  - S9: editorCommands + fileIcon novos, 5 shells no VeuModal (modo shell, Escape capture); 3 reapontes aprovados; tab js/ts agora com cor (bug lower/ext)
  - S10: nodeViewBase novo (registry/accept/commit), tabela render único, reverse-apply único, regex wiki/math únicos, paste scan único; 4 reapontes aprovados
  - image.png sumiu do disco entre S1 e S2 sem comando meu que o mirasse (fim previsto e aprovado em Q3; S13 apenas afirma ausência)
- **In-progress**: S11 Small dedupes (próximo)
- **Next step**: Retomar em S11 com `validate_tasks.py codebase-cleanup-101 --execute`
- **Blockers**: none
- **Uncommitted files**: none
- **Branch**: master

