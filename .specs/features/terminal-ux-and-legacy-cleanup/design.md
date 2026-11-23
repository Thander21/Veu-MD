# Terminal UX and Legacy Cleanup Design

**Spec**: `.specs/features/terminal-ux-and-legacy-cleanup/spec.md`
**Status**: Approved

---

## Architecture Overview

A refatoração consolida o `xterm.js` como motor único de terminal, extrai a lógica pura de estado contextual e catálogo de modos das 4 CLIs de IA para `src/lib/utils/terminalContext.ts` (testável em camada pura), move `Aprovar`, `Abortar` e `Limpar` para o rodapé de `TerminalPanel.svelte`, corrige o ciclo de renderização inicial do `xterm.js` + `WebglAddon`, adiciona o modal de seleção Normal vs Full Permission (`AiLaunchModal.svelte`) e remove os módulos legados de VeuLab e Chat IA, atualizando `AGENTS.md`.

```mermaid
flowchart TD
    A[TerminalPanel.svelte] --> B[terminalContext.ts]
    A --> C[AiLaunchModal.svelte]
    B --> D[Footer Contextual: Aprovar / Abortar / Limpar]
    B --> E[AI_CLI_LAUNCH_MODES: 4 CLIs]
    A --> F[xterm.js + WebglAddon + Theme Sync]
```

### Conformidade com Project Decisions (`.specs/STATE.md`)
- Conforme **AD-004** e **AD-011**: mantém sessões `xterm.js` isoladas por projeto sem desmontar nós DOM ao ocultar.
- Atualiza **AD-017** / **AD-023**: consolida `xterm.js` como motor único removendo o VeuLab (`TerminalVeuPanel.svelte`).

### Risks & Concerns
- **Fragile code (WebGL texture atlas na primeira abertura)**: `WebglAddon` pode inicializar antes de o contêiner e fontes estarem pintados, deixando cores/cursor invisíveis. *Mitigação*: re-sincronizar `options.theme`, `options.cursorBlink`, `clearTextureAtlas()`, `refresh()` e `focus()` após `visible` + dimensões positivas + `document.fonts.ready`.
- **Test coverage gaps (suítes obsoletas)**: `scripts/run_all_tests.mjs` referencia suítes de VeuLab e Chat IA que serão removidas. *Mitigação*: remover entradas obsoletas de `run_all_tests.mjs` e adicionar suíte dedicada para `terminalContext.ts` e limpeza.

---

## Code Reuse Analysis

### Existing Components to Leverage
| Component | Location | How to Use |
| --- | --- | --- |
| `parseTerminalDecisionPrompt`, `stripAnsiSequences` | `src/lib/utils/adrAndChecklist.ts` | Reutilizar para limpar ANSI e detectar prompts de decisão/confirmação |
| `getXtermTheme` / `terminalTheme.ts` | `src/lib/components/TerminalPanel.svelte` | Aplicar paleta de tema ativa no `xterm.js` |
| `TerminalDecisionCard.svelte` | `src/lib/components/TerminalDecisionCard.svelte` | Padrão visual de card compacto e acessível no terminal |

---

## Components

### `src/lib/utils/terminalContext.ts`
- **Purpose**: Regras puras para visibilidade contextual de `Aprovar` e `Abortar` no rodapé e catálogo das 4 CLIs de IA (Normal vs Full Permission + aviso).
- **Interfaces**:
  - `AI_CLI_LAUNCH_MODES`: catálogo para `claude`, `agy`, `muse`, `codex`
  - `detectConfirmationPrompt(rawTail: string): boolean`
  - `detectPromptIdle(rawTail: string): boolean`
  - `resolveFooterActionsState(input): { showApprove: boolean; showAbort: boolean; showClear: boolean }`
- **Reuses**: `stripAnsiSequences` de `adrAndChecklist.ts`

### `src/lib/components/AiLaunchModal.svelte`
- **Purpose**: Modal compacto acessível (`role="dialog"`, `tabindex="-1"`, `Escape` fecha) exibindo modo Normal, modo Full Permission, comando exato e alerta de cuidado ao clicar em uma das 4 IAs.
- **Interfaces**:
  - Props: `providerId: AiCliId | null`, `onSelectMode(command: string)`, `onClose()`

### `src/lib/components/TerminalPanel.svelte`
- **Purpose**: Motor único `xterm.js`, rodapé contextual (`Aprovar`, `Abortar`, `Limpar`), abertura do `AiLaunchModal`, e fix de cores/cursor na primeira abertura.
