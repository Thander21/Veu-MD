# Data Safety and Terminal On Demand Tasks

**Approved**: 2026-12-30 - user: "aprovado, pode começar a implementação"
**Slice gate**: `npm test && npm run check && npx playwright test --reporter=list`
**Run unit**: `node scripts/test_data_safety_terminal.mjs`
**Run rust**: `"$USERPROFILE/.cargo/bin/cargo.exe" test --manifest-path src-tauri/Cargo.toml -- --nocapture`
**Run e2e**: `npx playwright test tests/e2e/specs/08_data_safety.spec.ts tests/e2e/specs/09_terminal_on_demand.spec.ts --reporter=list`
**Run live**: `npm run build:release && node scripts/live_terminal_safety.mjs && node scripts/measure_boot_memory.mjs`
**Build**: `npm run build; npm run check; "$USERPROFILE/.cargo/bin/cargo.exe" clippy --manifest-path src-tauri/Cargo.toml; npm test; "$USERPROFILE/.cargo/bin/cargo.exe" test --manifest-path src-tauri/Cargo.toml; npx playwright test`

## Slices

- [x] **S1** Cada texto é gravado no arquivo em que foi digitado - SAFE-01, SAFE-02
  Where: `Editor.svelte`, `CodeViewer.svelte`, `App.svelte`, `mockIpc.ts`, novo `08_data_safety.spec.ts`; repoint `test_performance_refactoring.mjs:91-92`, `test_escopo_fixes_e_essenciais.mjs:139`
- [x] **S2** Troca para `.txt`, dois painéis e imagem colada - SAFE-03, SAFE-04, SAFE-05
  Where: `Editor.svelte`, `App.svelte`
- [x] **S3** Renomear e criar não sobrescrevem - SAFE-14, SAFE-15, SAFE-16
  Where: `fs_cmd.rs`, `fsService.ts`, `ipc.ts`, `App.svelte`; repoint `test_templates.mjs:136`, `test_wiki_links.mjs:82`
  Gate also runs: `"$USERPROFILE/.cargo/bin/cargo.exe" test --manifest-path src-tauri/Cargo.toml`
- [x] **S4** Reverter não apaga nem esconde erro - SAFE-10, SAFE-11, SAFE-12, SAFE-13
  Where: `fs_cmd.rs`
  Gate also runs: `"$USERPROFILE/.cargo/bin/cargo.exe" test --manifest-path src-tauri/Cargo.toml`
- [x] **S5** Arquivo de codificação inválida não abre nem é sobrescrito - SAFE-17, SAFE-18
  Where: `fs_cmd.rs`, `App.svelte`, `projectTabs.ts`
  Gate also runs: `"$USERPROFILE/.cargo/bin/cargo.exe" test --manifest-path src-tauri/Cargo.toml`
- [x] **S6** Mudança externa chega ao editor - SAFE-07, SAFE-22
  Where: `Editor.svelte`, `App.svelte`, `watcher_cmd.rs`; repoint `test_performance_refactoring.mjs:78-86` e o teste Rust do watcher
  Gate also runs: `"$USERPROFILE/.cargo/bin/cargo.exe" test --manifest-path src-tauri/Cargo.toml`
- [x] **S7** Conflito com o disco é perguntado - SAFE-19, SAFE-20, SAFE-21
  Where: `fs_cmd.rs`, `App.svelte`, `modalStore.ts`, `VeuModal.svelte`
  Gate also runs: `"$USERPROFILE/.cargo/bin/cargo.exe" test --manifest-path src-tauri/Cargo.toml`
- [x] **S8** Falha ao salvar, renomear, mover e excluir com abas abertas - SAFE-06, SAFE-08, SAFE-09
  Where: `App.svelte`, `projectTabs.ts`
- [x] **S9** Terminal só quando aberto - TERM-08, TERM-09, TERM-10, TERM-11
  Where: `projectStore.ts`, `App.svelte`, `TerminalPanel.svelte`, novo `09_terminal_on_demand.spec.ts`
- [x] **S10** Estado por projeto e teto de memória - TERM-12, TERM-13
  Where: `scripts/measure_boot_memory.mjs`
- [x] **S11** O Veu sabe quando o shell está parado - TERM-01, TERM-02, TERM-03, TERM-04
  Where: `pty_cmd.rs`, `shellState.ts`, `terminalStore.ts`, `TerminalPanel.svelte`, `scripts/live_terminal_safety.mjs`
  Gate also runs: `"$USERPROFILE/.cargo/bin/cargo.exe" test --manifest-path src-tauri/Cargo.toml`
- [x] **S12** Lazy em todos os projetos - TERM-05, TERM-06, TERM-07
  Where: `TerminalPanel.svelte`, `AGENTS.md`; repoint `test_terminal_lazy_suspend.mjs:54`

## Handoff

**Settled mid-build:** TERM-12: teto de memória no início passa de 120 MB para 200 MB, e a medição mostra o que consome - user: "teto de 200 mas vamso sempre entendendo o que esta consumindo"
**Dispatched:** Verifier em f03df20 - returned
**Walked:** 2026-12-30, no exe de release. Arquivos: pasta descartável com git; editar e trocar de aba, mudança externa, conflito, renomear para nome existente, renomear com edição pendente, arquivo latin1, reversão com `index.lock` e sem ele, fechar a janela com edição: cada arquivo terminou com o texto esperado, a menos da quebra de linha final, removida pelo serializador como antes (BL-015). Terminal: projeto salvo com ele aberto inicia sem shell e sem painel, o primeiro clique abre um shell, e o reinício volta com ele fechado.
