# Backlog 2 — Refatorações de Alto Custo-Benefício (Performance, Manutenibilidade & Bugs Críticos)

> **Status:** Spec gerada em `.specs/features/performance-refactoring/spec.md` (aguardando aprovação)  
> **Critério:** Somente itens com impacto direto em performance, estabilidade ou manutenibilidade crítica.

---

### [PERF-01] Eliminar tempestade de IPC e Backlink Scan por tecla
- **ROI:** Muito Alto (Impacto: Alto | Esforço: Baixo)
- **Status:** Pendente
- **Alvos:** `src/App.svelte` (`handleEditorContentChange`, `updateWindowTitle`, `refreshBacklinksForCurrentTab`, `setActiveDocumentDir`)
- **Causa Raiz:** `handleEditorContentChange` executa `tabs = [...tabs]` a cada tecla, invalidando `$: activeTab` e disparando `getCurrentWindow().setTitle()`, `refreshBacklinksForCurrentTab()` e `setActiveDocumentDir()` a cada caractere digitado.
- **Solução:** Só reatribuir `tabs = [...tabs]` quando `isDirty` mudar de `false` para `true`; proteger blocos `$:` com sentinelas (`prevTitleKey`, `prevActivePath`, `prevActiveDirPath`).

### [PERF-02] Corrigir Race Condition no Auto-Save + Frontmatter em `handleSelectTab` + Unificar Handlers
- **ROI:** Muito Alto (Impacto: Alto | Esforço: Baixo)
- **Status:** Pendente
- **Alvos:** `src/App.svelte` (`saveTab`, `handleSelectTab`, `handleEditorContentChange`, `handleSecondaryEditorContentChange`)
- **Causa Raiz:**
  1. `saveTab` marca `targetTab.isDirty = false` após `await fsService.writeTextFile`, descartando edições feitas durante a gravação assíncrona.
  2. `handleSelectTab` carrega `diskContent` sem passar por `extractFrontmatter`, vazando YAML `---` para o editor.
  3. `handleEditorContentChange` e `handleSecondaryEditorContentChange` duplicam lógica.
- **Solução:** Capturar `savedContent` antes do `await` e só limpar `isDirty` se `targetTab.content === savedContent`; aplicar `extractFrontmatter` em `handleSelectTab`; unificar handlers.

### [PERF-03] Corrigir Loop de Reprocessamento por Tecla no `CodeViewer`
- **ROI:** Muito Alto (Impacto: Alto | Esforço: Baixo)
- **Status:** Pendente
- **Alvos:** `src/lib/components/CodeViewer.svelte` (`updateListener`, `lineCount`, `copyTimeout`, `onDestroy`)
- **Causa Raiz:** `updateListener` altera `content = val` sem atualizar `rawOriginalContent`, re-disparando `$: resolveInitialDisplayContent` (com `isLikelyMinified` + `formatDocument`) a cada tecla, além de `content.split('\n').length`.
- **Solução:** Sincronizar `rawOriginalContent = val` no `updateListener`, ler `view.state.doc.lines` para contagem de linhas e limpar `copyTimeout` no `onDestroy`.

### [PERF-04] Corrigir Memory Leaks de Subscriptions, Timers e Listeners
- **ROI:** Alto (Impacto: Alto | Esforço: Baixo)
- **Status:** Parcial (`term-exit-${id}` já possui `exitUnlistenBySession` em `TerminalPanel.svelte`; pendente cleanup de `taskLockStore.subscribe`, timers e listeners de resize)
- **Alvos:** `src/lib/components/TerminalPanel.svelte`, `src/lib/components/Sidebar.svelte`
- **Solução:** Usar `$taskLockStore` (auto-subscription) ou `onDestroy(unsub)`; cancelar timers (`copyTimeout`, `insertTimeout`, timers de `fitAll`/foco) e listeners `window` de resize no `onDestroy`.

### [PERF-05] Throttle de Seleção no `Editor.svelte` + Conversão $O(N)$ no ProseMirror
- **ROI:** Alto (Impacto: Médio-Alto | Esforço: Baixo-Médio)
- **Status:** Pendente
- **Alvos:** `src/lib/components/Editor.svelte` (`handleSelection`), `src/lib/editor/proseMirrorSetup.ts` (`convertWikiLinksInDoc`, `convertMathInDoc`, `convertMermaidInDoc`)
- **Solução:** Em `handleSelection`, só recalcular headings/palavras/tokens quando `docChanged` (com debounce), mantendo apenas `FloatingMenu` e typewriter na troca de cursor; refatorar `convertWikiLinksInDoc`, `convertMathInDoc` e `convertMermaidInDoc` para coleta em 1 passada e aplicação em ordem reversa.

### [PERF-06] Lazy-Loading de Bundles Pesados (`@codemirror/*` no `CodeViewer`)
- **ROI:** Alto (Impacto: Alto | Esforço: Médio)
- **Status:** Parcial (`mermaidNodeView.ts` e `mathNodeView.ts` já possuem lazy-loading, escape de `err?.message` e reset de `veu-math-error` via commit `564d718`)
- **Alvos:** `src/lib/components/CodeViewer.svelte`
- **Solução:** Carregar pacotes `@codemirror/*` e extensões de linguagem via `import()` dinâmico sob demanda para preservar cold start `< 300ms`.

### [PERF-07] Substituir Loop `git diff` por Chamada Única
- **Status:** Movido para `.specs/backlog/04-analise-modulos-sdd-ide.md` (`SCP-02` / Ponto B) para decisão conjunta entre refatoração ou remoção do módulo.

### [PERF-08] Guardar Scan de Tarefas do `Sidebar`
- **ROI:** Alto (Impacto: Médio | Esforço: Baixo)
- **Status:** Parcial (constantes/funções mortas `IMAGE_EXTENSIONS`, `BINARY_EXTENSIONS`, `getFileIcon` e `isViewable` já removidas)
- **Alvos:** `src/lib/components/Sidebar.svelte`
- **Solução:** Só executar `extractTasksFromMarkdown` quando `activeTab === 'outline'`.
