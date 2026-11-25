# Veu MD — Guia de Orquestração IA & SDD (V.E.U. MD)

> Gerado sob demanda pelo **Veu MD** para **Orquestrador Universal (Qualquer IA)**  
> **Status:** Modo Recomendação (Estrutura base já presente)  
> **Stack detectada:** Svelte + TypeScript + Rust/Tauri

---

## 1. Diagnóstico Atual do Workspace

### Presentes
- [x] `AGENTS.md` — Regras, arquitetura e convenções do projeto para qualquer IA
- [x] `.specs/STATE.md` — Memória de decisões arquiteturais (ADRs) e estado SDD
- [x] `.specs/features` — Especificações EARS e planos por funcionalidade

### Ausentes / Oportunidades
- (Todos os artefatos principais já existem)

- **Configuração MCP detectada:** Não encontrada

---

## Instruções para a IA (Modo Recomendação)

1. Este projeto **já possui** os arquivos principais de governança/SDD. **Nunca sobrescreva** `AGENTS.md`, `CLAUDE.md` ou `.specs/` existentes sem pedido explícito.
2. Use este guia apenas como referência complementar caso o usuário peça melhorias em SDD, novas skills ou configuração de MCPs.

---

## 2. Parâmetros Pré-Preparados pelo Veu MD (Referência Base)

### Estrutura SDD Recomendada (`.specs/`)
- `STATE.md`: registro de decisões arquiteturais (`AD-001`, `AD-002`...) e contexto do projeto.
- `features/<nome-da-feature>/spec.md`: Problema, Metas, Fora de Escopo, Suposições e User Stories com critérios testáveis em notação **EARS** (`WHEN / WHILE / IF-THEN / SHALL`).
- Ciclo sugerido: **Specify** (aprovação humana) → **Design** → **Tasks** → **Execute** (commit atômico + verificação).

### Regras Base (`AGENTS.md` / `CLAUDE.md`)
- Stack e comandos reais de build, lint e testes do projeto.
- Invariantes de segurança, pastas ignoradas e convenções de código.
- Regra de ouro: nunca inventar APIs/testes; validar sempre após editar.

### MCPs Sugeridos para esta Stack (Svelte + TypeScript + Rust/Tauri)
- **git**: Histórico, diffs, branches e commits seguros
- **github**: Issues, Pull Requests e revisão de código
- **playwright / chrome-devtools**: Testes E2E visuais e inspeção de DOM/console
