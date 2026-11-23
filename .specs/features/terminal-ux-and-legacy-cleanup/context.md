# Terminal UX and Legacy Cleanup Context

**Gathered:** 2026-11-23
**Spec:** `.specs/features/terminal-ux-and-legacy-cleanup/spec.md`
**Status:** Ready for spec review

---

## Feature Boundary

Refatorar a barra de ações do terminal (`TerminalPanel.svelte`) movendo `Aprovar`, `Abortar` e `Limpar` para o rodapé com visibilidade contextual para `Aprovar` e `Abortar`, corrigir a renderização inicial de cores e cursor piscante do xterm na primeira abertura, remover completamente o VeuLab e o Chat IA (incluindo atualização da documentação), e adicionar diálogo de escolha entre modo Normal e Full Permission (com comando específico e aviso de cuidado) ao abrir qualquer uma das 4 CLIs de IA.

---

## Implementation Decisions

### Contexto de exibição de Aprovar e Abortar no rodapé
- Detecção automática por estado do PTY/stdout: `Aprovar` aparece apenas quando houver prompt de confirmação/decisão aguardando retorno; `Abortar` aparece apenas enquanto um comando estiver em execução sem retorno ao prompt.
- `Aprovar`, `Abortar` e `Limpar` ficam posicionados em uma barra inferior (rodapé) do painel do terminal, removendo duplicidades do topo.

### Escopo da limpeza de VeuLab e Chat IA
- Remoção completa: remover VeuLab (`TerminalVeuPanel` e switcher `xterm`/`VeuLab`), Chat IA (`AiAssistantPanel`, `AiWizardView`, `AiSettingsView`, `AiMessageRenderer`, `aiChatStore`, `aiProviders`, botões na TopBar/Sidebar/Terminal e atalho `Ctrl+L`) e atualizar `AGENTS.md` e documentação relacionada.

### Interface de escolha Normal vs Full Permission para as 4 IAs
- Card/Modal compacto de escolha ao clicar no botão da IA (`Claude`, `Antigravity`, `Muse`, `Codex`), mostrando os dois modos (Normal e Full Permission), o comando exato a ser executado e um alerta de cuidado para o modo Full Permission antes de injetar no terminal.

### Comandos exatos de Full Permission para as 4 IAs
- `Claude`: Normal = `claude` | Full Permission = `claude --dangerously-skip-permissions`
- `Antigravity`: Normal = `agy` | Full Permission = `agy --dangerously-skip-permissions`
- `Muse`: Normal = `muse` | Full Permission = `muse --yolo`
- `Codex`: Normal = `codex` | Full Permission = `codex --dangerously-bypass-approvals-and-sandbox`

### Agent's Discretion
- Padrões específicos de regex para detecção de prompt de confirmação e retorno ao prompt do shell (ex: PowerShell/CMD/Bash) ficam a critério da implementação e testes unitários.
- Remoção de comandos Rust órfãos exclusivos do Chat IA caso não tenham outro consumidor no projeto.

### Declined / Undiscussed Gray Areas → Assumptions
- Nenhuma área recusada; todas as 4 decisões foram respondidas pelo usuário.

---

## Specific References

- `src/lib/components/TerminalPanel.svelte`: Command Deck atual, inicialização xterm/WebGL, switcher VeuLab.
- `AGENTS.md`: Documentação de invariantes do terminal e remoção das seções de VeuLab e Chat IA.

---

## Deferred Ideas

- None - discussion stayed within feature scope.
