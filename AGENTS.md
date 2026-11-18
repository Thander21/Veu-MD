# AGENTS.md — Veu MD Workspace Guidelines & Agent Harness

Este documento define as regras operacionais, invariantes arquiteturais, diretrizes de compilação e convenções para agentes de IA atuando no repositório **Veu MD**.

---

## 1. Visão Geral do Produto e Invariantes de UX

O **Veu MD** é um editor de Markdown e texto puro focado em alta velocidade, leveza e experiência visual limpa.

* **Edição 100% WYSIWYG Estilo Word:**

  * O editor ProseMirror **NUNCA** deve exibir caracteres brutos de formatação Markdown (`#`, `**`, `*`, `>`, \`\`\`\`) no corpo do texto durante leitura ou digitação.

  * A experiência visual deve ser fluida e direta, idêntica a processadores de texto ricos (Word/Pages).

* **Terminal Veu & xterm — Convivência Dual-Engine (xterm Padrão):**

  * O terminal adota o **`@xterm/xterm` (v5.5.0)** como motor padrão de produção, garantindo compatibilidade integral com CLIs interativos (`agy`, `muse`), modo raw, PSReadLine e seleção nativa. O **Terminal Veu (VeuLab)** com fluxo sequencial editorial em blocos permanece em modo de convivência dual-engine acessível via alternador na UI.

  * **Controle Total & Não-Interceptação de CLIs**: O terminal **NUNCA** deve interceptar, sequestrar ou redirecionar comandos de terminal (como `agy`, `claude`, `muse`, scripts ou subcomandos como `agy --add`) para gavetas de chat. O usuário possui controle total do PTY com streaming e parada via `Ctrl+C`.

  * **Normalização de ConPTY no Windows**: Retornos de carro (`\r`) e sequências de controle de cursor no VeuLab devem ser processados via `resolveCarriageReturns` para evitar texto sobreposto e ecos duplicados de comandos.

  * **Configuração do xterm para Windows ConPTY**:

    * O parâmetro `convertEol: false` é **estritamente obrigatório** ao usar ConPTY (`portable-pty`). ConPTY já gerencia quebras CRLF; ativar `convertEol: true` corrompe o cálculo de coordenadas de cursor em CLIs como `agy` e `muse`.

    * Declarar `windowsPty: { backend: 'conpty', buildNumber: 22000 }`, `cursorBlink: true` e `cursorStyle: 'block'`.

    * **Sincronização Imediata de Dimensões**: Imediatamente após invocar `spawnTerminalIpc`, o frontend deve emitir `resizeTerminalIpc(id, term.cols, term.rows)`, impedindo que o ConPTY permaneça preso no grid fallback de 80×24.

    * **Inversão de Escuta IPC para Evitar Perda de Cold Start**: O listener IPC `listen('term-output-${id}')` **DEVE** ser obrigatoriamente registrado no frontend *antes* de invocar `spawnTerminalIpc`, garantindo que os bytes iniciais do banner e do prompt do shell emitidos pelo ConPTY não sejam descartados em inicializações rápidas.

    * **Visibilidade Contínua do Cursor xterm**: Declarar `cursorInactiveStyle: 'block'`, `cursorBlink: true`, `cursorStyle: 'block'` e a sobreposição CSS `:global(.xterm .xterm-cursor-layer) { z-index: 3 !important; }`, impedindo que o cursor se torne invisível quando o painel perde o foco para o editor de texto.

    * **Resiliência WebGL e Fallback DOM**: Ao utilizar `@xterm/addon-webgl`, registrar listener de `onContextLoss` com descarte gracioso para fallback automático ao renderizador DOM, impedindo que quedas de contexto na GPU congelem o terminal.

  * **Cold Start Imediato**: A inicialização do shell e seu banner inicial nunca devem ser descartados quando a lista de blocos estiver vazia; ao abrir o painel, a sessão deve estar pronta e o prompt imediatamente focado.

  * O prompt de entrada é interativo e editável com seleção nativa por mouse, navegação por histórico com setas (`ArrowUp`/`ArrowDown`) e clique livre para mover o cursor, posicionado ao final da linha do tempo quando a sessão está ociosa.

  * Durante a execução de um comando, a interface exibe streaming contínuo da saída com status, botão **Parar (`Ctrl+C`)** e ação de escape para liberar o prompt caso o processo silencie sem retorno padronizado.

  * **Eliminação de Processos Zumbis (Win32 ConPTY)**: Toda sessão `TerminalSession` no Rust deve reter o handle do processo filho (`child`). Ao invocar `kill_terminal` (fechamento explícito de projeto), o processo deve ser encerrado com `child.kill()`, impedindo processos órfãos consumindo CPU e memória no Windows.

  * **Convivência Dual-Engine sem Desmontagem DOM**:

    * O alternador de motores de terminal (`terminalEngine`: 'veu' vs 'xterm') **NUNCA** deve desmontar componentes através de blocos condicionais como `{#if terminalEngine === 'veu'}`.

    * Ambos os motores devem permanecer montados simultaneamente no DOM, alternados estritamente via classes CSS de visibilidade (`.hidden` / `display: none`), preservando histórico, timelines e garantindo que `closeProjectTerminals` localize as referências para encerrar PTYs no backend.

  * **Ciclo de Vida de Encerramento Natural do PTY**:

    * Ao receber EOF na leitura contínua (ex: comando `exit` digitado pelo usuário ou término de script), a thread Rust no `pty_cmd.rs` deve remover a sessão de `AppState.terminals` e emitir o evento `term-exit-{termId}` com o exit code, liberando a memória do backend e desarmando o streaming no frontend.

* **Barra Lateral Direita Acoplada do Chat IA vs Gaveta Fixa de Temas:**

  * O **Chat IA (`AiAssistantPanel`)** atua como uma barra lateral direita acoplada (`position: relative; height: 100%; flex-shrink: 0;`) inserida diretamente no fluxo de `.workspace` ao lado de `.center-stage`. Isso assegura que o palco central e o editor ProseMirror contraiam proporcionalmente quando o chat estiver aberto, impedindo terminantemente que o chat flutue ou sobreponha o texto do documento em edição. Possui alça interativa de redimensionamento (`.sidebar-resize-handle`) e cabeçalho alinhado a 44px com a `TopBar`.

  * Painéis de configuração rápida e transitória como **`ThemeSettings`** permanecem como gavetas fixas flutuantes (`position: fixed; right: 0; top: 44px; bottom: 24px; z-index: 40;`), pois são diálogos de ajuste estético pontual e não barras laterais de trabalho contínuo.

* **Anti-Loop Reativo em Svelte 5:**

  * **NUNCA** altere propriedades diretas de nós DOM capturados por `bind:this` (ex: `inputEl.style.height = ...`) dentro de blocos reativos `$:` ou `$effect`.

  * Isso dispara `mutate()` recursivamente a cada microtask no Svelte 5 e congela a thread da UI a 100% de CPU. Use sentinelas pontuais de transição de estado (`let prevVisible = false; $: if (visible && !prevVisible) ...`) desacopladas com `setTimeout(..., 60)` e estilize tamanhos padrão via CSS (`min-height`).

  * Tags `<svelte:window>` devem permanecer obrigatoriamente no nível superior do markup, nunca aninhadas em blocos condicionais como `{#if}`.

  * **Evitar Closures em Buscas de Árvore (Type Narrowing)**: Em funções de busca recursiva de nós em `FileNode[]`, adote varredura iterativa com fila (`const queue = [...nodes]; while (queue.length > 0) ...`) com retorno tipado explícito (`FileNode | null`) em vez de mutar variáveis externas dentro de closures, prevenindo erros de type narrowing do compilador TypeScript (`Property does not exist on type 'never'`).

  * **Ocultação Não-Destrutiva do Modo Zen**: A ativação do Modo Zen (`zenMode = true`) deve ocultar as barras de projetos, arquivos, abas, ferramentas e status estritamente via classe CSS `.zen-mode-active` (`display: none !important`), preservando todas as instâncias PTY e estados em memória sem desmontagem de nós DOM.

* **Persistência e Continuidade do Terminal Multi-Projeto:**

  * **NUNCA** destrua o `<TerminalPanel>` usando blocos de re-renderização reativa como `{#key currentFolderPath}` ou `{#if visible}` ao recolher o painel.

  * **Containers DOM Montados Continuamente (`allTabs`)**: A renderização dos containers de terminal (`.term-wrapper`) **NUNCA** deve iterar apenas sobre o subconjunto do projeto ativo (`{#each currentTabs ...}`). Os wrappers de todos os projetos devem permanecer permanentemente montados no DOM (`{#each allTabs as t (t.id)}`), alternados exclusivamente via classe CSS `.hidden` (`display: none`). O desmonte de um nó DOM desconecta permanentemente a instância do `xterm`, tornando o terminal em branco e congelado ao alternar de volta ao projeto.

  * O painel deve ser ocultado estritamente via classe CSS `.hidden` (`display: none`), preservando compilações, servidores locais e histórico de comandos em background ao alternar entre abas ou recolher com `Ctrl + '`.

  * O comando `kill_terminal` no backend Rust só deve ser disparado quando a aba do projeto for **explicitamente fechada** pelo usuário (`closeProject`), nunca durante troca de foco ou minimização.

* **Visibilidade do Cursor e Alinhamento em Autocomplete/Ghost Text:**

  * Em prompts com overlay de sugestões preditivas (ghost text), o elemento de entrada (`textarea`/`input`) deve possuir empilhamento superior (`position: relative; z-index: 2; caret-color: var(--veu-h1-color, #cba6f7)`), e o overlay deve possuir `z-index: 1`.

  * A métrica de `line-height` deve ser estritamente idêntica entre o input e o ghost overlay (ex: `20px`), evitando que o cursor de digitação fique desalinhado ou oculto atrás da camada de sugestão.

* **Sincronização Atômica de Workspace e Debounce de Storage:**

  * Na alternância de projetos (`switchToProject`), o carregamento assíncrono de arquivos deve ser protegido por uma sentinela atômica (`isSwitchingProject`), impedindo que microtasks de I/O disparem blocos reativos que sobrescrevam abas do projeto de destino com dados defasados.

  * A serialização e salvamento em `localStorage` durante digitação no editor deve conter debounce de 500ms, evitando I/O síncrono bloqueante a cada caractere digitado.

  * Listeners IPC registrados em `onMount` (ex: `listen('file-changed-externally')`) devem armazenar o handle de `unlisten` e executá-lo obrigatoriamente no `onDestroy`.

* **Segurança Operacional, CSP e Sanitização de Caminhos:**

  * A Content Security Policy (CSP) em `tauri.conf.json` deve permitir estritamente recursos locais (`'self'`, `asset:`, `asset.localhost`), com permissão explícita para Google Fonts (`https://fonts.googleapis.com`, `https://fonts.gstatic.com`) e imagens remotas em Markdown (`https:`, `blob:`).

  * Comandos Rust de escrita (`save_image_asset`, `save_custom_theme`) devem aplicar extração estrita de nome base (`Path::file_name()`) e validação alfanumérica, neutralizando vulnerabilidades de *Path Traversal* (`../../`).

* **Anti-Bloat & Filtro Inegociável de Leveza:**

  * O footprint do app deve permanecer em \~5 MB a repouso com cold start < 300 ms.

  * É estritamente proibido embutir runtimes pesados (Node.js/npm no host, modelos de IA embutidos como Whisper de 500MB, ou WebViews secundárias para login).

  * **Formatador de Código Embutido Leve (Zero-Bloat)**: A formatação de linguagens estruturadas (JSON, HTML, JS/TS/CSS, Markdown) é provida por formatadores puros em TypeScript (`codeFormatter.ts`), sem dependências pesadas externas (Prettier, Biome, Dprint) para preservar a integridade do binário leve.

* **Fidelidade no Disco (.md Puro Padrão GFM):**

  * O documento em memória é serializado para Markdown padrão GitHub Flavored Markdown (GFM) com fidelidade total (tabelas, checklists, citações, código, imagens).

  * Qualquer outro editor de texto ou visualizador de repositório deve ler o arquivo normalmente com todas as tags canônicas.

* **Abertura e Foco de Arquivos:**

  * Na árvore lateral (Explorer), apenas arquivos com extensão `.md` e `.txt` são abertos para edição no editor ProseMirror.

  * Arquivos de imagens (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.bmp`, `.ico`) e vetores (`.svg`) são abertos como abas ativas dedicadas no componente `ImageViewer`.

  * Demais arquivos podem ser navegados ou gerenciados no Explorer, mas não abertos para edição direta de texto.

* **Visualização de Imagens e Vetores SVG (Dual-Mode):**

  * O componente `ImageViewer` deve prover visualização gráfica centrada com controles de zoom e pan.

  * Para arquivos SVG, a barra de ferramentas deve oferecer alternância fluida entre visualização gráfica renderizada e inspeção/cópia do código-fonte XML nativo.

* **Padronização do Ícone Canônico de Markdown (.md):**

  * Todos os nós de arquivos Markdown (`.md`, `.markdown`) na árvore lateral (`FileTreeNode`), na barra lateral (`Sidebar`) e na barra de abas (`TabBar`) **DEVEM** renderizar o componente canônico `VeuMdIcon`.

  * O ícone segue a estética oficial do *Material Icon Theme* do VS Code (fundo roxo `#ab47bc` com cantos arredondados e os glifos brancos `M` e `↓`). É estritamente proibido substituir este ícone por logotipos com a letra "V" de Veu ou ícones genéricos de texto puro.

* **Comportamento e Retração da Gaveta do Chat IA:**

  * Ao abrir a gaveta lateral do Chat IA (`AiAssistantPanel`), o botão disparador externo na barra superior (`TopBar`) **DEVE** ser ocultado (`{#if !aiAssistantOpen}`).

  * O ícone do assistente posicionado no canto superior esquerdo do cabeçalho da gaveta atua obrigatoriamente como ação direta de retração (`on:click={onClose}`), permitindo recolher a gaveta sem depender unicamente do botão `X`.

* **Persistência de Sessão de Chat IA Multi-Projeto & Terminal Duplo (Monitor vs Avulso):**

  * **Persistência e Continuidade em Background**: O estado de execução e histórico de conversas do Chat IA é desacoplado da vida do componente através de `aiChatStore.ts`. Ao mudar de projeto na árvore lateral ou fechar a barra do chat, as requisições ativas (`run_ai_prompt`) **NUNCA** devem ser canceladas ou ter seus buffers zerados; a geração continua em background e é re-exibida instantaneamente ao retornar ao projeto de origem.

  * **Segregação de Terminais para IA**: O Chat IA provê dois fluxos distintos de terminal:
    1. **"Terminal Avulso"**: Inicializa uma aba interativa padrão do PTY com o CLI selecionado (`agy`, `claude`, etc.) para uso manual, independente e livre do usuário.
    2. **"Acompanhar no Terminal" (Monitor IA)**: Abre a aba dedicada `Monitor IA (${cliTool})` no xterm, espelhando em tempo real tudo o que é enviado e recebido pelo Chat IA (prompts, tool calls, logs, saídas stdout/stderr e status).
    3. **Terminal Externo**: Suporte à abertura opcional de janela externa no Windows Terminal / PowerShell via `open_external_terminal`.

* **Foco Editorial da Tela Inicial do Chat IA:**

  * O estado vazio (`messages.length === 0`) do Chat IA deve exibir exclusivamente o cabeçalho editorial de boas-vindas e os chips de ação rápida focados na assistência à escrita (*Revisar clareza e estilo*, *Resumo em 3 tópicos*, *Estruturar novos tópicos*, *Introdução envolvente*).

  * **NUNCA** insira cards intrusivos de execução de linha de comando ("Iniciar Normal" ou "Permissão Total") na tela inicial de chat; tais ações pertencem exclusivamente ao `TerminalPanel` ou às visões de Wizard/Configurações (`AiSettingsView`).

* **Performance de Temas via GPU:**

  * Todas as cores de elementos semânticos (H1..H6, negrito, itálico, citações, inline code, blocos de código, tabelas, links) e espaçamentos são aplicados estritamente via CSS Custom Properties no `:root`.

  * A troca de tema ocorre sem recálculo de árvore DOM no JavaScript (custo zero de CPU / re-render pela GPU).

  * O tema canônico de primeiro uso é **"Veu MD (Oficial)"** (`veumd`) com a paleta Catppuccin Mocha (`#11111b`, `#181825`, `#1e1e2e`, `#cba6f7`, `#f5c2e7`) e tipografia Roboto.

  * O tema legado **"Veu Crepúsculo"** (`veu`) permanece disponível para os usuários que apreciam a estética crepúsculo obsidian original.

  * O drawer de temas deve disponibilizar seleção via Dropdown; qualquer ajuste manual feito pelo usuário em cores, medidas ou fontes deve comutar automaticamente o seletor para **"Personalizado"** (`custom`).

* **Ergonomia e Invariantes da Barra de Projetos:**

  * **NUNCA** sobreponha botões flutuantes de fechar (`X`) no topo dos avatares de projetos na barra de atividades, evitando cliques acidentais e poluição visual.

  * Os avatares de projeto na barra de atividades devem exibir as **4 primeiras letras** em maiúsculas (`clean.slice(0, 4).toUpperCase()`) em fonte mono compacta (9.5px), facilitando a identificação imediata entre múltiplos projetos abertos com prefixos similares.

  * A ação de fechar projeto deve ter destaque visual em vermelho vivo (`#ef4444`), localizada após o nome da pasta no cabeçalho do Explorer ou acionada via clique com botão direito no avatar.

* **Segregação Semântica da Barra Superior (TopBar) e Zero Duplicidades:**

  * As ações que operam diretamente sobre o documento em edição (*Salvar*, *Exportar PDF/Imprimir*, *Copiar HTML*) pertencem ao grupo de formatação do editor ProseMirror, posicionadas ao final após *Desfazer/Refazer*.

  * O grupo esquerdo da TopBar reserva-se a ações de contexto (*Alternar Barra Lateral*, *Abrir/Trocar Pasta*, *Assistente IA Wizard* e *Localizador Rápido Ctrl+P*).

  * Ações de criação de arquivos e pastas pertencem exclusivamente à barra de ferramentas do Explorer, evitando duplicações desnecessárias no topo.

  * O terminal integrado possui seus pontos de acesso canônicos no topo direito e na barra de status; nunca o duplique dentro da barra de ferramentas do Explorer.

* **Isolamento de Auto-Save por Aba e Flush de Ciclo de Vida**:

  * **NUNCA** utilize timers escalares globais únicos para o auto-save de múltiplos documentos.

  * O auto-save deve gerenciar timers isolados por aba (`Map<string, Timeout>`).

  * Na comutação de abas (`handleSelectTab`), no fechamento de aba (`closeTab`), na criação de novos arquivos ou na troca de projetos (`switchToProject`), qualquer aba com alterações pendentes (`isDirty === true`) **DEVE** descarregar seu salvamento imediatamente no disco antes de atualizar o ponteiro ativo, eliminando race conditions de perda de digitação.

* **Resolução de Assets e Imagens Locais no ProseMirror**:

  * Caminhos relativos de imagens em Markdown (ex: `![diagrama](./assets/img.png)`) **DEVEM** ser mapeados para o protocolo nativo de assets do Tauri v2 (`convertFileSrc`) através de um `nodeView` customizado no ProseMirror.

  * O WebView2 não consegue resolver caminhos relativos contra o disco local por operar sob a origem web (`http://127.0.0.1:1420` ou `asset.localhost`), gerando erro 404 se não houver a conversão.

  * Imagens coladas (`Ctrl + V`) devem ser salvas como arquivos binários na pasta `./assets/` e referenciadas no documento por caminho relativo limpo, **NUNCA** gravando payloads brutos de base64 no `.md` do disco.

* **Smart Paste de Marcas Inline**:

  * O interceptador `handleSmartPaste` deve detectar tanto blocos (`#`, `>`, `-`, `|`, \`\`\`\`) quanto marcações inline (`**`, `*`, `~~`, `` ` ``, \`[texto](link)\`).

  * Colagens que contenham essas marcas devem ser convertidas diretamente em nós e marks ricos do ProseMirror, impedindo terminantemente que asteriscos ou crases literais sejam inseridos na visualização WYSIWYG.

* **Invariante de Wiki-Links sem Colchetes Brutos**:

  * O padrão de notas vinculadas [[nota]] ou [[nota|alias]] deve ser convertido imediatamente na marca rica `wiki_link` em tempo de digitação via `InputRule` e durante o parse de arquivos carregados do disco via `convertWikiLinksInDoc`.

  * Os colchetes literais `[[` e `]]` **NUNCA** devem permanecer visíveis no corpo do documento durante a edição WYSIWYG, exibindo texto formatado com estilização clicável (`Ctrl + Clique` para abrir ou criar a nota vinculada).

* **Ergonomia e Acessibilidade em Diálogos e Modais Svelte:**

  * Componentes de modal contendo `role="dialog"` **DEVEM** declarar explicitamente `tabindex="-1"`.

  * O contêiner de backdrop com evento `on:click` deve incluir handler de teclado para escape (`on:keydown={(e) => e.key === 'Escape' && onClose()}`).

  * Para fechar o modal ao clicar fora, use a verificação `if (e.target === e.currentTarget) onClose();` no backdrop em vez de `on:click|stopPropagation` no contêiner interno (o que gera advertência de elemento não-interativo sem listener de teclado no `svelte-check`).

* **Resolução de Layout e Visibilidade do CodeMirror 6 (Arquivos de Código e Texto):**

  * O visualizador de código (`CodeViewer.svelte`) para arquivos estruturados não-markdown (`.html`, `.json`, `.ts`, `.rs`, `.css`, `.py`, `.yaml`) **DEVE** declarar regras estritas de flexbox em `:global(.codemirror-mount-area .cm-scroller)` com `display: flex !important; flex-direction: row !important; align-items: flex-start !important;`.

  * No WebView2 do Tauri, o carregamento dinâmico de estilos por `StyleModule.mount` pode falhar em aplicar o layout horizontal inicial. Sem essas declarações CSS estritas, `.cm-gutters` e `.cm-content` empilham-se verticalmente como blocos comuns (`display: block`), jogando o corpo do código para fora da área visível (`overflow: hidden`).

* **Resiliência de Boot do Terminal Multi-Projeto (Cold Start sem Telas Vazias):**

  * O `<TerminalPanel>` deve orquestrar a inicialização de sessões do projeto ativo através de uma rotina atômica dedicada (`ensureSessionForActiveProject`), disparada no ciclo de vida (`onMount`), na comutação de projetos (`effectiveProjectId`) e na restauração de visibilidade (`visible`).

  * Nunca confie unicamente em blocos reativos dependentes de estruturas mutáveis não-reativas (como `Set`), o que pode deixar a gaveta do terminal aberta com a barra de abas vazia e o painel sem prompt.

* **Sincronização Tripla de Versão de Release:**

  * Versões do aplicativo devem permanecer rigorosamente sincronizadas em 3 manifestos: `package.json`, `src-tauri/tauri.conf.json` e `src-tauri/Cargo.toml`.

  * Utilize sempre `npm run set-version <versão>` para atualizar os três arquivos atomicamente. O rodapé consome a versão do `package.json` através do módulo dinâmico `src/version.ts`.

---

## 2. Arquitetura e Stack Tecnológica

| Camada | Tecnologia | Papel |
| --- | --- | --- |
| **Frontend UI** | **Svelte 5 + TypeScript + Vite** | Interface cirúrgica reativa, sistema de abas, explorer e painéis com zero Virtual DOM |
| **Editor Core** | **ProseMirror Core Puro** | Schema customizado, serializador bidirecional Markdown GFM, menus flutuantes e inline |
| **Terminal** | **Terminal Veu + portable-pty Rust** | Terminal sequencial, editorial e leve contextualizado na pasta ativa |
| **Desktop / Core** | **Tauri v2 + Rust 2021** | IPC seguro, manipulação de arquivos, PTY nativo (`portable-pty`), watcher (`notify`) |
| **Mobile** | **Tauri v2 Mobile (Android)** | Wrapper nativo mobile para Android via NDK/Gradle |

### 2.1. Modularização do Backend Rust (`src-tauri/src/`)

A arquitetura do backend é rigorosamente segregada por domínios de responsabilidade:

* **`commands/`**: Handlers IPC invocados pelo frontend via `invoke()`:

  * `fs_cmd.rs`: Operações seguras de sistema de arquivos (leitura de árvore de diretórios, leitura/escrita de arquivos, salvamento de imagens e verificação de existência).

  * `pty_cmd.rs`: Gestão de sessões de terminal interativo (`portable-pty`), spawn de PTY, redimensionamento de janela, escrita de dados no stdin e encerramento sem processos zumbis (`kill_terminal`).

  * `ai_cmd.rs`: Execução segura e streaming contínuo de ferramentas CLI de IA locais (`claude`, `muse`, scripts).

  * `theme_cmd.rs`: Persistência atômica de temas personalizados no diretório de dados do usuário.

  * `watcher_cmd.rs`: Monitoramento reativo de alterações em disco via `notify`, com debounce para evitar notificações concorrentes redundantes.

* **`utils/`**: Utilitários puros e auxiliares de baixo nível:

  * `tool_path.rs`: Resolução agnóstica de executáveis e ferramentas CLI no PATH do sistema operacional Windows/macOS/Linux.

  * `base64.rs`: Codificação e decodificação eficiente de payloads binários sem overhead de crates pesadas.

* **`state.rs`**: Estruturas de estado global compartilhado injetadas no runtime do Tauri via `tauri::State` (ex: `TerminalState` protegendo instâncias ativas com `Mutex<HashMap<String, TerminalSession>>`).

* **`lib.rs`**: Ponto central de inicialização do Tauri v2, registro de plugins oficiais e montagem de comandos IPC (`generate_handler!`).

* **`main.rs`**: Ponto de entrada canônico que delega diretamente a execução para `lib::run()`.

---

## 3. Modelo de Permissões e Segurança (Tauri v2 Capabilities)

O Tauri v2 adota o modelo de segurança declarativa baseado em **Capabilities** e **Listas de Controle de Acesso (ACL)**:

* **Declaração Central de Capabilities (`src-tauri/capabilities/default.json`)**:

  * Define as permissões estritas concedidas à janela principal (`main`).

  * Plugins ativos:

    * `core:default`: Ciclo de vida básico e infraestrutura IPC de eventos.

    * `shell:default`: Acesso controlado ao subsistema de execução de subprocessos.

    * `fs:default`: Operações de I/O em arquivos com escopos delimitados.

    * `dialog:default`: Caixas de diálogo nativas do sistema operacional (abrir pasta/arquivo).

* **Validação Estrita em Build (`tauri-build`)**:

  * O crate `tauri-build` em tempo de compilação gera os schemas em `src-tauri/gen/schemas/` e valida todas as permissões declaradas contra os manifests de ACL.

  * Qualquer referência a permissão inexistente ou incompatível bloqueia o build imediatamente antes da compilação do Rust.

* **Invariantes de Segurança do IPC**:

  * **Sanitização de Caminhos & Anti-Traversal**: Comandos Rust que gravam arquivos (`save_image_asset`, `save_custom_theme`) aplicam extração canônica de nome base (`Path::file_name()`) e validações estritas, rejeitando qualquer padrão de evasão de diretório (`..`, `/`, `\`).

  * **Content Security Policy (CSP)**: Configurada em `tauri.conf.json` para bloquear fontes externas não autorizadas, restringindo a origens locais (`'self'`, `asset:`), Google Fonts e imagens remotas em Markdown via `https:`.

  * **Conectividade CSP para Protocolos de Nuvem Desacoplados**: A diretiva `connect-src` na CSP em `tauri.conf.json` deve incluir `https:`, viabilizando chamadas diretas a servidores WebDAV, Nextcloud ou endpoints autorizados pelo usuário sem bloqueio do WebView.

  * **Contenção Estrita em Exclusão de Arquivos (`delete_entry`)**:

    * O comando `delete_entry` no Rust deve validar canonicamente o caminho (`validate_safe_deletion_path`) antes de invocar `remove_dir_all` ou `remove_file`.

    * É estritamente vedado excluir caminhos vazios, espaços em branco, raízes de volumes (`/`, `C:\`) ou diretórios críticos do sistema operacional (`C:\Windows`).

---

## 4. Orquestração e Processo SDD (Tech Lead's Club - TLC)

O projeto adota a metodologia Spec-Driven Development através do framework canônico `tlc-spec-driven` localizado em `.agent/skills/tlc-spec-driven/`.

### 4.1. Fases Adaptativas do Ciclo de Vida

```
┌──────────┐   ┌──────────┐   ┌─────────┐   ┌─────────┐
│ SPECIFY  │ → │  DESIGN  │ → │  TASKS  │ → │ EXECUTE │
└──────────┘   └──────────┘   └─────────┘   └─────────┘
   Obrigatório    Opcional*      Opcional*    Obrigatório
* Dispensado automaticamente de acordo com o auto-sizing da complexidade.
```

* **Auto-Sizing de Complexidade**:

  * **Small** (≤ 3 arquivos, alteração pontual): Spec inline, pula Design e Tasks; implementa e valida diretamente.

  * **Medium** (Feature clara, < 10 tarefas): Spec conciso, pula Design formal, tarefas implícitas ou diretas; implementa e valida.

  * **Large** (Multi-componente, muitas interfaces): Spec completo com IDs rastreáveis (EARS), Design de arquitetura e breakdown completo de tarefas atômicas em `tasks.md`.

  * **Complex** (Ambiguidade, novo domínio): Spec completo com discussão prévia de áreas cinzentas (`context.md`), Design de arquitetura com pesquisa e plano de validação/UAT.

### 4.2. Invariantes Inegociáveis do SDD

1. **Parada Obrigatória para Aprovação Humana**:

   * NUNCA inicie a Fase de Execução (Fase 4) sem antes: a) Esclarecer todas as áreas cinzentas (*gray areas*) com o usuário e documentá-las em `.specs/features/<feature>/context.md`. b) Apresentar `spec.md` e `tasks.md` e aguardar aprovação explícita do usuário. c) Registrar a aprovação formal com a citação exata das palavras do usuário: `**Approved**: <data> - user: "<suas palavras>"`.

2. **Testes Derivados dos Critérios de Aceite**:

   * Os testes validam o comportamento especificado, nunca espelham a implementação.

3. **Commit Atômico com Portão Determinístico**:

   * Uma tarefa por commit atômico (`tasks.md` atualizada antes do commit). O script `check_commit.py` valida o portão antes de cada commit.

4. **Verificação Independente Obrigatória (Autor ≠ Verificador)**:

   * Ao finalizar a última tarefa, o script `check_proofs.py` consolida as evidências em `proofs.md`.

   * Um sub-agente ou sessão independente atuando como **Verifier** audita todas as provas no `HEAD`, testando casos de borda e garantindo que asserções não sejam mais frouxas que o critério.

5. **Árvore Limpa para Validação Final**:

   * `validate_verification.py` e `check_proofs.py` exigem estritamente `git status` 100% limpo para atestar conformidade.

   * **Integridade de Finais de Linha e Árvore Limpa**: Todo script em `scripts/` ou novo utilitário em `src/` deve ser salvo com terminação de linha normalizada e newline final (`\n`) commitados antes de invocar `check_proofs.py`. Processos de build podem reformatar arquivos sem quebra final durante o portão determinístico, marcando a árvore como `dirty` e invalidando o resultado.

6. **Raio de Explosão Delimitado (Blast Radius)**:

   * Aprovações cobrem implementação e commits locais. Comandos destrutivos ou remotos (`git push`, reset, force push) requerem autorização humana pontual explícita.

### 4.3. Parâmetros e Scripts Determinísticos do TLC

Todos os scripts residem em `.agent/skills/tlc-spec-driven/scripts/` e devem ser executados a partir da raiz do projeto:

| Momento | Comando de Validação | Finalidade e Parâmetros |
| --- | --- | --- |
| **Antes de apresentar a Spec** | `python .agent/skills/tlc-spec-driven/scripts/validate_spec.py <feature> --strict` | Valida sintaxe EARS, IDs de requisitos, ausência de números em seções H2 e preenchimento de premissas. |
| **Antes de apresentar as Tasks** | `python .agent/skills/tlc-spec-driven/scripts/validate_tasks.py <feature>` | Valida granularidade, tags de metadados sem hífen (`**Where**:`, `**Gate**:`, `**Done When**:`), dependências e bloco `## Checks`. |
| **Antes de iniciar a Execução (T01)** | `python .agent/skills/tlc-spec-driven/scripts/validate_tasks.py <feature> --execute` | Garante aprovação formal registrada em `spec.md` e `tasks.md`, e valida que o comando `**Build**:` passe antes do código. |
| **Antes de cada Commit Atômico** | `python .agent/skills/tlc-spec-driven/scripts/check_commit.py --message "<mensagem>"` | Assegura mensagem padronizada e integridade da tarefa concluída. |
| **Após a última tarefa implementada** | `python .agent/skills/tlc-spec-driven/scripts/check_proofs.py <feature>` | Executa a suíte de provas no `HEAD` e gera o documento `proofs.md`. |
| **Antes de declarar a feature concluída** | `python .agent/skills/tlc-spec-driven/scripts/validate_verification.py <feature>` | Portão final: valida árvore limpa, provas passando no `HEAD`, aprovações documentadas e veredicto do Verificador em `verification.md`. |
| **Gestão de Lições Aprendidas** | `python .agent/skills/tlc-spec-driven/scripts/lessons.py list --status confirmed` | Consulta e atualiza o repositório contínuo de lições aprendidas em `.specs/lessons.json`. |
| **Auditoria de Harness** | `python .agent/skills/harness-eval/scripts/inventory_extract.py --root . --run-id <id>` | Executa a auditoria de corretude, redundância e utilidade do harness de agentes via harness-eval. |

---

## 5. Estrutura de Pastas e Ferramentas

```
├── .agent/
│   └── skills/         # Habilidades canônicas do Antigravity (@tech-leads-club/agent-skills)
├── .agents/
│   ├── skills -> ../.agent/skills  # Junção de compatibilidade para ferramentas externas/harness-eval
│   └── .skill-lock.json            # Lockfile das skills
├── .specs/features/       # Especificações SDD, tasks, proofs e verificações
├── .vscode/               # Configurações canônicas de extensões e settings para Rust, Svelte e Tauri
├── Docs/                  # Documentação técnica, especificações de produto e comandos rápidos
│   ├── c.md               # Cheat-sheet de comandos rápidos (Web, Desktop, Android)
│   └── PLANO_E_STACK...   # Especificação e arquitetura detalhada
├── src/                   # Código-fonte Svelte 5 (UI, Editor ProseMirror, Componentes)
│   ├── lib/               # Componentes Svelte (Editor, TabBar, Sidebar, TopBar, etc.)
│   ├── prosemirror/       # Schema, Serializador Markdown, Regras de Input
│   └── stores/            # Estados reativos (tema, abas, arquivos, terminal)
├── src-tauri/             # Backend Tauri v2 em Rust
│   ├── capabilities/      # Declaração declarativa de permissões e ACLs (default.json)
│   ├── gen/schemas/       # Schemas de validação gerados pelo tauri-build
│   ├── src/
│   │   ├── commands/      # Módulos IPC (fs_cmd, pty_cmd, ai_cmd, theme_cmd, watcher_cmd)
│   │   ├── utils/         # Módulos auxiliares (tool_path, base64)
│   │   ├── state.rs       # Gestão de estado do terminal e watchers
│   │   ├── lib.rs         # Inicialização do Tauri v2 e registro de plugins
│   │   └── main.rs        # Ponto de entrada binário
│   ├── Cargo.toml         # Crates Rust (tauri v2, portable-pty, notify, serde)
│   └── tauri.conf.json    # Configuração de janelas, build, CSP e bundle
└── package.json           # Dependências frontend e scripts NPM
```

---

## 6. Diretrizes de Compilação Desktop & Toolchain Windows (Tauri v2 + Rust)

* **Detecção Automática do `rc.exe` (Windows Resource Compiler):**

  * O arquivo `src-tauri/build.rs` contém busca de fallback para o compilador de recursos `rc.exe` no diretório canônico `C:\Program Files (x86)\Windows Kits\10\bin\*\x64\rc.exe`.

  * Nunca remova esta rotina para evitar quebras em terminais Windows padrão.

* **Rastreamento de Recursos e Ícones Windows (`icon.ico`):**

  * O arquivo `src-tauri/build.rs` deve conter obrigatoriamente `println!("cargo:rerun-if-changed=icons/icon.ico");` para garantir que alterações no logotipo e nos ícones invalidem o cache de compilação do recurso no Windows.

* **Resolução de PATH Rust/Cargo no PowerShell:**

  * Caso o terminal não encontre `cargo` automaticamente, use o prefixo:

    ```
    
    ```

    $env:Path = "$env:USERPROFILE\\.cargo\\bin;$env:Path"

  * Ou execute via npm: `npm run check:rust`.

* **Build de Produção Desktop Standalone com CLI Oficial do Tauri:**

  * **NUNCA** invoque `cargo build --release` isoladamente para gerar o binário de distribuição final.

  * Compilar o Rust diretamente ignora o pipeline de empacotamento do Tauri CLI, fazendo com que o executável retenha o ponteiro `devUrl` (`http://127.0.0.1:1420`), resultando no erro de inicialização `127.0.0.1 se recusou a se conectar` (`ERR_CONNECTION_REFUSED`).

  * O executável autônomo com assets embutidos em memória (`dist`) deve ser gerado estritamente via Tauri CLI: `npm run tauri build --no-bundle` (ou o comando canônico `npm run build:release`).

---

## 7. Comandos Canônicos do Projeto

Consulte `Docs/c.md` para a lista completa com todas as variáveis de ambiente.

* **Frontend Check:** `npm run check` (svelte-check com TypeScript e Svelte 5)

* **Rust Backend Check:** `npm run check:rust` (cargo check rápido em src-tauri)

* **Rust Linter / Clippy:** `npm run check:clippy` (análise semântica e idiomática de Rust)

* **Rust Unit Tests:** `npm run test:rust` (suíte de testes unitários em Rust)

* **Suíte Completa de Testes JS:** `npm test` (testes automatizados de regressão)

* **Web Dev:** `npm run dev`

* **Desktop Dev:** `npm run tauri dev`

* **Desktop Build:** `npm run tauri build`

* **Android Dev:** `npm run tauri android dev`

* **Android Build:** `npm run tauri android build`