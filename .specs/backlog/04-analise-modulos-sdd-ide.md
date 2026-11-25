# Backlog 4 (Análise `/grill-me`) — Módulos SDD / IDE vs. Editor Leve (Ponto B)

> **Objetivo deste documento:** Avaliar individualmente os 5 módulos pesados do **Ponto B** sob a ótica da premissa do Veu MD (**editor `.md` WYSIWYG rápido `< 5 MB` / `< 300 ms` + terminal único para rodar IA em CLI sem interceptação**), listando o que cada módulo traz de **benefício**, o que **atrapalha** e a **recomendação técnica** para decisão.

---

### 1. [SCP-01] Guardrails & Test Runner Automático
- **Arquivos:** `GuardrailsModal.svelte`, `guardrailsStore.ts`, `guardrailsService.ts`, `src-tauri/src/commands/guardrails_cmd.rs` (**885 linhas de Rust**), `scripts/test_guardrails_test_runner_spec_ref.mjs`.
- **O que traz de benefício:**
  - Verifica se arquivos de código possuem tags `SPEC-REF` e roda automaticamente `cargo test` / `npm test` ao detectar mudanças em disco.
- **O que atrapalha:**
  - Dispara suítes de testes em background a cada `file-changed-externally` (`App.svelte:648`), consumindo CPU/RAM em um editor que deveria ser silencioso e leve.
  - Adiciona ~885 linhas de Rust (process-tree kill, parsing de runner, varredura de código) fora do escopo de edição `.md`.
  - Redundante quando o usuário já roda `claude`, `agy`, `muse` ou `codex` direto no terminal integrado.
- **Recomendação:** **Cortar** (ou extrair para CLI externa), mantendo o Veu MD focado em editar Markdown/documentos e rodar CLIs no PTY.

---

### 2. [SCP-02] Git Diff Audit & Ghost Diff
- **Arquivos:** `AuditDiffModal.svelte`, `GhostDiffViewer.svelte`, `diffAuditStore.ts`, `get_workspace_diff` & `rollback_file_changes` (`fs_cmd.rs:573-701`), `scripts/test_filewatcher_ghost_diff_audit_panel.mjs`.
- **O que traz de benefício:**
  - Permite visualizar alterações Git do workspace e fazer rollback de arquivos direto pela UI sem abrir terminal.
- **O que atrapalha:**
  - Hoje executa `git status` + loop de `git diff` por arquivo **a cada `window.focus`** (`App.svelte:1770`), `saveTab` (`L1455`) e troca de pasta (`L108`), causando travamentos perceptíveis em repositórios médios/grandes.
  - `rollback_file_changes` hoje tem risco de *Path Traversal* (`fs_cmd.rs:676`).
- **Recomendação:** **Decisão mista** — se você **usa** revisão visual rápida de alterações feitas pela IA, **manter apenas sob demanda** (abrir modal = rodar 1 único `git diff` async, removendo o trigger em `window.focus` e `saveTab`). Se prefere usar `git diff` / `git checkout` pela CLI ou IDE externa, **cortar**.
- **Item herdado do Backlog 2 (`PERF-07`):** Caso o módulo de Diff permaneça após a decisão do Ponto B, substituir o loop de `git diff` por arquivo em `src-tauri/src/commands/fs_cmd.rs` (`get_workspace_diff_sync`) por uma única chamada `git diff` particionada por `diff --git` (e avaliar o equivalente em `src-tauri/src/commands/guardrails_cmd.rs` conforme decisão de `SCP-01`).

---

### 3. [SCP-03] SDD Task Lock, Constitution & ADR Engine
- **Arquivos:** `ActiveTaskBanner.svelte`, `taskLockStore.ts`, `adrAndChecklist.ts`, `constitutionService.ts`, `scripts/test_sdd_context_injection_task_lock.mjs`, `scripts/test_adr_decision_capture_task_sync.mjs`.
- **O que traz de benefício:**
  - Mantém um banner de tarefa SDD ativa, injeta contexto no terminal e sincroniza decisões ADR / checklists automaticamente.
- **O que atrapalha:**
  - Acopla fortemente `App.svelte`, `Sidebar.svelte` e `TerminalPanel.svelte` a um fluxo proprietário (cria subscriptions sem cleanup e listeners complexos).
  - Para usuários que abrem o Veu MD apenas para editar notas/specs ou rodar uma CLI livremente, adiciona ruído visual e estado acoplado.
- **Recomendação:** **Cortar acoplamento do Core** (ou simplificar para apenas leitura passiva de arquivos `.md` de checklist sem lock global nem injeção automática).

---

### 4. [SCP-04] AI Orchestrator Playbook (`Orquestrador Veu`)
- **Arquivos:** `aiOrchestratorService.ts`, botão `Orquestrador Veu` em `TerminalPanel.svelte:1173-1180`, `scripts/test_ai_orchestrator.mjs`.
- **O que traz de benefício:**
  - Diagnostica a stack do projeto e gera `.veu/veu-orchestrator.md` para orientar agentes.
- **O que atrapalha:**
  - Cria arquivos ocultos `.veu/` no workspace do usuário e injeta prompts opinativos; sobrepõe-se ao papel dos próprios agentes (`claude`, `agy`, `muse`, `codex`) que já têm seus próprios sistemas de memória/skills (`AGENTS.md`, `CLAUDE.md`).
  - `AiLaunchModal` para as 4 CLIs já resolve a abertura rápida com escolha Normal vs Full Permission.
- **Recomendação:** **Cortar** `aiOrchestratorService.ts` e o botão `Orquestrador Veu`, mantendo apenas o `AiLaunchModal` enxuto para as 4 CLIs.

---

### 5. [SCP-05] Cloud Sync WebDAV
- **Arquivos:** `CloudSyncModal.svelte`, `cloudSyncService.ts`, `scripts/test_cloud_sync.mjs`.
- **O que traz de benefício:**
  - Sincroniza arquivos `.md` para servidor WebDAV/Nextcloud sem depender de Git.
- **O que atrapalha:**
  - Armazena `username` e `password` em **texto puro** no `localStorage` (`veu_cloud_sync_config`).
  - Enfileira uploads em todo `saveTab` (`App.svelte:1452`) e obriga `connect-src https:` amplo na CSP.
- **Recomendação:** **Cortar** se você já versiona via Git/OneDrive/Dropbox local; se for essencial manter, **desativar salvamento de senha em `localStorage`** (pedir por sessão ou usar keyring nativo).
