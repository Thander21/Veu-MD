# Backlog 3 — Limpeza (Ponto A), Fixes (Ponto C) e Essenciais Core (Ponto D)

> **Nota:** A análise dos módulos SDD/IDE (Ponto B) foi separada em `04-analise-modulos-sdd-ide.md` para decisão individual de corte ou manutenção.

---

## Ponto A — Remoção de Código Morto / Órfão (Aprovado e em Execução)

| ID | Item | Alvo | Status |
|---|---|---|---|
| **CLN-01** | Remover componente órfão `TerminalDecisionCard.svelte` | `src/lib/components/TerminalDecisionCard.svelte` | Em execução |
| **CLN-02** | Remover parser ANSI obsoleto pré-xterm | `src/lib/utils/ansiParser.ts` | Em execução |
| **CLN-03** | Remover shim `src/stores/terminalStore.ts` e modelo legado `CommandBlock` / `appendBlockWithRingBuffer` | `src/stores/terminalStore.ts`, `src/lib/stores/terminalStore.ts`, `scripts/test_ipc_and_ringbuffer.mjs` | Em execução |
| **CLN-04** | Remover `ai_cmd.rs` (nunca usado + viola não-interceptação) e registro em `lib.rs` | `src-tauri/src/commands/ai_cmd.rs`, `commands/mod.rs`, `lib.rs`, `src/types/ipc.ts` | Em execução |
| **CLN-05** | Remover comandos IPC nunca invocados (`open_external_terminal`, `save_custom_theme`, `load_custom_themes`) | `src-tauri/src/commands/pty_cmd.rs`, `theme_cmd.rs`, `commands/mod.rs`, `lib.rs`, `src/types/ipc.ts` | Em execução |
| **CLN-06** | Remover scripts de teste órfãos fora de `run_all_tests.mjs` | `scripts/test_ai_chat_ux_and_robustness.mjs`, `test_ai_native_chat.mjs`, `test_ai_wizard_and_providers.mjs`, `test_chat_drawer.mjs`, `test_terminal_veu_lab.mjs` | Em execução |

---

## Ponto C — Correções de Bugs e Violações de `AGENTS.md` (Aprovado e em Execução)

| ID | Correção | Alvo (`arquivo:linha`) | Status |
|---|---|---|---|
| **FIX-01** | Renderizar botão `Aprovar (y)` no rodapé contextual do terminal quando `footerState.showApprove` for `true`, enviando `y\r` ao PTY ativo | `src/lib/components/TerminalPanel.svelte:1201-1228` | Em execução |
| **FIX-02** | Assinar evento `term-exit-{termId}` do backend para limpar `runningBySession` e marcar/encerrar sessão finalizada | `src/lib/components/TerminalPanel.svelte:674`, `pty_cmd.rs:146` | Em execução |
| **FIX-03** | Corrigir `handleSmartPaste` para reconhecer `*italic*` / `_italic_` e converter `[[wiki-links]]` na colagem | `src/lib/editor/proseMirrorSetup.ts:707-722` | Em execução |
| **FIX-04** | Substituir delay cego de `2800ms` por envio no primeiro output do PTY (com fallback de timeout máximo) | `src/lib/components/TerminalPanel.svelte:83-90` | Em execução |
| **FIX-05** | Carregar código-fonte XML no `ImageViewer.svelte` via `fsService.readTextFile` quando `src` for `asset:` | `src/lib/components/ImageViewer.svelte:34-46` | Em execução |
| **FIX-06** | Adicionar `tabindex="-1"` e handler `Escape` no `recent-popover` (`role="dialog"`) | `src/lib/components/ProjectSidebar.svelte:204-214` | Em execução |
| **FIX-07** | Remover prop morta `onSubmitDecision` / `handleTerminalDecisionSubmit` se não utilizada | `src/App.svelte:1010-1056, 2063`, `TerminalPanel.svelte:49` | Em execução |

---

## Ponto D — Essenciais Faltando no Escopo Core (Aprovado e em Execução)

| ID | Feature Essencial | Alvo | Status |
|---|---|---|---|
| **FEAT-01** | Botão/Popover de Inserir/Editar Link `[texto](url)` na `TopBar` | `src/lib/components/TopBar.svelte`, `src/lib/editor/proseMirrorSetup.ts` | Em execução |
| **FEAT-02** | Botão de Inserir Imagem Local na `TopBar` (copia para `./assets/` via seletor nativo) | `src/lib/components/TopBar.svelte`, `src/App.svelte` | Em execução |
| **FEAT-03** | Flush de `autoSaveTimeouts` em `onCloseRequested` + aviso visível de erro ao falhar `saveTab` | `src/App.svelte` | Em execução |
| **FEAT-04** | `QuickOpenModal` (`Ctrl+P`) abrindo também arquivos de código suportados pelo `CodeViewer` | `src/lib/components/QuickOpenModal.svelte:32` | Em execução |
