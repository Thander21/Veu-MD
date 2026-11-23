# Feature Specification: Injeção Automática de Contexto & Active Task Lock

**Feature Name**: `sdd-context-injection-task-lock`  
**Item do Backlog**: BL-002 (`.specs/backlog/BL-002-sdd-context-injection-task-lock.md`)  
**Status**: verified  
**Created**: 2026-11-22  
**Approved**: 2026-11-22 - user: "sim parovado"  

---

## Problem Statement

Durante o desenvolvimento guiado por especificações (SDD) com agentes de CLI (`claude`, `agy`, `muse`, `codex`), os desenvolvedores enfrentam dois problemas críticos de orquestração:
1. **Fadiga de Contexto de Governança**: A cada nova sessão no terminal, é necessário informar manualmente as regras de compilação, diretrizes de código e invariantes arquiteturais do projeto (`AGENTS.md`, `CLAUDE.md`, `.rules.md`).
2. **Dispersão de Escopo (Efeito Cascata)**: Agentes de IA frequentemente expandem o raio de ação além da tarefa atribuída, refatorando ou modificando arquivos não autorizados fora do escopo da tarefa imediata.

Esta feature introduz no Véu MD duas capacidades centrais de orquestração:
- **Project Constitution Injection**: Detecção automática dos arquivos de regras do workspace (`AGENTS.md`, `CLAUDE.md`, `.rules.md`, `.veu/rules.md`) e disponibilização de injeção imediata no Command Deck com 1 clique.
- **Active Task Lock**: Mecanismo de trava de foco em tarefa ativa a partir de checklists (`tasks.md`), delimitando o escopo permitido de arquivos, exibindo faixa de vigilância no cockpit e gerando prompts de execução cirúrgicos enviados diretamente ao terminal ativo.

---

## Out of Scope

- Interceptação intrusiva de chamadas de sistema no nível do kernel para impedir escrita em disco (o Véu MD atua como cockpit leve e cockpit visual de auditoria sem bloquear processos nativos).
- Criação de novos parsers proprietários de especificações (o formato de checklist é 100% GFM Markdown canônico).

---

## Assumptions & Open Questions

- **A01**: A constituição do projeto reside preferencialmente em `AGENTS.md` (canônico do Véu MD), `CLAUDE.md`, `.rules.md` ou `.veu/rules.md` na raiz do workspace ativo.
- **A02**: O formato padrão de tarefas identificadas é o padrão GFM (`- [ ] **Txx...**` ou `- [ ] ...`), extraído diretamente do documento ou selecionado via UI.
- **A03**: A injeção no terminal respeita a sessão PTY ativa usando `writeTerminalIpc`.

Open questions: none (arquitetura e regras de governança acordadas com o usuário).

---

## User Stories

- **US-01**: Como desenvolvedor, quero que o Véu MD identifique o arquivo de constituição/regras do projeto e me permita injetá-lo com 1 clique no terminal para que qualquer CLI de IA opere em conformidade com as regras.
- **US-02**: Como desenvolvedor trabalhando em uma tarefa específica de um checklist `tasks.md`, quero poder clicar em "Travar Tarefa" para estabelecer a tarefa ativa atual no cockpit.
- **US-03**: Como operador de terminal, quero poder clicar em "Executar Tarefa Ativa" no Command Deck para injetar no terminal uma instrução focada e delimitada contendo a tarefa e os arquivos permitidos.
- **US-04**: Como auditor, quero ver na interface uma barra de vigilância informando qual tarefa está travada, com ação rápida para destravá-la ou marcá-la como concluída.

---

## Requirement Traceability

### EARS-01: Detecção da Constituição do Projeto
- **Critério**: When a project is active in the workspace, the system shall scan the project root for governance rule files (`AGENTS.md`, `CLAUDE.md`, `.rules.md`, `.veu/rules.md`, `.specs/rules.md`) and identify the canonical constitution file path.

### EARS-02: Injeção de Regras no Command Deck
- **Critério**: When the constitution file exists and the user clicks `Injetar Regras` on the Command Deck, the system shall write the canonical reference (e.g., `@AGENTS.md `) to the active terminal stdin.

### EARS-03: Ativação do Active Task Lock
- **Critério**: When the user locks a task from the tasks checklist or active tasks bar, the system shall record the active task identifier, its description, and its allowed file scope, displaying an active task banner in the workspace.

### EARS-04: Injeção da Tarefa Travada no Terminal
- **Critério**: While a task lock is active, when the user clicks `Executar Tarefa` on the Command Deck, the system shall generate a scoped instruction prompt specifying the task and allowed scope and write it directly to the active terminal stdin.

### EARS-05: Liberação e Conclusão de Tarefa
- **Critério**: When the user clicks `Concluir Tarefa` or `Destravar` on the active task banner, the system shall release the lock, update the task status if applicable, and dismiss the scoping banner.
