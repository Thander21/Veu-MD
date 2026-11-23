# Backlog Central — Véu MD: Cockpit de Auditoria e Orquestração SDD

Este documento consolida e prioriza as iniciativas estratégicas derivadas da análise da sessão de produto e arquitetura (`.specs/Novo(a) Documento de Texto.md`).

---

## Visão Geral Estratégica

O **Véu MD** mantém seu núcleo nativo ultraleve em Rust (~5 MB de RAM) e rejeita o modelo de IDE pesada (estilo VS Code) ou wrapper de chat com SDKs proprietários embutidos. O produto se consolida como um **Cockpit de Auditoria e Orquestração SDD (Spec-Driven Development)**, servindo de ponte determinística entre o humano, as especificações Markdown e os agentes de CLI no xterm (Claude Code, Antigravity, Codex, Aider, Ollama).

---

## Matriz de Itens do Backlog

| ID | Item de Backlog | Assunto / Domínio | Prioridade | Status | Dependências |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BL-001** | [Terminal Camaleão, Command Deck e Idle Hook](./BL-001-terminal-camaleao-command-deck.md) | Terminal & Ergonomia UX | P1 | Implementado | Nenhuma |
| **BL-002** | [Injeção Automática de Contexto & Active Task Lock](./BL-002-sdd-context-injection-task-lock.md) | Orquestração SDD | P1 | Implementado | BL-001 |
| **BL-003** | [File Watcher, Snapshots & Painel de Ghost Diff](./BL-003-filewatcher-ghost-diff-audit-panel.md) | Auditoria de Código | P1 | Implementado | BL-002 |
| **BL-004** | [Guardrails Determinísticos, SPEC-REF & Runner de Testes](./BL-004-guardrails-test-runner-spec-ref.md) | Qualidade & Governança | P2 | Implementado | BL-003 |
| **BL-005** | [Captura de Decisões (ADR) & Sincronização de Checklists](./BL-005-adr-decision-capture-task-sync.md) | Documentação Viva | P2 | Pronto para Spec | BL-003 |
| **BL-006** | [Estratégia de Marketing, Build in Public & Isca Web](./BL-006-build-in-public-and-marketing-engine.md) | Distribuição & GTM | P2 | Pronto para Spec | Nenhuma |
| **BL-007** | [Higiene Git, Consolidação de Artefatos Não Comitados & Validação Limpa](./BL-007-git-hygiene-uncommitted-artifacts.md) | Governança & Pipeline SDD | P2 | Implementado | Nenhuma |

---

## Fluxo de Conversão: Backlog -> Spec -> Implementação

```mermaid
flowchart LR
    A["Backlog Item (BL-xxx)"] --> B["Aprovação de Escopo"]
    B --> C["Geração de Spec (.specs/features/{name}/spec.md)"]
    C --> D["Planejamento de Tarefas (tasks.md)"]
    D --> E["Implementação Cirúrgica"]
    E --> F["Validação E2E / Proof of Done"]
```

Cada item possui seu documento dedicado contendo contexto, hipótese de valor, requisitos funcionais em formato EARS e detalhes técnicos da pilha Svelte 5 + Rust + xterm.

---

## Regra Operacional: Registro Obrigatório de Pendências

Sempre que erros residuais, débitos técnicos ou pendências fora do escopo da tarefa atual forem identificados durante implementação, validação ou execução de gates (ex.: `validate_verification.py`, `check_proofs.py`, `svelte-check`, `cargo test`), o agente **DEVE** gerar um arquivo dedicado `BL-XXX-*.md` em `.specs/backlog/` documentando o problema, os arquivos afetados e os critérios de aceite, além de registrá-lo na matriz deste `BACKLOG.md`.
