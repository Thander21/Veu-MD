# Playwright E2E Screen Testing Context

**Gathered:** 2026-11-23
**Spec:** `.specs/features/playwright-e2e-screen-testing/spec.md`
**Status:** Ready for spec review

---

## Feature Boundary

Implementar a suíte automatizada de testes E2E de tela com `@playwright/test` (Chromium) contra o Vite dev server (`http://localhost:1420`) com interceptação IPC do Tauri v2 (`window.__TAURI_INTERNALS__` / `mockIPC`), cobrindo os 5 cenários de tela do `BL-008`: Editor WYSIWYG, Multi-Projetos/Abas, Split View & Modo Zen, Terminal xterm + Rodapé Contextual + `AiLaunchModal` das 4 IAs, e Leitor CodeMirror 6.

---

## Implementation Decisions

### Atualização de E2E-SCREEN-04 (Terminal UX no lugar do Chat IA removido)
- Substituir o cenário legado de Chat IA (`Ctrl+L`) pelos testes do novo Terminal UX: abertura com `Ctrl+'`, `.xterm-cursor-layer` visível com `z-index: 3`, rodapé contextual (`Aprovar`, `Abortar`, `Limpar`) e abertura do `AiLaunchModal` (Normal vs Full Permission + aviso de cuidado) ao clicar nas 4 IAs.

### Instalação e Scripts de Execução
- Instalar `@playwright/test` + browser Chromium como `devDependency` e substituir o script legado `test:e2e` (`node scripts/test_chat_drawer.mjs`) por `playwright test` no `package.json`, além de adicionar `test:e2e:ui` e `test:e2e:headed`.

### Agent's Discretion
- Detalhes da estrutura do mock IPC (`mockIpc.ts` e `sampleWorkspace.ts`) e organização dos helpers de página para manter execução rápida (< 15s) e determinística sem compilação Rust.

### Declined / Undiscussed Gray Areas → Assumptions
- Nenhuma área recusada; todas as decisões foram confirmadas pelo usuário.

---

## Specific References

- `.specs/backlog/BL-008-playwright-e2e-screen-testing.md`: Escopo base dos 5 cenários E2E.
- `AGENTS.md`: Invariantes de WYSIWYG, Zen Mode, Terminal xterm, CodeViewer e `AiLaunchModal`.

---

## Deferred Ideas

- None - discussion stayed within feature scope.
