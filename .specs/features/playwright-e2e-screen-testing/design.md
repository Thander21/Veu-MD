# Playwright E2E Screen Testing Design

**Spec**: `.specs/features/playwright-e2e-screen-testing/spec.md`
**Status**: Approved

---

## Architecture Overview

A suíte E2E executa `@playwright/test` em Chromium headless contra o servidor Vite (`http://localhost:1420`) com um script de inicialização (`page.addInitScript`) que injeta `window.__TAURI_INTERNALS__` em memória (`mockIpc.ts` + `sampleWorkspace.ts`), interceptando chamadas IPC (`invoke`, `transformCallback`, `event.listen`/`emit`) sem depender de compilação Rust ou I/O real em disco.

```mermaid
flowchart LR
    PW[Playwright Chromium] -->|page.addInitScript| MOCK[window.__TAURI_INTERNALS__]
    PW -->|http://localhost:1420| VITE[Vite + Svelte 5 App]
    VITE -->|invoke / listen| MOCK
    MOCK -->|sampleWorkspace| MEM[In-Memory FS & PTY]
```

### Conformidade com Project Decisions (`.specs/STATE.md`)
- Conforme **AD-001 / AD-002**: Mantém zero-bloat no binário de produção (`@playwright/test` apenas em `devDependencies`).
- Conforme **AD-042**: Atualiza `.specs/backlog/BL-008-playwright-e2e-screen-testing.md` ao concluir.

### Risks & Concerns
- **Tauri v2 Event System (`@tauri-apps/api/event`)**: O `listen()` do Tauri v2 usa `transformCallback` e `plugin:event|listen` via `__TAURI_INTERNALS__.invoke`. *Mitigação*: implementar `transformCallback`, `callbacks` map e `emitMockEvent(event, payload)` no `mockIpc.ts` para disparar eventos como `term-output-{id}` nos testes.

---

## Code Reuse Analysis

### Existing Components to Leverage
| Component | Location | How to Use |
| --- | --- | --- |
| Tauri IPC contracts | `src/types/ipc.ts` | Espelhar nomes e formatos de retorno dos comandos Rust (`read_dir_tree`, `read_text_file`, `spawn_terminal`, etc.) |
| `scripts/test_chat_drawer.mjs` (legado) | `scripts/test_chat_drawer.mjs` | Substituir `test:e2e` no `package.json` pelo Playwright oficial |

---

## Components

### `playwright.config.ts`
- **Purpose**: Configurar projeto Chromium `1280x800`, `webServer` (`npm run dev -- --port 1420`), `baseURL: http://localhost:1420`, `tests/e2e/specs`.

### `tests/e2e/fixtures/mockIpc.ts` & `sampleWorkspace.ts`
- **Purpose**: Simular `window.__TAURI_INTERNALS__` com 2 projetos em memória (arquivos `.md` com KaTeX/Mermaid, `.rs`, `.py`, `.yaml`) e controle de eventos PTY (`__emitTauriEvent`).
