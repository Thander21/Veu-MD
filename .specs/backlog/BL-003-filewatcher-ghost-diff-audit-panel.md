# Backlog Item: BL-003 — File Watcher, Snapshots & Painel de Ghost Diff

**Assunto**: Auditoria de Código & Telemetria SDD  
**Prioridade**: P1 (Alta)  
**Status**: Pronto para Spec  
**Origem**: Relatório de Evolução do Véu MD (`.specs/Novo(a) Documento de Texto.md`)

---

## 1. Problema e Hipótese de Valor

* **Problema**: Quando uma CLI de IA executa no terminal, o usuário fica "cego": não sabe quais arquivos foram tocados sem rodar `git status` no terminal ou abrir o VS Code (pesado, 600 MB+ RAM). Abrir uma IDE inteira só para auditar um diff quebra a leveza e a proposta do Véu MD.
* **Hipótese de Valor**: Um File Watcher nativo em Rust (`notify`) que tira snapshots silenciosos antes e depois de cada execução da CLI no terminal permite renderizar uma Tela de Resultados Interativa com **Ghost Diffs** e métricas de impacto (+X / -Y linhas) vinculadas à tarefa ativa, permitindo aprovação ou Rollback em 1 clique sem abrir o VS Code.

---

## 2. Escopo da Solução

1. **Watcher Nativo e Snapshots em Memória (Rust Backend)**:
   - Expandir `watcher_cmd.rs` para capturar eventos de modificação de arquivo durante a execução de comandos no PTY.
   - Gerar snapshot diferencial (diff unificado leve) comparando o estado anterior ao disparo da CLI com o estado pós-execução (quando o terminal atinge o estado idle).

2. **Cartões de Impacto por Task na UI**:
   - Painel lateral ou retrátil de Auditoria SDD no Véu MD exibindo:
     - Lista dos arquivos modificados com crachás de inserção/deleção (`+42 / -8`).
     - Associação visual com a tarefa ativa do `tasks.md`.

3. **Visualizador de Ghost Diff Interativo**:
   - Renderização limpa dos blocos de alteração (hunks) com realce sintático suave do tema ativo.
   - Ação de **Rollback em 1 clique** para reverter modificações indesejadas de um arquivo ou bloco específico sem precisar digitar comandos Git manuais.

---

## 3. Critérios de Aceite Preliminares (EARS)

* **EARS-01**: When a CLI in the terminal modifies files in the active workspace, the Rust file watcher shall capture all modified paths and line metrics (+/-).
* **EARS-02**: When the CLI finishes execution, the system shall display an Impact Summary card linked to the active task.
* **EARS-03**: When the user clicks an item in the Impact Summary, the system shall open the lightweight Ghost Diff modal/drawer showing modified hunks.
* **EARS-04**: When the user clicks the "Rollback" button on a modified file, the system shall restore the file to its pre-execution snapshot state.

---

## 4. Arquitetura e Invariantes Técnicas

* **Memória Enxuta (< 5 MB)**: Os snapshots devem ser diferenciais e efêmeros, sem clonar repositórios inteiros em disco.
* **Debounce de Watcher**: O listener de `notify` deve aplicar debounce de 200-300ms para agrupar escritas em lote da CLI e evitar notificações IPC concorrentes redundantes (conforme `AGENTS.md`).
* **Formatador Embutido Leve**: O diff e realce de sintaxe devem reutilizar as rotinas limpas de `codeFormatter.ts` e highlight leve sem carregar runtimes externos pesados.
