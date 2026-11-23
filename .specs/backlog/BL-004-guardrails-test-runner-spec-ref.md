# Backlog Item: BL-004 — Guardrails Determinísticos, SPEC-REF & Runner de Testes

**Assunto**: Qualidade, Governança & TDD Local  
**Prioridade**: P2 (Média-Alta)  
**Status**: Pronto para Spec  
**Origem**: Relatório de Evolução do Véu MD (`.specs/Novo(a) Documento de Texto.md`)

---

## 1. Problema e Hipótese de Valor

* **Problema**: Agentes de IA frequentemente "esquecem" regras de arquitetura: removem ou omitem tags de rastreabilidade (`/// SPEC-REF`), criam código sem testes pareados ou afirmam que terminaram uma tarefa sem rodar os testes da suíte local (`cargo test`, `npm test`, `dotnet test`).
* **Hipótese de Valor**: Ao aplicar guardrails mecânicos e determinísticos locais em Rust após cada ciclo de edição da CLI, o Véu MD garante qualidade e aderência à spec sem gastar nenhum token de LLM, oferecendo um botão de autocorreção em 1 clique ("Injetar Falha na CLI").

---

## 2. Escopo da Solução

1. **Porteiro de Rastreabilidade (`SPEC-REF`)**:
   - Varredura por regex nos arquivos alterados para validar se novas funções públicas ou tipos implementados contêm anotações de rastreabilidade exigidas pela especificação (ex: `/// SPEC-REF: TASK-2.1`).

2. **Runner Silencioso de Testes Locais**:
   - Detecção automática do test runner do projeto (`cargo test`, `npm test`, `vitest run`, `flutter test`, `pytest`).
   - Disparo em background após conclusão da CLI no terminal, gerando status Verde (Passou) ou Vermelho (Falhou) no cartão de telemetria da tarefa.

3. **Autocorreção em 1 Clique ("Injetar Falha na CLI")**:
   - Se o runner falhar ou regras de SPEC-REF forem violadas, o usuário clica em "Cobrar da CLI" e o Véu MD injeta o stack trace exato e a instrução de correção diretamente no stdin do PTY ativo.

---

## 3. Critérios de Aceite Preliminares (EARS)

* **EARS-01**: When a CLI completes editing files, the system shall scan modified code for required `SPEC-REF` traceability annotations.
* **EARS-02**: When test runner configuration is detected in the workspace, the system shall silently trigger project test verification in the background upon CLI completion.
* **EARS-03**: When test or guardrail verifications fail, the system shall present a Red badge indicator alongside the active task summary.
* **EARS-04**: When the user clicks "Injetar Falha na CLI", the system shall format the error report and write it into the active terminal stdin.

---

## 4. Arquitetura e Invariantes Técnicas

* **Isolamento de Processos**: O runner de testes de verificação deve rodar em processo filho desacoplado do PTY interativo principal para não desarmar a sessão do xterm.
* **Zero Processos Zumbis**: Todo processo de teste deve ter timeout rígido e encerramento limpo (conforme regras de `kill_terminal` em `AGENTS.md`).
