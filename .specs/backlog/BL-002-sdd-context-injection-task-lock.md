# Backlog Item: BL-002 — Injeção Automática de Contexto & Active Task Lock

**Assunto**: Orquestração SDD  
**Prioridade**: P1 (Alta)  
**Status**: Pronto para Spec  
**Origem**: Relatório de Evolução do Véu MD (`.specs/Novo(a) Documento de Texto.md`)

---

## 1. Problema e Hipótese de Valor

* **Problema**: Em toda nova sessão de terminal, o desenvolvedor precisa digitar manualmente comandos repetitivos ("leia primeiro .rules.md, siga a spec X, não mexa em arquivos fora de src/"). Além disso, os agentes tendem a sofrer do "efeito cascata": ao receber uma instrução para implementar a tarefa 2.3, saem refatorando outros 12 arquivos não relacionados sem autorização.
* **Hipótese de Valor**: Com a injeção determinística da "Constituição do Projeto" ao iniciar o terminal e o bloqueio de foco na tarefa ativa (*Active Task Lock*), a IA já inicia guiada pelas regras e é contida estritamente no escopo daquela tarefa.

---

## 2. Escopo da Solução

1. **Injeção Automática da Constituição Local**:
   - Identificar a existência de convenções do projeto (`.veu/rules.md`, `AGENTS.md`, `CLAUDE.md` ou `.specs/rules.md`).
   - Ao inicializar uma sessão no terminal para uma CLI reconhecida (`claude`, `agy`, etc.), fornecer opção para injetar o contexto mínimo automaticamente ou pré-carregar via arquivo temporário seguro referenciado no prompt.

2. **Active Task Lock (Trava de Tarefa Ativa)**:
   - Na visualização de `tasks.md`, cada item da checklist ganha um botão contextual de foco/ação (*Play / Travar nesta Tarefa*).
   - Ao ativar uma tarefa, o Véu MD entra em modo de vigilância exclusivo para aquele item:
     - Extrai o escopo permitido de arquivos definido na `spec.md` associada.
     - Inicializa um contador e monitor de alterações para a sessão de trabalho.
     - Notifica o usuário caso a CLI tente modificar arquivos fora do escopo autorizado daquela tarefa.

---

## 3. Critérios de Aceite Preliminares (EARS)

* **EARS-01**: When a new terminal session starts and project governance rules exist, the system shall provide single-click context injection to feed project constitution rules into the CLI session.
* **EARS-02**: When a user selects a task in `tasks.md` to be the active task, the system shall highlight that task as currently locked for execution across the workspace.
* **EARS-03**: While an active task lock is enabled, the system shall track file touches relative to the allowed scope of that task.
* **EARS-04**: When the user deselects or marks the active task as complete, the system shall release the task lock and clear the current scoping monitor.

---

## 4. Arquitetura e Invariantes Técnicas

* **Não-Interceptação Violenta de PTY**: O PTY não deve ser congelado abruptamente por hooks intrusivos; a injeção e avisos devem respeitar a integridade do streaming nativo (conforme `AGENTS.md`).
* **Sincronização Atômica com o Documento**: A seleção da tarefa ativa não deve corromper a árvore ProseMirror do editor nem disparar loops reativos no Svelte 5.
