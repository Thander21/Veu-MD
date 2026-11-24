# AI Orchestrator, Harness Readiness & Terminal Command Deck Cleanup Specification

**Approved**: 2026-11-24 - user: "continue"

## Problem Statement

Usuários sem domínio técnico de Spec-Driven Development (SDD), arquivos de governança (`AGENTS.md`, `CLAUDE.md`), skills e servidores MCP enfrentam atrito ao iniciar projetos com CLIs de IA. Ao mesmo tempo, os botões atuais do `TerminalPanel.svelte` (`Injetar Regras`, `Executar [task]`, `Injetar Spec` e `Aprovar (y)`) poluem a interface e não agregam valor real porque cada agente já lê suas próprias configurações nativamente. O Veu MD deve atuar como um **orquestrador facilitador**: diagnosticar a estrutura do projeto para a IA escolhida, expor parâmetros pré-preparados em `.veu/veu-orchestrator.md` e orientar a IA a guiar o usuário na criação ou aprimoramento do projeto.

## Goals

- [ ] Diagnosticar automaticamente a stack do projeto e a prontidão de arquivos/pastas de governança, SDD, skills e MCPs para a IA selecionada (`claude`, `agy`, `muse`, `codex` ou IA genérica).
- [ ] Disponibilizar parâmetros pré-preparados do Veu em `.veu/veu-orchestrator.md` (sob demanda) para que qualquer IA leia os dados do Veu primeiro e oriente o usuário na criação dos arquivos corretos quando ausentes, ou os use como recomendação não-intrusiva quando já existirem.
- [ ] Limpar os botões redundantes da barra do terminal (`Injetar Regras`, `Executar [task]`, `Injetar Spec`) e remover `Aprovar (y)` do rodapé, substituindo por um único ponto de acesso **Orquestrador Veu** e mantendo `Abortar (^C)` e `Limpar`.

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
| --- | --- |
| Criação automática silenciosa de `.veu/` ao abrir qualquer pasta | O arquivo `.veu/veu-orchestrator.md` só é gravado sob ação explícita do usuário para não sujar repositórios alheios sem consentimento. |
| Instalação automática de servidores MCP ou binários CLI no sistema | O Veu recomenda MCPs adequados à stack e orienta a IA/usuário, sem modificar pacotes globais do sistema. |
| Sobrescrita automática de `AGENTS.md`, `CLAUDE.md` ou `.specs/` existentes | Arquivos existentes são sempre preservados; o Veu atua apenas como referência e recomendação. |

---

## Assumptions & Open Questions

Every ambiguity is resolved or recorded here - nothing is left silently unclear.

| Assumption / decision | Chosen default | Rationale | Confirmed? |
| --- | --- | --- | --- |
| Mecanismo para qualquer IA ler os parâmetros do Veu | Gerar `.veu/veu-orchestrator.md` sob demanda no workspace + enviar comando apontando para `@.veu/veu-orchestrator.md` no lançamento da CLI (e botão "Copiar Prompt" para outras IAs) | Funciona de forma agnóstica em qualquer CLI ou chat de IA sem depender de APIs proprietárias. | y |
| Botões da barra superior direita do Terminal (`command-deck`) | Remover `Injetar Regras`, `Executar [task]` e `Injetar Spec`, mantendo um único botão `Orquestrador Veu` | Elimina poluição visual e ações redundantes que apenas colavam `@arquivo` no terminal. | y |
| Botões do rodapé do Terminal (`terminal-footer-bar`) | Remover `Aprovar (y)` e manter `Abortar (^C)` e `Limpar` | Atende à decisão do usuário de remover `Aprovar` mantendo `Abortar` para testes. | y |

**Open questions:** none - all resolved or logged above.

---

## User Stories

### P1: Scanner de Stack, Prontidão por IA e Sugestão de MCPs ⭐ MVP

**User Story**: As a user opening any project in Veu MD and choosing an AI CLI, I want Veu to detect the project's tech stack, check which AI governance/SDD/skill/MCP files exist or are missing, and suggest relevant MCPs so that I know immediately what is configured and what needs setup.

**Why P1**: Sem diagnóstico preciso do que já existe e da stack do projeto, o Veu não consegue orientar a IA de forma útil nem sugerir MCPs relevantes.

**Acceptance Criteria**:

