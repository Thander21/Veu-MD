# AGENTS.md — Veu MD Workspace Guidelines & Agent Harness

Este documento define as regras operacionais, invariantes arquiteturais, diretrizes de compilação e convenções para agentes de IA atuando no repositório **Veu MD**.

---

## 1. Visão Geral do Produto e Invariantes de UX

O **Veu MD** é um editor de Markdown e texto puro focado em alta velocidade, leveza e experiência visual limpa.

* **Edição 100% WYSIWYG Estilo Word:**
  * O editor ProseMirror **NUNCA** deve exibir caracteres brutos de formatação Markdown (`#`, `**`, `*`, `>`, \`\`\`\`) no corpo do texto durante leitura ou digitação.
  * A experiência visual deve ser fluida e direta, idêntica a processadores de texto ricos (Word/Pages).

* **Terminal xterm.js Único & Rodapé Contextual:**
  * O terminal adota exclusivamente **`@xterm/xterm` (v5.5.0)** como motor de produção, garantindo compatibilidade integral com CLIs interativos (`agy`, `claude`, `muse`, `codex`), modo raw, PSReadLine e seleção nativa.
  * **Controle Total & Não-Interceptação de CLIs**: O terminal **NUNCA** deve interceptar, sequestrar ou redirecionar comandos de terminal para gavetas externas. O usuário possui controle total do PTY com streaming e parada via `Ctrl+C`.
  * **Seleção Normal vs Full Permission para as 4 IAs**: Ao clicar em qualquer uma das 4 CLIs no Command Deck (`Claude`, `Antigravity`, `Muse`, `Codex`), o sistema **DEVE** exibir `AiLaunchModal` solicitando escolha entre **Modo Normal** e **Modo Full Permission** (`claude --dangerously-skip-permissions`, `agy --dangerously-skip-permissions`, `muse --yolo`, `codex --dangerously-bypass-approvals-and-sandbox`) e aviso explícito de cuidado.
  * **Rodapé Contextual (`Aprovar`, `Abortar`, `Limpar`)**: `Aprovar (y)` só é exibido quando há prompt de confirmação ou decisão pendente; `Abortar (^C)` só é exibido enquanto um comando estiver em execução antes do retorno ao prompt; `Limpar` permanece sempre visível.
  * **Configuração do xterm para Windows ConPTY**:
    * `convertEol: false` é **estritamente obrigatório** com ConPTY (`portable-pty`), pois ConPTY já gerencia quebras CRLF (`convertEol: true` corrompe coordenadas de cursor em `agy` e `muse`).
    * Declarar `windowsPty: { backend: 'conpty', buildNumber: 22000 }`, `cursorBlink: true`, `cursorStyle: 'block'` e `cursorInactiveStyle: 'block'`.
    * **Sincronização Imediata de Dimensões e Primeira Abertura**: Após `spawnTerminalIpc`, emitir `resizeTerminalIpc(id, term.cols, term.rows)` e executar `syncTerminalVisuals` (tema ativo, `clearTextureAtlas()`, `refresh()`, `focus()` e re-sincronização após `document.fonts.ready`).
    * **Inversão de Escuta IPC (Cold Start)**: O listener `listen('term-output-${id}')` **DEVE** ser registrado *antes* de invocar `spawnTerminalIpc` para não perder os bytes iniciais do banner/prompt do ConPTY.
    * **Visibilidade Contínua do Cursor xterm**: Manter `cursorInactiveStyle: 'block'` e `:global(.xterm .xterm-cursor-layer) { z-index: 3 !important; }` para o cursor não sumir ao perder foco.
    * **Resiliência WebGL e Fallback DOM**: Em `@xterm/addon-webgl`, registrar `onContextLoss` com descarte gracioso para fallback automático ao renderizador Canvas/DOM.
  * **Eliminação de Processos Zumbis (Win32 ConPTY)**: `TerminalSession` no Rust deve reter o handle `child` e encerrá-lo com `child.kill()` ao invocar `kill_terminal`.
  * **Ciclo de Vida Natural do PTY**: Ao receber EOF na leitura contínua (`exit` ou término de script), `pty_cmd.rs` deve remover a sessão de `AppState.terminals` e emitir `term-exit-{termId}` com o exit code.

* **Gaveta Fixa de Temas (`ThemeSettings`):**
  * Painéis de configuração rápida e transitória como **`ThemeSettings`** permanecem como gavetas fixas flutuantes (`position: fixed; right: 0; top: 44px; bottom: 24px; z-index: 40;`).

* **Anti-Loop Reativo e Regras Svelte 5:**
  * **NUNCA** altere propriedades diretas de nós DOM capturados por `bind:this` (ex: `inputEl.style.height = ...`) dentro de blocos reativos `$:` ou `$effect` (dispara `mutate()` recursivamente e trava a UI a 100% de CPU). Use sentinelas pontuais de transição de estado desacopladas com `setTimeout(..., 60)` e CSS (`min-height`).
  * Tags `<svelte:window>` devem permanecer obrigatoriamente no nível superior do markup, nunca aninhadas em `{#if}`.
  * **Evitar Closures em Buscas de Árvore (Type Narrowing)**: Em buscas em `FileNode[]`, use varredura iterativa com fila (`const queue = [...nodes]; while (queue.length > 0) ...`) e retorno tipado (`FileNode | null`) em vez de mutar variáveis externas em closures.
  * **Ocultação Não-Destrutiva do Modo Zen**: `zenMode = true` deve ocultar barras via `.zen-mode-active` (`display: none !important`), preservando instâncias PTY e estado em memória.

* **Persistência e Continuidade do Terminal Multi-Projeto:**
  * **NUNCA** destrua `<TerminalPanel>` com `{#key currentFolderPath}` ou `{#if visible}` ao recolher o painel; oculte estritamente via `.hidden` (`display: none`).
  * **Containers DOM Montados Continuamente (`allTabs`)**: A renderização de `.term-wrapper` **NUNCA** deve iterar apenas sobre o projeto ativo (`{#each allTabs as t (t.id)}`), alternando visibilidade via `.hidden`. Desmontar o DOM desconecta permanentemente o `xterm`.
  * `kill_terminal` no Rust só deve ser disparado ao fechar a sessão ou o projeto (`closeProject`) e pelo Lazy ao ocultar o painel, nunca em troca de foco, de projeto ou minimização.
  * **Modo Lazy do Terminal (Suspensão de Ociosas)**: ao ocultar o painel (`visible: true → false`), `suspendIdleSessions` descarta frontend xterm + PTY das sessões **confirmadas como paradas**, de todos os projetos abertos, via `disposeTabResources`. Parada = os marcadores `OSC 133` do PowerShell (`pty_cmd.rs`, `shellState.ts`) dizem que está no prompt, sem jobs, e `terminal_has_children` não acha outro processo no console do shell (`console.rs`); **na dúvida a sessão é mantida** (`cmd` e `bash` nunca são encerrados). **NUNCA** decida isso por regex na saída; ao reabrir, `ensureSessionForActiveProject` recria a sessão. Botão `Lazy` na barra desliga a suspensão (opt-out persistido em `veu_terminal_lazy_suspend`, padrão ligado). Scrollback limitado a 500 linhas por aba.

* **Visibilidade do Cursor e Alinhamento em Autocomplete/Ghost Text:**
  * O input deve ter `position: relative; z-index: 2; caret-color: var(--veu-h1-color, #cba6f7)` e o overlay `z-index: 1`, com `line-height` estritamente idêntico (ex: `20px`).

* **Sincronização Atômica de Workspace e Debounce de Storage:**
  * `switchToProject` deve proteger o carregamento assíncrono com `isSwitchingProject` para evitar race conditions com microtasks de I/O.
  * Salvamento em `localStorage` durante digitação deve usar debounce de 500ms.
  * Listeners IPC em `onMount` devem guardar `unlisten` e executá-lo em `onDestroy`.

* **Segurança Operacional, CSP e Sanitização de Caminhos:**
  * A CSP em `tauri.conf.json` deve permitir recursos locais (`'self'`, `asset:`, `asset.localhost`), Google Fonts (`https://fonts.googleapis.com`, `https://fonts.gstatic.com`) e imagens remotas em Markdown (`https:`, `blob:`).
  * Comandos Rust de escrita (`save_image_asset`, etc.) devem aplicar `Path::file_name()` e validação estrita contra *Path Traversal* (`..`).

* **Anti-Bloat & Filtro Inegociável de Leveza:**
  * Footprint de ~5 MB a repouso e cold start < 300 ms. Proibido embutir runtimes pesados (Node.js/npm no host, modelos de IA embutidos, WebViews secundárias para login).
  * **Formatador de Código Embutido Leve (Zero-Bloat)**: Formatação (JSON, HTML, JS/TS/CSS, Markdown) provida por TypeScript puro (`codeFormatter.ts`), sem Prettier/Biome/Dprint.
  * **Filtro de Inteligência Genérica & Zero-Setup**: Qualquer recurso de apoio à IA dentro do Veu MD deve ser **100% agnóstico a stack** e operar **sem configuração manual** (ex.: empacotamento de contexto em `aiContext.ts` e rodapé contextual passivo do terminal). É proibido reintroduzir orquestradores que gravam playbooks ocultos (`.veu/`), runners/guardrails acoplados a stack (`SPEC-REF`), travas manuais de tarefa/ADR ou sincronização com credenciais em `localStorage`.

* **Fidelidade no Disco (.md Puro Padrão GFM):**
  * Serialização bidirecional fiel para GFM (tabelas, checklists, citações, código, imagens).

* **Abertura e Foco de Arquivos:**
  * No Explorer, apenas `.md` e `.txt` abrem no ProseMirror; imagens (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.bmp`, `.ico`) e vetores (`.svg`) abrem no `ImageViewer` (com alternância gráfica/XML para SVG).

* **Padronização do Ícone Canônico de Markdown (.md):**
  * Todos os arquivos `.md`/`.markdown` em `FileTreeNode`, `Sidebar` e `TabBar` **DEVEM** usar `VeuMdIcon` (estilo *Material Icon Theme*: `#ab47bc` com `M` e `↓` brancos). Proibido substituir por logotipo "V" ou ícone genérico.

* **Performance de Temas via GPU:**
  * Cores semânticas e espaçamentos aplicados via CSS Custom Properties em `:root` (zero recálculo DOM em JS).
  * Tema padrão de primeiro uso: **"Veu MD (Oficial)"** (`veumd`, paleta Catppuccin Mocha + Roboto); **"Veu Crepúsculo"** (`veu`) permanece disponível; ajustes manuais comutam o dropdown para **"Personalizado"** (`custom`).

* **Ergonomia e Invariantes da Barra de Projetos:**
  * **NUNCA** sobreponha botões `X` no topo dos avatares de projetos; exiba as **4 primeiras letras** em maiúsculas (`clean.slice(0, 4).toUpperCase()`) em mono 9.5px.
  * Fechar projeto fica em vermelho vivo (`#ef4444`) após o nome da pasta no cabeçalho do Explorer ou via botão direito no avatar.

* **Segregação Semântica da TopBar e Zero Duplicidades:**
  * Ações do documento (*Salvar*, *Exportar PDF/Imprimir*, *Copiar HTML*) ficam na barra do ProseMirror após *Desfazer/Refazer*; TopBar esquerda reserva-se a contexto (*Sidebar*, *Abrir/Trocar Pasta*, *Assistente IA Wizard*, *Ctrl+P*); criação de arquivos/pastas fica apenas no Explorer; terminal fica no topo direito e na barra de status.

* **Isolamento de Auto-Save por Aba e Flush de Ciclo de Vida:**
  * Gerenciar timers isolados por aba (`Map<string, Timeout>`). Em `handleSelectTab`, `closeTab`, criação de arquivos ou `switchToProject`, qualquer aba com `isDirty === true` **DEVE** salvar no disco antes de trocar o ponteiro ativo.

* **Resolução de Assets e Imagens Locais no ProseMirror:**
  * Caminhos relativos (ex: `./assets/img.png`) **DEVEM** ser convertidos via `convertFileSrc` em `nodeView` customizado. Imagens coladas (`Ctrl + V`) devem ser salvas em `./assets/` como binário, **NUNCA** em base64 dentro do `.md`.
  * Leitores de backend que retornam data URL (`read_file_base64`) são consumidos pass-through: **NUNCA** re-envolver com outro prefixo `data:...;base64,` (`save_image_asset` corta na primeira vírgula e o decode rejeita `:`/`;`).

* **Smart Paste & Wiki-Links sem Colchetes Brutos:**
  * `handleSmartPaste` deve converter blocos e marcas inline (`**`, `*`, `~~`, `` ` ``, `[texto](link)`) diretamente em nós/marks ProseMirror.
  * `[[nota]]` / `[[nota|alias]]` devem virar `wiki_link` via `InputRule` e `convertWikiLinksInDoc`, sem nunca exibir `[[` ou `]]` brutos.

* **Ergonomia e Acessibilidade em Modais Svelte:**
  * Modais com `role="dialog"` **DEVEM** declarar `tabindex="-1"`, backdrop com `on:keydown` para `Escape`, e fechamento externo via `if (e.target === e.currentTarget) onClose();` em vez de `on:click|stopPropagation`.

* **Layout do CodeMirror 6 (`CodeViewer.svelte`):**
  * Declarar `:global(.codemirror-mount-area .cm-scroller)` com `display: flex !important; flex-direction: row !important; align-items: flex-start !important;` para evitar empilhamento vertical no WebView2.

* **Resiliência de Boot do Terminal Multi-Projeto:**
  * O Veu inicia com o terminal **fechado** em todos os projetos; `App.svelte` só importa `TerminalPanel.svelte` na primeira abertura (`terminalRequested`) e, depois disso, nunca o desmonta. **NUNCA** crie shell nem carregue o xterm antes disso.
  * `<TerminalPanel>` deve orquestrar sessões via `ensureSessionForActiveProject` (em `onMount`, troca de `effectiveProjectId` e `visible`), sem depender apenas de estruturas mutáveis não-reativas como `Set`.

* **Sincronização Tripla de Versão de Release:**
  * Manter `package.json`, `src-tauri/tauri.conf.json` e `src-tauri/Cargo.toml` sincronizados via `npm run set-version <versão>` (consumido em `src/version.ts`).

---

## 2. Arquitetura e Stack Tecnológica

| Camada | Tecnologia | Papel |
| --- | --- | --- |
| **Frontend UI** | **Svelte 5 + TypeScript + Vite** | Interface reativa, abas, explorer e painéis sem Virtual DOM |
| **Editor Core** | **ProseMirror Core Puro** | Schema customizado, serializador bidirecional GFM, menus flutuantes |
| **Terminal** | **xterm.js v5.5.0 + portable-pty Rust** | Terminal único na pasta ativa com rodapé contextual e 4 CLIs |
| **Desktop / Core** | **Tauri v2 + Rust 2021** | IPC seguro, I/O, PTY nativo (`portable-pty`), watcher (`notify`) |
| **Mobile** | **Tauri v2 Mobile (Android)** | Wrapper Android via NDK/Gradle |

### Backend Rust (`src-tauri/src/`)
* `commands/`: `fs_cmd.rs` (I/O, busca, diff/rollback), `pty_cmd.rs` (PTY sem zumbis), `watcher_cmd.rs` (`notify` com debounce).
* `utils/`: `tool_path.rs`, `base64.rs`.
* `state.rs` (`AppState`), `lib.rs` (`generate_handler!`), `main.rs`.

---

## 3. Permissões e Segurança (Tauri v2 Capabilities)

* **`src-tauri/capabilities/default.json`**: concede à janela `main` apenas `core:default` e `dialog:default` (validado em build pelo `tauri-build`); `shell`/`fs` removidos em 1.0.1 por não terem chamadores (frontend usa `invoke` direto).
* **Contenção em `delete_entry`**: validar canonicamente com `validate_safe_deletion_path`, proibindo caminhos vazios, raízes (`/`, `C:\`) e pastas críticas (`C:\Windows`).

---

## 4. Processo SDD (`tlc-spec-driven` v5.1.0)

O fluxo SDD segue a skill `.agent/skills/tlc-spec-driven/SKILL.md` (fases **Specify → Design → Tasks → Execute** com auto-sizing de complexidade; espelho do upstream `tech-leads-club/agent-skills`, sincronizado em 2026-12-13). Mudanças pequenas e contidas usam `tlc-spec-lean` (um plano revisado + fatias); o resto usa `tlc-spec-driven`. Toda mudança de comportamento passa por spec antes do código — escopos Small/Medium usam spec inline ou breve, sem cerimônia de Large. Invariantes inegociáveis:
1. **Paradas obrigatórias para aprovação humana** na spec e nas tasks (`**Approved**: <data> - user: "<palavras>"`); nenhuma suposição substitui resposta, e `## Answers` cita as palavras do usuário.
2. **Fatiamento vertical**: uma fatia (slice) por vez, S1 o caminho mais fino ponta a ponta, cada fatia nomeando os requisitos (IDs EARS) que fecha; um commit atômico por fatia com portão `check_commit.py` (recusa teste deletado, pulado ou suprimido).
3. **Testes derivados dos critérios de aceite** (nunca espelham implementação), um teste por ID de requisito; `check_proofs.py` roda tudo no `HEAD` após a última fatia.
4. **Revisão e verificação independentes**: plano com `design.md` passa por leitura fria (`review.md`); **Verificador independente** (`Author != Verifier`) confirma cada achado Major com probe descartável; `validate_verification.py` exige árvore limpa.
5. **Blast Radius**: aprovações autorizam implementação e commits locais; `git push`, `reset`/force push, deploy e mudanças destrutivas exigem autorização explícita por ação.
6. **Memória viva**: decisões em `.specs/STATE.md` (`## Decisions`), como testar o repo em `## Testing`, pendências fora de escopo em `.specs/backlog/BL-XXX-*.md` (AD-042).
7. **Congelamento pós-proofs**: após `check_proofs.py` verde, `spec.md` e `tasks.md` estão congelados — só `verification.md` (mais errata do orquestrador, se preciso) entra em `.specs/`; qualquer toque em spec/tasks exige re-rodar `check_proofs.py` antes de `validate_verification.py`.
8. **Testes estáticos de contagem**: contagens exatas **DEVEM** derivar de inventário auditado na árvore no momento da escrita (incluindo negações e guards); asserts de contagem + ausência **DEVEM** ser mutuamente satisfatíveis antes do commit.
9. **Varredura de pins literais**: refatoração que move código entre arquivos **DEVE** mapear antes de implementar todos os pins literais em `scripts/*.mjs` e `tests/` (imports, construções, strings de config) e listar os repoints previstos.

---

## 5. Compilação Desktop & Toolchain Windows

* **`src-tauri/build.rs`**: mantém fallback de `rc.exe` em `C:\Program Files (x86)\Windows Kits\10\bin\*\x64\rc.exe` e `println!("cargo:rerun-if-changed=icons/icon.ico");`.
* **Cargo no PowerShell**: caso não esteja no PATH, prefixar `$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"` ou usar `npm run check:rust`.
* **Build Standalone**: **NUNCA** usar `cargo build --release` isolado (retém `devUrl` `127.0.0.1:1420`). Usar `npm run tauri build --no-bundle` ou `npm run build:release`.

---

## 6. Comandos Canônicos

Consulte `Docs/c.md` para detalhes completos:
* `npm run check` (`svelte-check`) | `npm test` (suíte JS)
* `npm run check:rust` | `npm run check:clippy` | `npm run test:rust`
* `npm run dev` | `npm run tauri dev` | `npm run tauri build` | `npm run tauri android dev` | `npm run tauri android build`
* **Correção type-only em scripts**: erros de `npm run check` em `scripts/*.mjs` (checkJs) corrigem-se com JSDoc (`@param`/`@type`/casts, zero mudança de runtime); **NUNCA** reestruturando asserts ou lógica para calar o checker.
