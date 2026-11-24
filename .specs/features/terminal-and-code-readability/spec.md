# Terminal Visuals, Scroll & Code Readability Specification

**Approved**: 2026-11-24 - user: "ok"

## Problem Statement

Dois conjuntos de problemas afetam a usabilidade diária no Veu MD:
1. **Terminal xterm.js (cores, scroll e card de perguntas):**
   - O primeiro terminal abre em Windows PowerShell 5.1 sem `TERM`/`COLORTERM`/UTF-8 no PTY, deixando CLIs como `agy` com blocos monocromáticos.
   - A barra de rolagem do terminal volta para o início durante o uso/streaming, obrigando o usuário a rolar manualmente para baixo para acompanhar a saída.
   - O `TerminalDecisionCard` fica preso no topo do terminal e dispara falsos positivos sempre que há qualquer lista na saída da CLI, atrapalhando a visualização e a resposta direta no terminal.
2. **Leitura de arquivos texto/código (`CodeViewer.svelte`):**
   - Arquivos `.json`, `.ts`, `.html` e demais extensões aparecem sem cor porque `.cm-content` e `.cm-line` em `CodeViewer.svelte` usam `color: ... !important`, anulando o `oneDarkHighlightStyle` que já está instalado no bundle.
   - Arquivos minificados exigem formatação manual, e extensões comuns de texto/configuração (`.txt`, `.log`, `.toml`, `.sql`, `.sh`, `.ps1`) carecem de suporte visual leve.

## Goals

- [ ] Garantir TrueColor (24-bit), UTF-8, shell limpo (`pwsh.exe` ou `powershell.exe -NoLogo`) e fontes com suporte a blocos Unicode no primeiro terminal.
- [ ] Manter o scroll do terminal ancorado ao rodapé durante streaming/redimensionamento quando o usuário estiver acompanhando ao vivo, respeitando rolagem manual para cima.
- [ ] Remover o `TerminalDecisionCard` preso no topo e seus falsos positivos de lista, deixando a resposta de perguntas diretamente na CLI.
- [ ] Restaurar o syntax highlighting de código no `CodeViewer.svelte` com **0 KB** de dependências novas (reaproveitando `@codemirror/theme-one-dark` e `@codemirror/lang-*` já presentes) e oferecer leitura formatada não-destrutiva.

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| --- | --- |
| Inteligência de validação de harness por IA e templates SDD/Agents/Skills | Adiada pelo usuário para uma spec separada dedicada para análise aprofundada. |
| Novas dependências pesadas de syntax highlighting ou formatadores (Prettier, Biome, Shiki) | Viola a invariante Zero-Bloat; os pacotes `@codemirror/lang-*` e `@codemirror/theme-one-dark` já existem no projeto e `codeFormatter.ts` é TS puro. |
| Pop-up complexo de NLP para extrair perguntas arbitrárias da CLI | Substituído por interação 100% nativa na própria CLI dentro do PTY. |

---

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Banner e shell padrão do primeiro terminal no Windows | Priorizar `pwsh.exe` (PowerShell 7+) quando instalado ou `powershell.exe -NoLogo`, configurando UTF-8 e TrueColor no PTY | Reduz ruído visual inicial mantendo 100% de compatibilidade com scripts Windows e PSReadLine. | y |
| Card de perguntas/decisões no topo do terminal (`TerminalDecisionCard`) | Remover completamente o `TerminalDecisionCard` e seu parser de listas do `TerminalPanel.svelte`, mantendo resposta direta na CLI e apenas o botão contextual `Aprovar (y)` no rodapé para prompts explícitos `[y/N]`/`(y/n)` | Elimina falsos positivos em listas, evita elemento preso no topo e segue a invariante de Não-Interceptação do `AGENTS.md`. | y |
| Cores de linguagem no `CodeViewer.svelte` | Usar as cores próprias de sintaxe de cada linguagem via `@codemirror/theme-one-dark` (já instalado no bundle, sem peso extra), removendo o `!important` de `.cm-line`/`.cm-content` | Entrega coloração real por linguagem com custo zero de tamanho de bundle. | y |
| Auto-formatação na leitura de JSON/HTML minificados no `CodeViewer` | Auto-formatar apenas na visualização (sem gravar no disco até o usuário clicar em Salvar/Editar) para arquivos minificados (<500KB), com toggle rápido "Original / Formatado" | Facilita leitura imediata sem causar diffs indesejados no Git. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Terminal TrueColor, UTF-8 e Fontes Alinhadas no Cold Start ⭐ MVP

