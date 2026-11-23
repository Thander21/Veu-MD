# Guardrails de Implementação e Auditoria — Véu MD

Regras operacionais derivadas de auditorias reais do repositório para prevenir gaps silenciosos e regressões no Windows/Svelte 5/Rust.

## 1. Verificação Ponta a Ponta antes de Concluir Tarefas SDD
- Antes de marcar qualquer tarefa como `[x]` em `tasks.md` ou declarar uma feature como `verified`, verifique com busca no código (`Select-String`) que **todo novo store, comando IPC ou método exportado possui ao menos um chamador real na UI** (não apenas definição + teste unitário isolado).
- Se uma feature depende de atualização em tempo real (ex: `diffAuditStore`), garanta os gatilhos de ciclo de vida (`saveTab`, `window on:focus`, etc.) além do carregamento inicial.

## 2. Svelte 5 e UI Tauri
- **Proibido `window.confirm`, `window.alert` e `window.prompt`**: Utilize `VeuModal` ou confirmação inline no próprio componente (ex: botões `Confirmar` / `Cancelar` na barra do modal).
- **Diretivas `class:` em Componentes**: Nunca aplique `class:nome={cond}` diretamente em componentes importados (como ícones `lucide-svelte`); envolva o componente em um elemento HTML (`<span class:nome={cond}>...</span>`).
- **Escape em Modais sobre `xterm.js`**: Modais que usam `<svelte:window>` para fechar com `Escape` devem usar o modificador `|capture` (`on:keydown|capture={...}`) com `e.stopPropagation()` para não serem bloqueados pelo handler do terminal.
- **`CodeViewer.svelte` (`FILE-02`)**: Nunca adicione `EditorState.readOnly.of(true)` ou `EditorView.editable.of(false)` estáticos no `CodeViewer.svelte` (validado por `test_sidebar_refinement.mjs`).

## 3. Backend Rust (Windows)
- Todo `std::process::Command` em `src-tauri/src/` (como `git`, `explorer.exe` ou CLIs em background) **DEVE** configurar a flag `CREATE_NO_WINDOW` no Windows para evitar janelas de console piscando em builds release:
  ```rust
  #[cfg(windows)]
  {
      use std::os::windows::process::CommandExt;
      cmd.creation_flags(0x08000000);
  }
  ```

## 4. Shell Windows (PowerShell 5.1)
- Encadeie comandos usando `;` (e não `&&`).
- Para buscas rápidas em arquivos via terminal, utilize `Select-String` do PowerShell ou scripts Node em vez de `rg` (ripgrep não está instalado no PATH).

## 5. Governança SDD, Backlog e Verificação
- **Registro Obrigatório de Pendências (`AD-042`)**: Sempre que erros residuais, débitos técnicos ou especificações não implementadas surgirem fora do escopo da tarefa atual (ex.: achados de `validate_verification.py`), crie um arquivo dedicado `.specs/backlog/BL-XXX-*.md` documentando o problema, arquivos afetados e critérios EARS.
- **Separação `.specs/features/` vs `.specs/backlog/`**: `.specs/features/` guarda apenas features implementadas ou em execução; propostas não iniciadas ficam em `.specs/backlog/`. Ao concluir e verificar uma feature, mantenha o `## Handoff` de `.specs/STATE.md` sincronizado e remova itens já concluídos de `.specs/backlog/`.
- **Formato de `verification.md` & `proofs.md`**: Mantenha `.specs/features/*/proofs.md` no `.gitignore` para evitar dirty tree no `check_proofs.py`. Quando `verification.md` não tiver achados, escreva `None - <resumo>` em texto simples sob `## Findings` (nunca em linha de tabela).
- **Sem `\|` em tabelas de `verification.md`**: Nunca use pipes escapados (`\|`) dentro de células de `## Findings`, pois quebram o parser de colunas de `validate_verification.py`.