1. WHEN o usuário abrir o `AiLaunchModal` ou o **Orquestrador Veu** em um projeto com pasta aberta THEN the `aiOrchestratorService.ts` SHALL inspecionar a árvore de arquivos do projeto em menos de 100ms e identificar:
   - Stack detectada (ex: `Node/TypeScript/Svelte`, `Rust/Tauri`, `Python`, `Flutter/Dart`, `Genérico`) com base nos manifestos raiz (`package.json`, `Cargo.toml`, `pyproject.toml`, `requirements.txt`, `pubspec.yaml`).
   - Status dos artefatos esperados pela IA selecionada (`agy`: `AGENTS.md`, `.agent/skills/`, `.specs/STATE.md`; `claude`: `CLAUDE.md` ou `AGENTS.md`, `.claude/`, `.specs/STATE.md`; `codex`: `AGENTS.md`, `.agents/skills/` ou `.agent/skills/`, `.specs/STATE.md`; `muse`: `AGENTS.md`, `.specs/STATE.md`; `universal`: `AGENTS.md`, `.specs/STATE.md`).
   - Presença de configuração MCP (`.mcp.json`, `.vscode/mcp.json` ou equivalente).
2. The `aiOrchestratorService.ts` SHALL sugerir uma lista enxuta de MCPs recomendados compatíveis com a stack detectada (ex: `git` para repositórios com `.git`; `playwright` ou `chrome-devtools` para projetos web/frontend; `dart-mcp-server` para Flutter/Dart; `github` para projetos Git).
3. IF nenhum diretório de projeto estiver aberto (`currentFolderPath` vazio) THEN the system SHALL informar que é necessário abrir uma pasta para executar o diagnóstico de orquestração.

**Independent Test**: Abrir um projeto TypeScript/Rust (como o próprio Veu MD) e uma pasta vazia; verificar que o diagnóstico identifica corretamente os arquivos presentes no Veu MD e lista os arquivos ausentes + MCPs sugeridos na pasta vazia.

---

### P1: Orquestrador Veu (`.veu/veu-orchestrator.md`) e Orientação para Qualquer IA ⭐ MVP

**User Story**: As a user without deep SDD or AI-harness knowledge, I want Veu to generate a structured `.veu/veu-orchestrator.md` playbook with pre-built SDD, rules, skills, and MCP recommendations so that any AI I launch reads Veu's guidance first and walks me through creating the right project setup.

**Why P1**: É o núcleo da inteligência facilitadora: garante que a IA se oriente pelos parâmetros do Veu quando o projeto é novo, ou use como referência quando já está estruturado.

**Acceptance Criteria**:

1. WHILE faltarem arquivos recomendados de governança/SDD para a IA selecionada, WHEN o usuário escolher **"Iniciar com Orquestração Veu"** no `AiLaunchModal` (ou acionar **"Gerar Guia Veu"** no painel do Orquestrador) THEN the system SHALL gravar `.veu/veu-orchestrator.md` contendo:
   - Diagnóstico atual do projeto (stack detectada, itens presentes e itens ausentes).
   - Parâmetros pré-preparados do Veu para SDD (`.specs/STATE.md`, fluxo Specify → Design → Tasks → Execute com critérios EARS), estrutura recomendada de `AGENTS.md`/`CLAUDE.md`, boas práticas de Skills e MCPs sugeridos para a stack.
   - Instrução explícita para a IA **entrevistar e orientar o usuário** passo a passo na criação dos arquivos faltantes sem sobrescrever nada sem confirmação.
2. WHILE todos os arquivos obrigatórios da IA selecionada já existirem no projeto, WHEN o usuário acionar o Orquestrador Veu THEN the system SHALL preservar integralmente os arquivos existentes e gerar/exibir `.veu/veu-orchestrator.md` em modo **Recomendação** (listando apenas melhorias opcionais, skills sugeridas e MCPs recomendados para a stack).
3. WHEN o usuário clicar em **"Iniciar com Orquestração Veu"** no `AiLaunchModal` THEN the system SHALL gravar `.veu/veu-orchestrator.md`, lançar a CLI escolhida no terminal (no modo Normal ou Full Permission selecionado) e enviar a instrução inicial concisa orientando a IA a ler `.veu/veu-orchestrator.md` primeiro.
4. WHEN o usuário clicar em **"Copiar Instrução para Outra IA"** no modal do Orquestrador THEN the system SHALL gravar `.veu/veu-orchestrator.md` e copiar para a área de transferência um prompt curto apontando para `.veu/veu-orchestrator.md`, permitindo o uso com qualquer IA externa.

