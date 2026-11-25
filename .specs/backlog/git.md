# Backlog Git — SCP-02 (Git Diff Audit & Ghost Diff)

> **Origem:** Análise `/grill-me` (Ponto B — `SCP-02`, decisão adiada para etapa dedicada).

---

### [SCP-02] Git Diff Audit & Ghost Diff
- **Arquivos atuais:**
  - `src/lib/components/AuditDiffModal.svelte`
  - `src/lib/components/GhostDiffViewer.svelte`
  - `src/lib/stores/diffAuditStore.ts`
  - `src-tauri/src/commands/fs_cmd.rs` (`get_workspace_diff`, `rollback_file_changes`)
  - `scripts/test_filewatcher_ghost_diff_audit_panel.mjs`
- **Benefício:** Permite visualizar alterações Git do workspace e fazer rollback de arquivos direto pela UI sem abrir terminal.
- **Problemas / Débitos técnicos atuais:**
  1. **Triggers automáticos custosos:** executa `git status` + loop de `git diff` por arquivo a cada `window.focus`, `saveTab` e troca de pasta, causando travamentos perceptíveis em repositórios médios/grandes.
  2. **Otimização `PERF-07` (herdada do Backlog 2):** substituir o loop de `git diff` por arquivo em `src-tauri/src/commands/fs_cmd.rs` (`get_workspace_diff_sync`) por uma única chamada `git diff` particionada por `diff --git`.
  3. **Segurança em `rollback_file_changes`:** validar e canonizar o caminho de destino em `src-tauri/src/commands/fs_cmd.rs` para eliminar risco de *Path Traversal*.
- **Opções para decisão futura:**
  - **Opção A (Manter sob demanda):** remover triggers em `window.focus` e `saveTab`, rodar apenas 1 único `git diff` async ao abrir o modal e corrigir o *Path Traversal* em `rollback_file_changes`.
  - **Opção B (Cortar):** remover o módulo inteiro se a revisão/rollback for feita diretamente via CLI no terminal integrado ou IDE externa.