**User Story**: As a developer opening the Veu MD terminal and running interactive AI CLIs (`agy`, `claude`, `muse`, `codex`), I want TrueColor ANSI support, UTF-8 encoding, clean PowerShell startup, and aligned block-character fonts from the first terminal session so that banners and TUI layouts render cleanly.

**Why P1**: O terminal é a interface principal com as CLIs; abrir sem TrueColor ou UTF-8 corrompe a visualização logo no primeiro uso.

**Acceptance Criteria**:

1. WHEN `spawn_terminal` cria uma nova sessão PTY em `src-tauri/src/commands/pty_cmd.rs` THEN the system SHALL definir `TERM=xterm-256color`, `COLORTERM=truecolor`, `FORCE_COLOR=1` e `CLICOLOR=1` no `CommandBuilder`.
2. WHEN o sistema operacional for Windows e `spawn_terminal` iniciar o shell padrão THEN the system SHALL priorizar `pwsh.exe` (com `-NoLogo`) se disponível no PATH ou `powershell.exe -NoLogo`, configurando encoding UTF-8 no ambiente PTY.
3. The `TerminalPanel.svelte` SHALL configurar `fontFamily` priorizando fontes com suporte a box-drawing e blocos Unicode (`'Cascadia Mono', 'Cascadia Code', 'JetBrains Mono', 'Fira Code', 'Consolas', monospace`) e ativar o `Unicode11Addon` no primeiro render.
4. IF o contexto WebGL do terminal sofrer perda (`onContextLoss`) THEN the system SHALL descartar o `WebglAddon` e manter a renderização TrueColor ativa via fallback Canvas/DOM.

**Independent Test**: Abrir o primeiro terminal no Windows, executar `agy` ou um teste ANSI 24-bit e verificar TrueColor e blocos Unicode alinhados sem banner verboso.

---

### P1: Auto-Scroll Estável e Remoção do Card de Perguntas Preso ⭐ MVP

**User Story**: As a developer watching live CLI output and answering prompts in the terminal, I want the scrollbar to stay anchored at the bottom while streaming and to answer CLI prompts directly inside the terminal without a sticky card popping up on every list so that I never lose my place or get distracted by false positives.

**Why P1**: Ter que ficar descendo a barra de rolagem manualmente e ter um card falso preso no topo bloqueando a visão quebra completamente o fluxo de uso contínuo da CLI.

**Acceptance Criteria**:

1. WHILE o usuário estiver no final do buffer do terminal (`viewportY >= baseY - 1`), WHEN novos dados chegarem via `term-output-{id}` ou ocorrer `fitAddon.fit()` / troca de aba / reabertura do painel THEN the `TerminalPanel.svelte` SHALL manter o viewport ancorado no final (`scrollToBottom()`) sem voltar para o início.
2. WHILE o usuário tiver rolado manualmente para cima para inspecionar histórico anterior, WHEN novos dados chegarem via `term-output-{id}` THEN the `TerminalPanel.svelte` SHALL preservar a posição atual de leitura do usuário sem puxar a barra para o início ou para o fim até que o usuário retorne ao final ou envie entrada no terminal.
3. The `TerminalPanel.svelte` SHALL remover o componente `TerminalDecisionCard` e a detecção automática de listas (`parseTerminalDecisionPrompt`), permitindo que toda pergunta ou lista da CLI seja respondida diretamente no prompt do terminal.
4. WHILE um prompt explícito de confirmação (`[y/N]`, `(y/n)`, `[Y/n]`, `Confirmar?`, `Aprovar?`) estiver na cauda recente do terminal THEN the `TerminalPanel.svelte` SHALL exibir apenas o botão contextual `Aprovar (y)` no rodapé do terminal.

**Independent Test**: Rodar um comando com saída longa (>200 linhas) e listas numeradas no terminal; confirmar que nenhum card aparece no topo e que a barra de rolagem acompanha o final automaticamente sem voltar ao topo.

