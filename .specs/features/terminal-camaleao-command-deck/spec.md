# Feature Specification: Terminal Camaleão, Command Deck e Idle Hook

**Feature Name**: `terminal-camaleao-command-deck`  
**Item do Backlog**: BL-001 (`.specs/backlog/BL-001-terminal-camaleao-command-deck.md`)  
**Status**: verified  
**Created**: 2026-11-22  
**Approved**: 2026-11-22 - user: "aprovado"  

---

## Problem Statement

O terminal xterm integrado no Véu MD hoje opera com configuração visual genérica desconectada da paleta rica de temas do editor (Catppuccin Mocha, Véu Crepúsculo, Claro, etc.). Além disso, a interação com ferramentas CLI de IA e desenvolvimento (`claude`, `agy`, `muse`, `codex`) exige digitação manual repetitiva de comandos de inicialização, aprovação (`y`), interrupção (`Ctrl+C`) ou injeção de specs. Quando o terminal é recolhido para liberar a área de leitura e auditoria das especificações em Markdown, o usuário perde a visibilidade do processo ativo, sem saber quando a CLI está executando, ociosa ou aguardando confirmação.

Esta feature transforma o terminal em um **Cockpit de Orquestração SDD**:
1. **Terminal Camaleão**: Mapeamento dinâmico e contínuo de todas as cores do tema ativo do editor (fundo, texto, cursores, seleções e paleta ANSI de 16 cores) diretamente nas opções do `@xterm/xterm` sem reinicialização do PTY nem desmontagem DOM.
2. **Command Deck**: Barra contextual superior no painel do terminal contendo botões de ação rápida de 1 clique que injetam dados diretamente no stdin do PTY (`claude`, `agy`, `muse`, `codex`, injeção de spec ativa, aprovação com `y`, parada com `Ctrl+C` e limpeza de tela).
3. **Live Peek na Barra de Status**: Quando a gaveta do terminal estiver recolhida (`terminalOpen = false`), a barra de status inferior exibe um badge/pílula de 1 linha com o estado da sessão ativa (nome do processo/CLI, estado de atividade e tempo decorrido).
4. **Idle Hook & Bell Listener (Atenção Necessária)**: Monitoramento do stream do xterm para captura do sinal sonoro/atenção ASCII Bell (`\x07`) e pausas pós-pergunta do CLI, emitindo um pulso visual discreto na barra de status e na aba do terminal para indicar que o agente aguarda intervenção humana.

---

## Out of Scope

- Embutir modelos locais LLM pesados ou runtimes próprios (o Véu MD atua como cockpit leve sobre o PTY nativo do sistema operacional).
- Interceptar ou modificar o streaming de ConPTY além do monitoramento leve de Bell e caracteres de controle (mantendo controle total e não-interceptação conforme `AGENTS.md`).
- Gerenciamento de chaves de API externas via UI para essas CLIs (cada CLI gerencia sua própria autenticação no ambiente do usuário).

---

## Assumptions & Open Questions

- **A01**: As ferramentas de CLI (`claude`, `agy`, `muse`, `codex`) estão instaladas globalmente no PATH ou no ambiente do usuário. Caso não estejam instaladas, o shell do terminal exibirá a mensagem padrão do sistema informando que o comando não foi encontrado.
- **A02**: O envio de comandos do Command Deck deve escrever com quebra de linha canônica `\r` (CR) no ConPTY do Windows.
- **A03**: O xterm Theme suporta atualização em tempo de execução via atribuição de `term.options.theme = newTheme`, sem recarregar o DOM.

Open questions: none (comandos e comportamentos validados com o usuário: claude, agy, muse e codex).

---

## User Stories

- **US-01**: Como desenvolvedor e auditor de código, quero que o terminal adote instantaneamente as cores do tema ativo do Véu MD para que a experiência visual seja coesa, elegante e integrada.
- **US-02**: Como usuário de agentes de IA em CLI (`claude`, `agy`, `muse`, `codex`), quero botões de 1 clique no Command Deck para iniciar rapidamente cada CLI sem ter que digitar o comando manualmente a cada nova sessão.
- **US-03**: Como desenvolvedor orquestrando trabalho guiado por especificações (SDD), quero injetar o caminho dos arquivos de especificação ativos diretamente no terminal com 1 clique para que o agente de CLI receba o contexto exato da tarefa.
- **US-04**: Como usuário trabalhando com o terminal recolhido para ler specs com foco total, quero visualizar na barra de status o estado atual da CLI ativa e ser notificado quando ela pedir aprovação humana.

---

## Requirement Traceability

### EARS-01: Sincronização Dinâmica da Paleta Camaleão
- **Critério**: When the active theme in Veu MD changes or when a terminal session is initialized, the system shall dynamically compute and assign the complete 16-color ANSI palette plus background, foreground, selection, cursor, and cursorAccent to `term.options.theme` matching the active theme, without destroying the DOM node or interrupting PTY sessions.

### EARS-02: Command Deck com Ações Rápidas de CLI
- **Critério**: When the user clicks an action button in the Command Deck (`Claude`, `Antigravity`, `Muse`, `Codex`, `Aprovar (y)`, `Abortar (Ctrl+C)`, `Limpar Tela`), the system shall write the corresponding string or control byte (`claude\r`, `agy\r`, `muse\r`, `codex\r`, `y\r`, `\x03`, `clear\r`) directly to the active terminal PTY stdin via IPC.

### EARS-03: Injeção de Contexto de Especificação Ativa
- **Critério**: When the user clicks `Injetar Spec Ativa` on the Command Deck, the system shall resolve the relative path of the active document in the editor (or the active spec/tasks file if located under `.specs/`) and insert its reference (e.g., `@.specs/features/.../spec.md`) directly into the active terminal prompt.

### EARS-04: Live Peek na Barra de Status
- **Critério**: When the terminal panel is collapsed (`visible === false`) and at least one terminal session is open, the system shall render a compact status chip in the bottom status bar indicating the active session title, activity state, and allowing 1-click toggle to reveal the terminal.

### EARS-05: Detecção de Atenção e Idle Hook
- **Critério**: When the active terminal session receives an ASCII Bell signal (`\x07`) or emits an interactive prompt waiting for user input while the terminal panel is collapsed, the system shall illuminate a pulsing visual badge on the status bar peek chip and project tab.
