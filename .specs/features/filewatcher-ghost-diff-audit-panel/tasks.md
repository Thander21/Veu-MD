# Tasks: File Watcher, Snapshots & Painel de Ghost Diff

**Feature**: `filewatcher-ghost-diff-audit-panel`  
**Status**: completed  

---

## Tarefas de Implementação

- [x] **T01 — Comandos IPC em Rust de Diff & Rollback (`src-tauri/src/commands/fs_cmd.rs`)**
  - Implementar comando `get_workspace_diff(folder_path: String) -> Result<Vec<FileDiffEntry>, String>`.
  - Implementar comando `rollback_file_changes(folder_path: String, file_path: String) -> Result<(), String>`.
  - Registrar no `lib.rs` e expor em `src/lib/services/fsService.ts`.
  - **Gate**: Comandos testados e compilando sem erros em `cargo check`.

- [x] **T02 — Store de Auditoria e Telemetria (`diffAuditStore.ts`)**
  - Criar store gerenciando a lista de arquivos alterados, contadores totais (`additions`, `deletions`), arquivo selecionado e status de carregamento.
  - Métodos: `refreshDiff(folderPath)`, `rollbackFile(folderPath, filePath)`, `clearSelection()`.
  - **Gate**: Testes de ciclo de vida do store passando.

- [x] **T03 — Componente de Visualização do Ghost Diff (`GhostDiffViewer.svelte`)**
  - Renderizar os hunks do unified diff com numeração de linhas (antiga e nova) e realce cromático adaptado ao tema ativo.
  - Suportar visualização limpa de adições (`+`), remoções (`-`) e linhas de contexto.
  - **Gate**: Renderização determinística de diff unificado com zero quebras de sintaxe.

- [x] **T04 — Painel Modal / Gaveta de Auditoria SDD (`AuditDiffModal.svelte`)**
  - Criar diálogo/painel de auditoria contendo:
    - Barra lateral com lista de arquivos modificados com badges `+X / -Y` e status (`Modificado`, `Novo`, `Excluído`).
    - Indicador de conformidade com a tarefa ativa (escopo permitido vs desvio).
    - Botão individual de "Rollback" por arquivo com confirmação.
    - Área principal renderizando o `GhostDiffViewer`.
  - **Gate**: Ações de seleção e rollback atualizam a lista reativamente.

- [x] **T05 — Integração na TopBar, StatusBar e App.svelte**
  - Adicionar botão de acesso rápido à auditoria na TopBar e na StatusBar quando houver arquivos alterados (`⚖️ Diff (N)`).
  - Atualizar automaticamente o diff após comandos no terminal ou eventos de arquivo.
  - **Gate**: Botão exibe contagem precisa e abre a modal ao clicar.

- [x] **T06 — Testes Automatizados e Validação dos Gates**
  - Criar `scripts/test_filewatcher_ghost_diff_audit_panel.mjs` validando contratos IPC, parsing de diff, store e componentes.
  - Integrar no `scripts/run_all_tests.mjs`.
  - Executar `npm test`, `npm run check` e `cargo check`.
  - **Gate**: 27/27 suítes verdes, 0 erros Svelte e 0 erros Rust.
