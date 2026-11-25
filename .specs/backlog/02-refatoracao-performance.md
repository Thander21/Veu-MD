# Backlog 2 — Refatorações de Alto Custo-Benefício (Performance, Manutenibilidade & Bugs Críticos)

> **Status:** Aprovado para execução  
> **Critério:** Somente itens com impacto direto em performance, estabilidade ou manutenibilidade crítica.

---

### [PERF-01] Eliminar tempestade de IPC e Backlink Scan por tecla
- **ROI:** Muito Alto (Impacto: Alto | Esforço: Baixo)
- **Alvos:** `src/App.svelte` (L776, L783–788, L835–841, L1245–1249, L1474)
- **Causa Raiz:** `handleEditorContentChange` executa `tabs = [...tabs]` a cada tecla, invalidando `$: activeTab` e disparando `getCurrentWindow().setTitle()`, `refreshBacklinksForCurrentTab()` e `setActiveDocumentDir()` a cada caractere digitado.
- **Solução:** Só reatribuir `tabs = [...tabs]` quando `isDirty` mudar de `false` para `true`; proteger blocos `$:` com sentinelas (`prevTitleKey`, `prevActivePath`).

### [PERF-02] Corrigir Race Condition no Auto-Save + Frontmatter em `handleSelectTab` + Unificar Handlers
- **ROI:** Muito Alto (Impacto: Alto | Esforço: Baixo)
- **Alvos:** `src/App.svelte` (L1442–1444, L1466–1519, L1597–1600)
- **Causa Raiz:**
  1. `saveTab` marca `targetTab.isDirty = false` após `await fsService.writeTextFile`, descartando edições feitas durante a gravação assíncrona.
  2. `handleSelectTab` carrega `diskContent` sem passar por `extractFrontmatter`, vazando YAML `---` para o editor.
  3. `handleEditorContentChange` e `handleSecondaryEditorContentChange` duplicam lógica.
- **Solução:** Capturar `savedContent` antes do `await` e só limpar `isDirty` se `targetTab.content === savedContent`; aplicar `extractFrontmatter` em `handleSelectTab`; unificar handlers.

### [PERF-03] Corrigir Loop de Reprocessamento por Tecla no `CodeViewer`
- **ROI:** Muito Alto (Impacto: Alto | Esforço: Baixo)
- **Alvos:** `src/lib/components/CodeViewer.svelte` (L174–182, L193, L264–281, L295, L319)
- **Causa Raiz:** `updateListener` altera `content = val` sem atualizar `rawOriginalContent`, re-disparando `$: resolveInitialDisplayContent` (com `isLikelyMinified` + `formatDocument`) a cada tecla, além de `content.split('\n').length`.
- **Solução:** Sincronizar `rawOriginalContent = val` no `updateListener`, ler `view.state.doc.lines` para contagem de linhas e limpar `setTimeout` no `onDestroy`.

### [PERF-04] Corrigir Memory Leaks de Subscriptions, Timers e `term-exit`
- **ROI:** Alto (Impacto: Alto | Esforço: Baixo)
- **Alvos:** `src/lib/components/TerminalPanel.svelte` (L309, L674, L846–847, L891–895, L953, L966), `src/lib/components/Sidebar.svelte` (L66)
- **Solução:** Usar `$taskLockStore` (auto-subscription) ou `onDestroy(unsub)`; assinar `term-exit-${id}` para limpar sessões encerradas; cancelar timers e listeners `window` de resize no `onDestroy`.

### [PERF-05] Throttle de Seleção no `Editor.svelte` + Conversão $O(N)$ no ProseMirror
- **ROI:** Alto (Impacto: Médio-Alto | Esforço: Baixo-Médio)
- **Alvos:** `src/lib/components/Editor.svelte` (L50–97), `src/lib/editor/proseMirrorSetup.ts` (L427–573)
- **Solução:** Em `handleSelection`, só recalcular headings/palavras/tokens quando `docChanged` (com debounce), mantendo apenas `FloatingMenu` e typewriter na troca de cursor; refatorar `convertWikiLinksInDoc`, `convertMathInDoc` e `convertMermaidInDoc` para coleta em 1 passada e aplicação em ordem reversa.

### [PERF-06] Lazy-Loading de Bundles Pesados (`mermaid`, `katex`, `@codemirror/*`)
- **ROI:** Alto (Impacto: Alto | Esforço: Médio)
- **Alvos:** `src/lib/editor/mermaidNodeView.ts` (L1, L158), `src/lib/editor/mathNodeView.ts` (L1, L34), `src/lib/components/CodeViewer.svelte` (L3–13)
- **Solução:** Carregar `mermaid`, `katex` e extensões de linguagem do CodeMirror via `import()` dinâmico sob demanda para preservar cold start `< 300ms`; escapar `err?.message` no `innerHTML` do `mermaidNodeView` e resetar `veu-math-error` no `mathNodeView`.

### [PERF-07] Substituir Loop `git diff` por Chamada Única
- **ROI:** Alto (Impacto: Médio-Alto | Esforço: Baixo-Médio)
- **Alvos:** `src-tauri/src/commands/fs_cmd.rs` (L630–645), `src-tauri/src/commands/guardrails_cmd.rs` (L412–415)
- **Solução:** Caso o módulo de Diff permaneça após decisão do Ponto B, substituir o loop de `git diff` por arquivo por uma única chamada `git diff` particionada por `diff --git`.

### [PERF-08] Guardar Scan de Tarefas do `Sidebar` + Limpar Código Morto
- **ROI:** Alto (Impacto: Médio | Esforço: Baixo)
- **Alvos:** `src/lib/components/Sidebar.svelte` (L69, L156–189)
- **Solução:** Só executar `extractTasksFromMarkdown` quando `activeTab === 'outline'`; remover `IMAGE_EXTENSIONS`, `BINARY_EXTENSIONS`, `getFileIcon` e `isViewable` não utilizados.
