# Guardrails Determinísticos, SPEC-REF & Runner de Testes Context

**Gathered:** 2026-11-23
**Spec:** `.specs/features/guardrails-test-runner-spec-ref/spec.md`
**Status:** Ready for design

---

## Feature Boundary

Implementar no Véu MD o pipeline determinístico pós-edição composto por:
1. Porteiro de Rastreabilidade (`SPEC-REF`) sobre arquivos modificados no workspace.
2. Runner Silencioso de Testes Locais em processo filho desacoplado do PTY interativo.
3. Telemetria de verificação (Verde/Vermelho) no `ActiveTaskBanner` e na `StatusBar`, com modal/popover de detalhes e botão de autocorreção em 1 clique ("Injetar Falha na CLI").

---

## Implementation Decisions

### Gatilho de Verificação (Detecção de Conclusão da CLI)

- Disparo automático por debounce após alterações em disco estabilizarem (compatível com CLIs interativas em modo REPL e comandos únicos no PTY).
- Botão manual "Verificar Agora" disponível na UI para reexecução sob demanda.

### Escopo de Exigência do `SPEC-REF`

- Exigir anotações `SPEC-REF` apenas quando houver uma Tarefa Ativa travada (`taskLockStore` ativo), vinculando os achados ao `id` da tarefa travada.
- Quando não houver tarefa travada, o scanner pode reportar apenas aviso informativo sem bloquear ou marcar falha vermelha por ausência de `SPEC-REF`.

### Posicionamento da Telemetria e Botão "Injetar Falha na CLI"

- Badge de status (Verde / Vermelho / Executando) exibido no `ActiveTaskBanner` (quando houver tarefa travada) e indicador persistente na `StatusBar`.
- Ao clicar no indicador/badge de falha, abrir modal/popover de detalhes com os achados de `SPEC-REF`, saída do test runner e botão "Injetar Falha na CLI" para escrever o relatório formatado no `stdin` do terminal ativo.

### Detecção do Test Runner e Política de Timeout

- Detecção automática a partir dos manifestos na raiz do workspace (`Cargo.toml` -> `cargo test`, `package.json` -> `vitest run` ou `npm test`, `pubspec.yaml` -> `flutter test`, `pyproject.toml`/`pytest.ini` -> `pytest`).
- Timeout rígido de 120 segundos com encerramento limpo da árvore de processos (zero processos zumbis).

### Agent's Discretion

- Intervalo exato de debounce após alterações em disco (ex: 2000ms), formato exato dos logs do relatório injetado no PTY e layout visual do modal/popover seguindo os tokens de tema CSS existentes.

### Declined / Undiscussed Gray Areas → Assumptions

- Nenhuma área recusada; todas as 4 decisões principais foram respondidas diretamente pelo usuário.

---

## Specific References

- `.specs/backlog/BL-004-guardrails-test-runner-spec-ref.md`
- `.specs/features/sdd-context-injection-task-lock/` (`taskLockStore.ts`, `ActiveTaskBanner.svelte`)
- `.specs/features/filewatcher-ghost-diff-audit-panel/` (`diffAuditStore.ts`, `watcher_cmd.rs`)

---

## Deferred Ideas

- Comando de teste customizado por projeto salvo em configuração persistente (pode ser adicionado em iteração futura se necessário).
