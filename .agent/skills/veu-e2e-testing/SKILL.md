---
name: veu-e2e-testing
description: >-
  Run and extend Playwright E2E screen tests for Veu MD using Vite + Tauri v2 mockIPC.
  Use when adding, debugging, or running Playwright UI tests in tests/e2e/.
---

# Veu MD Playwright E2E Testing

## Execution
- Run full suite: `npm run test:e2e` (or `npx playwright test --reporter=list`)
- Run single spec: `npx playwright test tests/e2e/specs/<spec>.spec.ts --reporter=list`

## Key Invariants (`tests/e2e/fixtures/mockIpc.ts`)
1. **External Fonts**: Always abort `https://fonts.googleapis.com/**` and `https://fonts.gstatic.com/**` and navigate with `{ waitUntil: 'domcontentloaded' }` so headless Chromium never stalls on font fetches.
2. **Project Storage Shape**: Seed `veu_open_projects` with full `ProjectWorkspace` fields (`tabs`, `isMarkdown`, `terminalOrientation`, `terminalOpen`, `terminalMaximized`, `lastOpenedAt`).
3. **xterm.js WebGL**: In Chromium, `WebglAddon` renders the cursor onto `<canvas>` rather than a DOM `.xterm-cursor-layer`; assert `.xterm .xterm-screen` and `getByRole('textbox', { name: 'Terminal input' })`.
4. **Mermaid Async Render**: Allow up to `15_000ms` for the first async `mermaid.render` SVG output.
