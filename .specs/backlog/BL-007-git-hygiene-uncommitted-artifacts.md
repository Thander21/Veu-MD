# Backlog Item: BL-007 — Higiene Git, Consolidação de Artefatos Não Comitados & Validação Limpa

**Assunto**: Governança de Repositório & Pipeline SDD  
**Prioridade**: P2 (Média-Alta)  
**Status**: Implementado  
**Origem**: Pendência identificada na validação do BL-004 (`validate_verification.py`)

---

## 1. Problema e Hipótese de Valor

* **Problema**: O repositório `master` acumula alterações não comitadas e arquivos não rastreados de ciclos anteriores (`package.json`, `src-tauri/Cargo.lock`, `src-tauri/Cargo.toml`, `scripts/test_code_viewer.mjs`, `scripts/test_wiki_links.mjs`, `.specs/backlog/`, `.specs/features/*` anteriores). Por causa disso, `check_proofs.py` registra `**Tree**: dirty` e `validate_verification.py` falha com erro `proofs.md ran on uncommitted changes` mesmo quando todos os testes e builds da feature atual passam.
* **Hipótese de Valor**: Consolidar, revisar e comitar (ou ignorar explicitamente quando aplicável) os artefatos pendentes em commits organizados restaura a árvore Git limpa (`git status` limpo), permitindo que `check_proofs.py` e `validate_verification.py` saiam com código `0` de forma determinística.

---

## 2. Escopo da Solução

1. **Auditoria de Working Tree (`git status` / `git diff`)**:
   - Revisar todos os arquivos modificados e não rastreados remanescentes de entregas anteriores (`BL-001`, `BL-002`, `BL-003`, `sidebar-and-file-tree-refinement`, `editor-flow-terminal-cursor-and-buttons`).
2. **Consolidação em Commits Atômicos por Domínio**:
   - Agrupar e comitar separadamente manifestos (`package.json`, `Cargo.toml`, `Cargo.lock`), componentes/serviços pendentes e artefatos `.specs/` que devam ser rastreados.
3. **Revalidação de Gates SDD**:
   - Executar `check_proofs.py` e `validate_verification.py` confirmando `**Tree**: clean` e código de saída `0`.

---

## 3. Critérios de Aceite Preliminares (EARS)

* **EARS-01**: WHEN auditing the repository working tree THEN all legitimate pending changes from prior features shall be committed in clean, scoped commits.
* **EARS-02**: WHEN `check_proofs.py` runs on an implemented feature THEN the generated `proofs.md` shall report `**Tree**: clean`.
* **EARS-03**: WHEN `validate_verification.py` runs after `check_proofs.py` THEN the script shall exit with code `0` and zero dirty-tree errors.

---

## 4. Pendências Identificadas no Momento do Registro

- **Modificados (`M`)**: `package.json`, `scripts/test_code_viewer.mjs`, `scripts/test_wiki_links.mjs`, `src-tauri/Cargo.lock`, `src-tauri/Cargo.toml`, `src-tauri/src/commands/fs_cmd.rs`, `src-tauri/tauri.conf.json`, `src/app.css`, `src/lib/components/*`, `src/lib/editor/mermaidNodeView.ts`, `src/lib/services/fsService.ts`.
- **Não rastreados (`??`)**: `.agent/rules/`, `.specs/Novo(a) Documento de Texto.md`, `.specs/backlog/`, `.specs/features/*` (anteriores), `scripts/test_*.mjs` (BL-001/002/003), `src/lib/components/AuditDiffModal.svelte`, `src/lib/components/GhostDiffViewer.svelte`, `src/lib/stores/diffAuditStore.ts`, `src/lib/stores/taskLockStore.ts`, entre outros.
