# Guardrails de Implementação e Auditoria — Véu MD

Regras operacionais derivadas de auditorias reais do repositório para prevenir gaps silenciosos e regressões no Windows/Svelte 5/Rust.

## 1. Verificação Ponta a Ponta antes de Concluir Tarefas SDD
- Antes de marcar qualquer tarefa como `[x]` em `tasks.md` ou declarar uma feature como `verified`, verifique com busca no código (`Select-String`) que **todo novo store, comando IPC ou método exportado possui ao menos um chamador real na UI** (não apenas definição + teste unitário isolado).
- Se uma feature depende de atualização em tempo real (ex: `diffAuditStore`), garanta os gatilhos de ciclo de vida (`saveTab`, `window on:focus`, etc.) além do carregamento inicial.

## 2. Svelte 5 e UI Tauri
- **Proibido `window.confirm`, `window.alert` e `window.prompt`**: Utilize `VeuModal` ou confirmação inline no próprio componente (ex: botões `Confirmar` / `Cancelar` na barra do modal).
- **Diretivas `class:` em Componentes**: Nunca aplique `class:nome={cond}` diretamente em componentes importados (como ícones `lucide-svelte`); envolva o componente em um elemento HTML (`<span class:nome={cond}>...</span>`).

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
