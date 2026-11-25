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
- **Métricas Derivadas vs `ignoreProgrammaticUpdate` (`CodeViewer.svelte`)**: Ao usar `ignoreProgrammaticUpdate = true` em `view.dispatch(...)`, atualize métricas de leitura da UI (como `docLines = update.state.doc.lines`) em `if (update.docChanged)` **antes** de checar `if (!ignoreProgrammaticUpdate)`, evitando contadores obsoletos em formatações ou trocas de aba.
- **Timers Rastreados no `onDestroy`**: Nunca dispare `setTimeout` avulsos para retries de layout/foco (`fitAll`, `focus`) em componentes montáveis/desmontáveis; registre os handles em um `Set` (`scheduleTimer`) e limpe todos no `onDestroy`.

## 3. Backend Rust (Windows)
- Todo `std::process::Command` em `src-tauri/src/` (como `git`, `explorer.exe` ou CLIs em background) **DEVE** configurar a flag `CREATE_NO_WINDOW` no Windows para evitar janelas de console piscando em builds release:
  ```rust
  #[cfg(windows)]
  {
      use std::os::windows::process::CommandExt;
      cmd.creation_flags(0x08000000);
  }
  ```
- Comparações de caminho entre frontend e watcher (`watcher_cmd.rs`) devem usar `std::path::Path::new(a) == std::path::Path::new(b)` em vez de igualdade literal de `String` (evita falhas por `/` vs `\` no Windows).
- Todo comando FS IPC (`read_text_file`, `write_text_file`, `create_entry`, `rename_entry`, `delete_entry`) deve rejeitar `Component::ParentDir` (`..`), e operações destrutivas no workspace (`rollback_file_changes`) devem validar contenção canônica na `workspace_root`.

## 4. Shell Windows (PowerShell 5.1)
- Encadeie comandos usando `;` (e não `&&`).
- Para buscas rápidas em arquivos via terminal, utilize `Select-String` do PowerShell ou scripts Node em vez de `rg` (ripgrep não está instalado no PATH).
- Em arquivos `.specs/features/*/tasks.md`, os comandos `**Build**:` e `**Run ...**:` rodam via **Git Bash** no `check_proofs.py` — use sintaxe POSIX (ex.: `"$USERPROFILE/.cargo/bin/cargo.exe"`), nunca sintaxe PowerShell (`$env:...` ou `&`).

## 5. Governança SDD, Backlog e Verificação
- **Registro Obrigatório de Pendências (`AD-042`)**: Sempre que erros residuais, débitos técnicos ou especificações não implementadas surgirem fora do escopo da tarefa atual (ex.: achados de `validate_verification.py`), crie um arquivo dedicado `.specs/backlog/BL-XXX-*.md` documentando o problema, arquivos afetados e critérios EARS.
- **Separação `.specs/features/` vs `.specs/backlog/`**: `.specs/features/` guarda apenas features implementadas ou em execução; propostas não iniciadas ficam em `.specs/backlog/`. Ao concluir e verificar uma feature, mantenha o `## Handoff` de `.specs/STATE.md` sincronizado e remova itens já concluídos de `.specs/backlog/`.
- **Formato de `verification.md` & `proofs.md`**: Mantenha `.specs/features/*/proofs.md` no `.gitignore` para evitar dirty tree no `check_proofs.py`. Quando `verification.md` não tiver achados, escreva `None - <resumo>` em texto simples sob `## Findings` (nunca em linha de tabela).
- **Sem `\|` em tabelas de `verification.md`**: Nunca use pipes escapados (`\|`) dentro de células de `## Findings`, pois quebram o parser de colunas de `validate_verification.py`.
- **Conventional Commits no `check_commit.py`**: Use exclusivamente os tipos aceitos (`feat`, `fix`, `refactor`, `docs`, `test`, `style`, `perf`, `build`, `ci`, `chore`); tipos como `security` falham no gate.
- **Validação Conjunta Unit + E2E**: Ao alterar contratos de UI, lazy-loading (`import()`) ou assinaturas (`async fn`), rode **ambos** `npm run test:unit` e `npm run test:e2e` para evitar divergência entre assertions estáticas (`scripts/test_*.mjs`) e testes reais Playwright.
- **Edições Seguras em Arquivos Grandes**: Ao usar `edit_file` em arquivos grandes (como `src/App.svelte`), forneça sempre um `Target` multi-linha único (nunca fechamentos curtos como `  });`).
- **Testes Estáticos com Escopo de Bloco (`scripts/test_*.mjs`)**: Evite `.includes(...)` no texto inteiro de um `.svelte`/`.ts`; recorte explicitamente o bloco alvo (`onDestroy`, `dispatchTransaction`, `updateListener`, função específica) antes de validar e combine com execução em runtime (`vite ssrLoadModule`) sempre que houver lógica pura testável.
