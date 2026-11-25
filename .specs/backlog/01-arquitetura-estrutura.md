# Backlog 1 — Estrutura e Arquitetura (Veu MD)

> **Status:** Aprovado para execução  
> **Baseline:** `svelte-check` (0 erros/avisos) · `test:unit` (25/25) · `cargo check` (OK)

---

## Itens Priorizados

### [ARCH-01] Unificar contratos IPC (`IpcCommandMap` + `FileNode`)
- **Prioridade:** Alta
- **Alvos:**
  - `src/types/ipc.ts` (L6–12, L52–169)
  - `src/lib/types.ts` (L1–7)
  - `src-tauri/src/lib.rs` (L19–48)
  - `src/lib/services/fsService.ts` (L49–85)
  - `src/lib/services/guardrailsService.ts` (L14–24)
- **Problema:** `lib.rs` registra 28 comandos, mas `IpcCommandMap` só declara 22; `FileNode` está duplicado com optionalidade divergente; serviços chamam `invoke()` sem tipagem forte.
- **Critério de Aceite:**
  - Adicionar os comandos ativos faltantes (`move_entry`, `duplicate_entry`, `reveal_in_explorer`, `get_workspace_diff`, `rollback_file_changes`) ao `IpcCommandMap` (e remover os comandos mortos que forem cortados em `CLN-04`/`CLN-05`).
  - Criar helper `ipcInvoke<K extends keyof IpcCommandMap>()` em `src/types/ipc.ts` e adotá-lo em `fsService.ts`.
  - Consolidar `FileNode` em uma única fonte de verdade.

### [ARCH-02] Blindagem de Path Traversal no Backend Rust
- **Prioridade:** Alta
- **Alvos:**
  - `src-tauri/src/commands/fs_cmd.rs` (L670–701 `rollback_file_changes` e comandos de I/O)
- **Problema:** `rollback_file_changes` faz `root.join(&file_path)` sem rejeitar `..` ou validar contenção canônica antes de `fs::remove_file` / `fs::remove_dir_all`.
- **Critério de Aceite:**
  - Extrair helper `validate_path_in_workspace(root, target)` com canonicalização e bloqueio de `..`.
  - Aplicar em `rollback_file_changes` e validar cobertura com teste unitário Rust (`cargo test`).

### [ARCH-03] Conectar `App.svelte` diretamente ao `projectStore.ts`
- **Prioridade:** Alta
- **Alvos:**
  - `src/lib/stores/projectStore.ts` (L4–6)
  - `src/App.svelte` (L64–68, L319–347, L801–811)
- **Problema:** `App.svelte` copia stores para `let` locais e sincroniza manualmente via `$:` mutando itens in-place.
- **Critério de Aceite:**
  - Consumir `$openProjects`, `$activeProjectId`, `$recentProjects` diretamente do store sem cópias paralelas nem bloco `$:` de sincronização circular.

### [ARCH-04] Decompor `src/App.svelte` (2.438 linhas)
- **Prioridade:** Média-Alta
- **Alvos:**
  - `src/App.svelte` (L163–264 modais, L1416–1606 abas/auto-save, L1540 `querySelector`)
- **Problema:** Monólito concentra estado global, timers, modais, split-view e atalhos.
- **Critério de Aceite:**
  - Extrair `src/lib/stores/tabStore.ts` (gestão de abas + `Map` de timers de auto-save).
  - Extrair `src/lib/stores/modalStore.ts` (fila/estado de modais com `Promise`).
  - Substituir `document.querySelector('.editor-pane')` por `bind:this`.

### [ARCH-05] Debounce e supressão de self-write no `watcher_cmd.rs`
- **Prioridade:** Média-Alta
- **Alvos:**
  - `src-tauri/src/commands/watcher_cmd.rs` (L6–40)
  - `src/App.svelte` (L792–798, L1442)
- **Problema:** `notify` emite `file-changed-externally` sem debounce a cada evento do SO, inclusive durante `saveTab`.
- **Critério de Aceite:**
  - Debounce de 200–300ms no watcher e supressão de eventos disparados imediatamente após gravação do próprio editor.

### [ARCH-06] Corrigir Split View (`focusedPane`)
- **Prioridade:** Média
- **Alvos:**
  - `src/App.svelte` (L1837, L1862, L1895–2047)
- **Problema:** Editor secundário recebe callbacks vazios (`() => {}`) e a `TopBar` só controla o editor primário.
- **Critério de Aceite:**
  - Rastrear `focusedPane: 'primary' | 'secondary'` e rotear `TopBar` e `FindReplaceBar` para a `EditorView` ativa.

### [ARCH-07] Tornar comandos FS/Git pesados `async` (`spawn_blocking`)
- **Prioridade:** Média
- **Alvos:**
  - `src-tauri/src/commands/fs_cmd.rs` (L19–29 `read_dir_tree`, L375–482 `search_in_files`, L573–667 `get_workspace_diff`)
- **Problema:** Comandos síncronos bloqueiam a thread de comandos Tauri (incluindo `thread::sleep` em `read_dir_tree`).
- **Critério de Aceite:**
  - Converter para `async fn` executando I/O pesado em `tauri::async_runtime::spawn_blocking`.