**Independent Test**: Em um projeto sem `AGENTS.md` nem `.specs/`, clicar em uma IA e escolher "Iniciar com Orquestração Veu"; verificar que `.veu/veu-orchestrator.md` é criado com o diagnóstico, parâmetros SDD/regras/skills/MCPs e que o comando inicial é enviado ao terminal.

---

### P1: Limpeza dos Botões do Terminal (`TerminalPanel.svelte`) ⭐ MVP

**User Story**: As a user working in the Veu MD terminal, I want redundant rule-injection buttons and the `Aprovar (y)` button removed and replaced by a single `Orquestrador Veu` button so that the terminal toolbar is clean and focused.

**Why P1**: Remove os controles que não ajudam no fluxo diário e centraliza a orquestração em um único ponto claro.

**Acceptance Criteria**:

1. The `TerminalPanel.svelte` SHALL remover os botões `Injetar Regras`, `Executar [task]` e `Injetar Spec` da barra superior direita (`command-deck`).
2. The `TerminalPanel.svelte` SHALL exibir na barra superior direita (`command-deck`) o botão único **"Orquestrador Veu"** quando houver projeto ativo, abrindo o diagnóstico/guia do Orquestrador no `AiLaunchModal` (em modo `universal` ou da última IA selecionada).
3. The `TerminalPanel.svelte` SHALL remover o botão `Aprovar (y)` e o respectivo handler da barra de rodapé (`terminal-footer-bar`), mantendo os botões `Abortar (^C)` (enquanto comando estiver em execução) e `Limpar` (sempre visível).

**Independent Test**: Abrir o terminal em um projeto com `AGENTS.md` e `.specs/` e verificar que `Injetar Regras`, `Injetar Spec`, `Executar [task]` e `Aprovar (y)` não existem na UI, enquanto `Orquestrador Veu`, `Abortar (^C)` (durante execução) e `Limpar` funcionam normalmente.

---

## Edge Cases

- IF a gravação de `.veu/veu-orchestrator.md` falhar por permissão de disco THEN the system SHALL exibir erro claro no modal sem travar o lançamento manual da CLI.
- IF o usuário clicar em `Claude`, `Antigravity`, `Muse` ou `Codex` em um projeto onde tudo já está configurado THEN the `AiLaunchModal` SHALL mostrar o badge **"Projeto Pronto"** e permitir lançamento direto (Normal ou Full Permission) sem obrigar o uso do Orquestrador.

---

## Requirement Traceability

| Requirement ID | Story | Phase | Status |
| --- | --- | --- | --- |
| ORCH-01 | P1: Scanner de Stack, Prontidão por IA e Sugestão de MCPs | Execute | Done |
| ORCH-02 | P1: Orquestrador Veu e Orientação para Qualquer IA | Execute | Done |
| ORCH-03 | P1: Fluxo de UI e Cópia para Outra IA | Execute | Done |
| TERM-03 | P1: Limpeza dos Botões do Terminal | Execute | Done |

---

## Checks

**Build**: `npm run check; npm test`
**Run orch**: `node scripts/test_ai_orchestrator.mjs`
**Run term**: `node scripts/test_terminal_ux_and_cleanup.mjs`

**C1** - `aiOrchestratorService.ts` detecta stack, diagnostica prontidão para cada IA (`claude`, `agy`, `muse`, `codex`, `universal`) e sugere MCPs por stack (ORCH-01, AC 1-3)
Proof: run orch | ✓

**C2** - `aiOrchestratorService.ts` gera `.veu/veu-orchestrator.md` em modo `bootstrap` quando faltam arquivos e `recommendation` quando já existem (ORCH-02, AC 1-2)
Proof: run orch | ✓

**C3** - `AiLaunchModal.svelte` exibe diagnóstico, permite **"Iniciar com Orquestração Veu"** e **"Copiar Instrução para Outra IA"** (ORCH-02 AC 3-4, ORCH-03)
Proof: run orch | ✓

**C4** - `TerminalPanel.svelte` remove `Injetar Regras`, `Executar [task]`, `Injetar Spec` e `Aprovar (y)`, mantendo botão único `Orquestrador Veu`, `Abortar (^C)` e `Limpar` (TERM-03, AC 1-3)
Proof: run term | ✓
