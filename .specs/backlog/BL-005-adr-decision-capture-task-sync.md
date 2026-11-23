# Backlog Item: BL-005 — Captura de Decisões (ADR) & Sincronização de Checklists

**Assunto**: Documentação Viva & Sincronização Bidirecional  
**Prioridade**: P2 (Média)  
**Status**: Pronto para Spec  
**Origem**: Relatório de Evolução do Véu MD (`.specs/Novo(a) Documento de Texto.md`)

---

## 1. Problema e Hipótese de Valor

* **Problema**: Durante o planejamento ou refinamento de specs, agentes como Claude Code ou Antigravity imprimem perguntas de esclarecimento ou alternativas de design no meio de linhas de log do terminal. As respostas dadas pelo desenvolvedor na madrugada se perdem no histórico rolado do terminal, gerando retrabalho futuro e perda de documentação arquitetural.
* **Hipótese de Valor**: Ao detectar interrogações bloqueantes no stdout da CLI, abrir um mini formulário visual na UI e gravar automaticamente a decisão aprovada em uma seção `## Decisões Tomadas` na `spec.md`, o Véu MD transforma respostas efêmeras em registros de decisão de arquitetura (ADR) permanentes e mantém as caixas `[x]` de `tasks.md` sincronizadas.

---

## 2. Escopo da Solução

1. **Parser de Perguntas no Terminal**:
   - Detectar padrões de perguntas de escolha numeradas ou confirmações emitidas pela CLI antes de uma pausa de execução.
   - Apresentar cartão de decisão limpo na interface sobreposto ou acoplado à spec.

2. **Registro Automático de ADR (Architectural Decision Record)**:
   - Ao submeter a resposta na UI, o Véu MD grava a decisão estruturada no final da `spec.md` (sob `## Decisões Tomadas / ADR Log`) e simultaneamente envia a resposta para o stdin da CLI no PTY.

3. **Sincronização Bidirecional de Checklists**:
   - Quando todos os testes da tarefa passam e o usuário aprova o Ghost Diff, o Véu MD atualiza o arquivo `tasks.md` no disco marcando `- [x]` na tarefa ativa.
   - Pré-carrega no Command Deck a sugestão do próximo prompt para a tarefa subsequente `- [ ]`.

---

## 3. Critérios de Aceite Preliminares (EARS)

* **EARS-01**: When the CLI pauses with interactive clarification questions, the system shall offer a decision card overlay in the UI for user response.
* **EARS-02**: When the user submits their decision via the UI card, the system shall persist the rationale in `## Decisões Tomadas` inside the active `spec.md` and write the response to the PTY.
* **EARS-03**: When a task's diff and tests are approved by the user, the system shall atomically check the checkbox `- [x]` in `tasks.md`.
* **EARS-04**: When a task is marked complete, the system shall prepare the contextual prompt trigger for the next available task in the checklist.

---

## 4. Arquitetura e Invariantes Técnicas

* **Fidelidade Total em Disco (.md Puro GFM)**: As atualizações em `spec.md` e `tasks.md` devem preservar rigorosamente a formatação GFM padrão sem corromper outras seções do documento (conforme `AGENTS.md`).
* **Debounce e Anti-Race Condition**: As gravações automáticas em disco disparadas pela aprovação de tarefas devem coordenar com o ProseMirror para não sobrescrever buffers ativos em memória.
