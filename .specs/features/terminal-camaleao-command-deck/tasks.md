# Tasks: Terminal Camaleão, Command Deck e Idle Hook

**Feature**: `terminal-camaleao-command-deck`  
**Status**: completed  

---

## Tarefas de Implementação

- [x] **T01 — Módulo de Paletas Camaleão do Terminal (`terminalTheme.ts`)**
  - Mapear paletas completas de 16 cores ANSI (Black, Red, Green, Yellow, Blue, Magenta, Cyan, White e suas variantes bright) para os temas oficiais (`veumd` Catppuccin Mocha, `veu` Crepúsculo, temas claros e temas customizados).
  - Integrar com `themeStore.ts` para computar automaticamente contrastes de seleção, cursor e cores de destaque.
  - **Gate**: Função pura testada com 100% de cobertura nos temas suportados.

- [x] **T02 — Aplicação Dinâmica de Tema no xterm sem Desmontagem**
  - Atualizar `TerminalPanel.svelte` para aplicar a paleta estendida em tempo real via `term.options.theme` ao comutar temas no drawer ou na inicialização de novas abas.
  - Garantir que as abas de monitor (`isAiMonitor`) e abas interativas recebam o mesmo tratamento estético consistente.
  - **Gate**: xterm atualiza cores dinamicamente sem congelamento, flickers ou reinício de processos ConPTY.

- [x] **T03 — Componente e Barra do Command Deck**
  - Criar o Command Deck no topo do `<TerminalPanel>` com botões estilizados, compactos e responsivos:
    - `Claude`: dispara `claude\r`
    - `Antigravity`: dispara `agy\r`
    - `Muse`: dispara `muse\r`
    - `Codex`: dispara `codex\r`
    - `Injetar Spec`: resolve o documento ativo no editor e injeta `@<caminho_relativo>` no prompt
    - `Aprovar (y)`: dispara `y\r`
    - `Abortar`: emite byte de escape `\x03` (`Ctrl+C`)
    - `Limpar`: dispara `clear\r`
  - **Gate**: Cliques nos botões transmitem imediatamente via `writeTerminalIpc`.

- [x] **T04 — Detecção de Bell (`\x07`) e Sinal de Atenção**
  - Adicionar listener de `term.onBell` e detector de prompt interativo no stream de saída do terminal ativo.
  - Gerenciar flag reativa `attentionNeeded` na sessão do terminal, desarmada automaticamente quando o painel for focado ou aberto.
  - **Gate**: Sinal ASCII `\x07` aciona a flag `attentionNeeded` e reseta ao interagir.

- [x] **T05 — Live Peek na Barra de Status (`StatusBar.svelte`)**
  - Adicionar pílula "Live Terminal Peek" na barra de status inferior quando `terminalOpen === false` e houver sessões ativas.
  - Exibir título da sessão ativa, indicador de processo em execução e indicador pulsante caso `attentionNeeded === true`.
  - Clique na pílula abre/expande o painel do terminal imediatamente.
  - **Gate**: Pílula reage em tempo real à visibilidade e ao estado das sessões.

- [x] **T06 — Testes de Regressão e Verificação Automatizada**
  - Criar `scripts/test_terminal_camaleao_command_deck.mjs` cobrindo cálculo de paleta camaleão, geração de comandos do Command Deck, resolução de specs ativas e eventos de peek/bell.
  - Integrar a suíte no `scripts/run_all_tests.mjs`.
  - Executar `npm test`, `npm run check` e `cargo check`.
  - **Gate**: 25/25 suítes passando, 0 erros de Svelte e 0 erros de Rust.
