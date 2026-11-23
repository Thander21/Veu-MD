# Tasks: Injeção Automática de Contexto & Active Task Lock

**Feature**: `sdd-context-injection-task-lock`  
**Status**: completed  

---

## Tarefas de Implementação

- [x] **T01 — Detector de Constituição de Projeto (`constitutionService.ts`)**
  - Implementar varredura da raiz do workspace para identificar arquivos canônicos: `AGENTS.md`, `CLAUDE.md`, `.rules.md`, `.veu/rules.md`, `.specs/rules.md`.
  - Expor helper reativo com o caminho relativo do arquivo de constituição ativo.
  - **Gate**: Teste unitário confirmando detecção hierárquica e tolerância a ausência de arquivo.

- [x] **T02 — Store de Gerenciamento do Active Task Lock (`taskLockStore.ts`)**
  - Criar store gerenciando o estado da tarefa ativa: `activeTask` (`id`, `title`, `allowedScope: string[]`, `isLocked: boolean`, `sourceFilePath?: string`).
  - Implementar métodos: `lockTask(task)`, `unlockTask()`, `completeTask()`, `buildScopedPrompt()`.
  - **Gate**: Testes de ciclo de vida do store garantindo integridade e ausência de loops.

- [x] **T03 — Integração de Injeção de Regras e Tarefa no Command Deck (`TerminalPanel.svelte`)**
  - Adicionar botão `[ Injetar Regras ]` (`@AGENTS.md`) quando a constituição for detectada no workspace.
  - Adicionar botão `[ 🔒 Enviar Tarefa ]` quando houver uma tarefa ativa travada no `taskLockStore`, gerando a instrução focada para a CLI ativa.
  - **Gate**: Cliques injetam os comandos canônicos formatados no ConPTY.

- [x] **T04 — Barra de Vigilância de Tarefa Ativa (`ActiveTaskBanner.svelte`)**
  - Criar componente de barra fixada e sutil no topo do editor / cockpit quando uma tarefa estiver travada.
  - Exibir o identificador da tarefa, título, contador de escopo, botão de "Enviar p/ Terminal", "Marcar Concluída" e "Destravar".
  - Integrar no `App.svelte` de forma não-intrusiva.
  - **Gate**: Banner monta/desmonta sem quebra de layout no ProseMirror.

- [x] **T05 — Ação de Travar Tarefa nas Checklists do Editor (`tasks.md`)**
  - Permitir acionar a trava de tarefa a partir de tarefas detectadas no documento aberto ou menu de contexto / atalho.
  - **Gate**: Travar tarefa sincroniza com o banner e o Command Deck instantaneamente.

- [x] **T06 — Suíte de Testes Automatizados e Validação dos Gates**
  - Criar `scripts/test_sdd_context_injection_task_lock.mjs` testando detecção de constituição, ciclo do task lock, formatação de prompts e integração no terminal.
  - Integrar ao runner global `scripts/run_all_tests.mjs`.
  - Rodar `npm test`, `npm run check` e `cargo check`.
  - **Gate**: 26/26 suítes passando, 0 erros Svelte e 0 erros Rust.