---

### P1: Syntax Highlighting por Linguagem e Leitura Formatada no CodeViewer ⭐ MVP

**User Story**: As a user opening `.json`, `.ts`, `.html`, `.txt` and other code/config files in Veu MD, I want accurate language syntax colors (without adding heavy dependencies) and readable formatting for minified files so that inspecting project files is effortless.

**Why P1**: Os pacotes de linguagem e o tema `oneDark` já estão no bundle do Veu MD, mas um `!important` no CSS do `CodeViewer.svelte` anula todas as cores.

**Acceptance Criteria**:

1. The `CodeViewer.svelte` SHALL remover `color: ... !important` de `.cm-content` e `.cm-line` em `veuCodeTheme`, permitindo que as cores de sintaxe de cada linguagem (`oneDarkHighlightStyle` em temas escuros e paleta de alto contraste em temas claros) sejam renderizadas.
2. WHEN um arquivo `.json`, `.jsonc`, `.ts`, `.tsx`, `.js`, `.jsx`, `.html`, `.css`, `.rs`, `.py`, `.yaml`, `.yml` for aberto THEN the `CodeViewer.svelte` SHALL aplicar o highlight de linguagem correspondente sem adicionar novas dependências npm pesadas.
3. WHEN um arquivo `.json` ou `.html` minificado (<500 KB) for aberto no `CodeViewer.svelte` THEN the system SHALL exibir a visualização formatada automaticamente via `codeFormatter.ts` sem alterar o conteúdo do arquivo no disco, oferecendo um toggle rápido `Formatado / Original`.
4. IF um arquivo possuir sintaxe inválida que impeça a formatação automática THEN the `CodeViewer.svelte` SHALL exibir o conteúdo original integralmente sem erros bloqueantes.

**Independent Test**: Abrir `package.json`, um `.ts`, um `.html` e um `.json` minificado no Veu MD; verificar cores distintas de sintaxe por linguagem e formatação visual imediata sem sujar o arquivo no disco.

---

## Edge Cases

- IF um arquivo de código exceder 1 MB WHEN aberto no `CodeViewer.svelte` THEN the system SHALL pular a auto-formatação inicial para manter abertura rápida (<100ms), preservando o syntax highlighting e o botão manual **Formatar**.
- IF o terminal receber saída com sequências de controle de tela alternativa (TUI como `agy` ou `claude`) WHEN redimensionado ou alternado entre abas THEN the `TerminalPanel.svelte` SHALL evitar `scrollToBottom()` forçado que desloque o cursor da aplicação TUI ativa.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| TERM-01 | P1: Terminal TrueColor, UTF-8 e Fontes Alinhadas | Execute | Pending |
| TERM-02 | P1: Auto-Scroll Estável e Remoção do Card Preso | Execute | Pending |
| CODE-01 | P1: Syntax Highlighting por Linguagem e Leitura Formatada | Execute | Pending |

---

## Checks

**Build**: `npm run check; npm test; cargo check --manifest-path src-tauri/Cargo.toml`
**Run unit**: `node scripts/test_terminal_ux_and_cleanup.mjs`
**Run code**: `node scripts/test_code_viewer.mjs`

**C1** - `pty_cmd.rs` define `TERM=xterm-256color`, `COLORTERM=truecolor`, `FORCE_COLOR=1`, `CLICOLOR=1` e prioriza `pwsh.exe` / `-NoLogo` com UTF-8 (TERM-01, AC 1-2)
Proof: `cargo test --manifest-path src-tauri/Cargo.toml pty_env`

**C2** - `TerminalPanel.svelte` usa fontes Unicode (`Cascadia Mono`/`Cascadia Code`) e `Unicode11Addon` (TERM-01, AC 3-4)
Proof: run unit | ✓

**C3** - `TerminalPanel.svelte` mantém auto-scroll ancorado sem voltar ao início e remove `TerminalDecisionCard` preso no topo (TERM-02, AC 1-4)
Proof: run unit | ✓

**C4** - `CodeViewer.svelte` remove `color: ... !important` de `.cm-content`/`.cm-line`, aplica cores por linguagem em temas claros/escuros e formata leitura não-destrutiva (CODE-01, AC 1-4)
Proof: run code | ✓
