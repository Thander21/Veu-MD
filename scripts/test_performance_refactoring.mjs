import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

const root = process.cwd();
const appSvelte = fs.readFileSync(path.join(root, 'src', 'App.svelte'), 'utf8');
const codeViewerSvelte = fs.readFileSync(path.join(root, 'src', 'lib', 'components', 'CodeViewer.svelte'), 'utf8');
const editorSvelte = fs.readFileSync(path.join(root, 'src', 'lib', 'components', 'Editor.svelte'), 'utf8');
const pmSetupTs = fs.readFileSync(path.join(root, 'src', 'lib', 'editor', 'proseMirrorSetup.ts'), 'utf8');
const termPanelSvelte = fs.readFileSync(path.join(root, 'src', 'lib', 'components', 'TerminalPanel.svelte'), 'utf8');
const sidebarSvelte = fs.readFileSync(path.join(root, 'src', 'lib', 'components', 'Sidebar.svelte'), 'utf8');

function sliceBlock(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.ok(start !== -1, `Marker não encontrado: ${startMarker}`);
  if (!endMarker) return source.slice(start);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.ok(end !== -1, `End marker não encontrado: ${endMarker}`);
  return source.slice(start, end);
}

// PERF-01 AC1: tabs array not cloned when already dirty
const updateTabSlice = sliceBlock(appSvelte, 'function updateTabContent(', 'function handleEditorContentChange(');
assert.ok(
  updateTabSlice.includes('const wasDirty = targetTab.isDirty;') &&
    updateTabSlice.includes('if (!wasDirty) {\r\n          tabs = [...tabs];\r\n        }') ||
    (updateTabSlice.includes('const wasDirty = targetTab.isDirty;') &&
      updateTabSlice.includes('if (!wasDirty) {\n          tabs = [...tabs];\n        }')),
  'updateTabContent deve reatribuir tabs = [...tabs] apenas quando !wasDirty'
);
assert.strictEqual(
  (updateTabSlice.match(/tabs = \[\.\.\.tabs\]/g) || []).length,
  1,
  'updateTabContent deve conter apenas uma atribuição tabs = [...tabs] dentro de if (!wasDirty)'
);
console.log('✓ PERF-01 AC1: tabs array not cloned when already dirty');

// PERF-01 AC2: sentinel guards for title, backlinks, and active document dir
const dirSentinelSlice = sliceBlock(appSvelte, 'let prevActiveDirPath', '// Gerencia o arquivo');
assert.ok(
  dirSentinelSlice.includes('if (p !== prevActiveDirPath)') &&
    dirSentinelSlice.includes('prevActiveDirPath = p;') &&
    dirSentinelSlice.includes('setActiveDocumentDir(dir);'),
  'setActiveDocumentDir deve ser protegido por prevActiveDirPath'
);
const titleSentinelSlice = sliceBlock(appSvelte, 'let prevTitleKey', 'async function openFolderDialog(');
assert.ok(
  titleSentinelSlice.includes('const titleKey = `${docTitle}\\0${isDirty}\\0${projName || \'\'}`;') &&
    titleSentinelSlice.includes('if (titleKey !== prevTitleKey)') &&
    titleSentinelSlice.includes('updateWindowTitle(docTitle, isDirty, projName);'),
  'updateWindowTitle deve ser protegido por prevTitleKey sem activeTab.content'
);
const backlinkSentinelSlice = sliceBlock(appSvelte, 'let prevActivePath', 'async function createNewFolder(');
assert.ok(
  backlinkSentinelSlice.includes('if (nextKey !== prevActivePath)') &&
    backlinkSentinelSlice.includes('prevActivePath = nextKey;') &&
    backlinkSentinelSlice.includes('refreshBacklinksForCurrentTab();'),
  'refreshBacklinksForCurrentTab deve ser protegido por prevActivePath'
);
console.log('✓ PERF-01 AC2: reactive title, backlink, and dir updates guarded by sentinels');

// PERF-02 AC3: saveTab preserves isDirty when content changes during async write
const saveTabSlice = sliceBlock(appSvelte, 'async function saveTab(', 'async function saveCurrentFile(');
const awaitIdx = saveTabSlice.indexOf('await fsService.writeTextFile');
const savedIdx = saveTabSlice.indexOf('const savedContent = targetTab.content');
const clearIdx = saveTabSlice.indexOf('targetTab.isDirty = false');
assert.ok(savedIdx !== -1 && awaitIdx !== -1 && savedIdx < awaitIdx, 'savedContent deve ser capturado antes do await');
assert.ok(clearIdx > awaitIdx && saveTabSlice.includes('if (targetTab.content === savedContent)'), 'isDirty = false só pode rodar após await se targetTab.content === savedContent');
console.log('✓ PERF-02 AC3: saveTab preserves isDirty when content changes during async write');

// PERF-02 AC4: handleSelectTab strips YAML frontmatter via extractFrontmatter
const selectTabSlice = sliceBlock(appSvelte, 'async function handleSelectTab(', 'async function handleOpenTerminalInFolder(');
assert.ok(
  selectTabSlice.includes('targetTab.isMarkdown') &&
    selectTabSlice.includes('extractFrontmatter(diskContent)') &&
    selectTabSlice.includes('targetTab.content = parsed.body;') &&
    selectTabSlice.includes('targetTab.frontmatter = parsed.frontmatter;'),
  'handleSelectTab deve aplicar extractFrontmatter(diskContent) e atualizar body e frontmatter'
);
console.log('✓ PERF-02 AC4: handleSelectTab strips YAML frontmatter via extractFrontmatter');

// PERF-02 AC5: unified content change handler used for both panes
assert.ok(
  appSvelte.includes('function updateTabContent(') &&
    appSvelte.includes('updateTabContent(activeTab, newMarkdown)') &&
    appSvelte.includes('updateTabContent(secondaryTab, newMarkdown)'),
  'App.svelte deve unificar handleEditorContentChange e handleSecondaryEditorContentChange em updateTabContent'
);
console.log('✓ PERF-02 AC5: unified content change handler used for both panes');

// PERF-03 AC6 & AC7: CodeViewer updateListener & docLines
const updateListenerSlice = sliceBlock(codeViewerSvelte, 'cm.EditorView.updateListener.of(', 'cm.EditorView.lineWrapping');
assert.ok(
  updateListenerSlice.includes('rawOriginalContent = val;') &&
    updateListenerSlice.indexOf('rawOriginalContent = val;') < updateListenerSlice.indexOf('content = val;'),
  'CodeViewer updateListener deve atualizar rawOriginalContent = val antes de content = val'
);
console.log('✓ PERF-03 AC6: CodeViewer syncs rawOriginalContent on edit');

assert.ok(
  updateListenerSlice.includes('if (update.docChanged) {') &&
    updateListenerSlice.indexOf('docLines = update.state.doc.lines;') < updateListenerSlice.indexOf('if (!ignoreProgrammaticUpdate)') &&
    codeViewerSvelte.includes('view.state.doc.lines'),
  'CodeViewer deve atualizar docLines = update.state.doc.lines em qualquer docChanged (inclusive programático)'
);
console.log('✓ PERF-03 AC7: CodeViewer uses view.state.doc.lines for lineCount');

// PERF-05 AC1 & AC2: Editor selection-only vs debounced docChanged metrics + onDestroy cleanup
const handleSelSlice = sliceBlock(editorSvelte, 'function handleSelection(', 'export function alignTypewriter(');
assert.ok(
  !handleSelSlice.includes('onHeadingsChange(') &&
    !handleSelSlice.includes('onStatsChange(') &&
    !handleSelSlice.includes('recalculateDocumentMetrics('),
  'handleSelection não deve recalcular headings ou stats em mudanças apenas de cursor'
);
console.log('✓ PERF-05 AC1: selection-only updates skip headings and stats recalculation');

const dispatchSlice = sliceBlock(editorSvelte, 'dispatchTransaction(transaction)', 'handlePaste(view, event)');
const editorDestroySlice = sliceBlock(editorSvelte, 'onDestroy(() => {', '// Atualiza decorações');
assert.ok(
  dispatchSlice.includes('if (transaction.docChanged)') &&
    dispatchSlice.includes('scheduleMetricsUpdate(editorView!)') &&
    editorSvelte.includes('}, 200);') &&
    editorDestroySlice.includes('clearTimeout(statsDebounceTimer)'),
  'Editor.svelte deve agendar métricas com debounce de 200ms em docChanged e limpar timer no onDestroy'
);
console.log('✓ PERF-05 AC2: docChanged triggers 200ms debounced headings and stats update');

// PERF-06 AC4: CodeViewer lazy-loads all @codemirror/* modules via dynamic import()
const requiredCmModules = [
  '@codemirror/view',
  '@codemirror/state',
  '@codemirror/language',
  '@codemirror/theme-one-dark',
  '@codemirror/lang-json',
  '@codemirror/lang-html',
  '@codemirror/lang-javascript',
  '@codemirror/lang-css',
  '@codemirror/lang-rust',
  '@codemirror/lang-python',
  '@codemirror/lang-yaml'
];
for (const mod of requiredCmModules) {
  assert.ok(codeViewerSvelte.includes(`import('${mod}')`), `CodeViewer deve carregar ${mod} via import() dinâmico`);
}
assert.ok(
  !/^import\s+\{[^}]*\}\s+from\s+['"]@codemirror\//m.test(codeViewerSvelte) && codeViewerSvelte.includes('if (isDestroyed || !containerEl || seq !== initSeq) return;'),
  'CodeViewer não deve ter imports estáticos de valor de @codemirror/* e deve abortar se desmontado'
);
console.log('✓ PERF-06 AC4: CodeViewer lazy-loads CodeMirror modules via dynamic import');

// PERF-04 AC1, AC2, AC3: Scoped onDestroy cleanup in TerminalPanel, Sidebar, CodeViewer
const termDestroySlice = sliceBlock(termPanelSvelte, 'onDestroy(() => {', '</script>');
const sidebarDestroySlice = sliceBlock(sidebarSvelte, 'onDestroy(() => {', '$: documentTasks');
const codeViewerDestroySlice = sliceBlock(codeViewerSvelte, 'onDestroy(() => {', '$: lineCount');

assert.ok(
  termDestroySlice.includes('unsubscribeTaskLock()') && sidebarDestroySlice.includes('unsubscribeTaskLock()'),
  'TerminalPanel.svelte e Sidebar.svelte devem invocar unsubscribeTaskLock() dentro de onDestroy'
);
console.log('✓ PERF-04 AC1: taskLockStore subscriptions cleaned up on destroy');

assert.ok(
  termDestroySlice.includes('clearTimeout(copyTimeout)') &&
    termDestroySlice.includes('clearTimeout(insertTimeout)') &&
    termDestroySlice.includes('trackedTimers.forEach((id) => clearTimeout(id))') &&
    termDestroySlice.includes('activeResizeCleanup()') &&
    !termPanelSvelte.includes('setTimeout(() => fitAll()'),
  'TerminalPanel.svelte deve rastrear e limpar todos os timers e listeners de resize dentro de onDestroy'
);
console.log('✓ PERF-04 AC2: TerminalPanel timers and window resize listeners cleaned up in onDestroy');

assert.ok(
  codeViewerDestroySlice.includes('clearTimeout(copyTimeout)'),
  'CodeViewer.svelte deve limpar copyTimeout dentro de onDestroy'
);
console.log('✓ PERF-04 AC3: CodeViewer clears copyTimeout in onDestroy');

// PERF-08 AC4: Sidebar outline-only task scan
assert.ok(
  sidebarSvelte.includes("activeTab === 'outline' ? extractTasksFromMarkdown(activeDocumentContent, activeDocumentPath) : []"),
  'Sidebar.svelte deve guardar extractTasksFromMarkdown com activeTab === outline'
);
console.log('✓ PERF-08 AC4: Sidebar guards extractTasksFromMarkdown with activeTab === outline');

// PERF-05 AC3: Runtime verification of ProseMirror O(N) converters & extractFrontmatter CRLF
const convertersSlice = sliceBlock(pmSetupTs, 'export function convertWikiLinksInDoc', 'export const focusPluginKey');
assert.ok(
  !convertersSlice.includes('while (hasReplacements)') &&
    !convertersSlice.includes('while (replacedBlock)') &&
    !convertersSlice.includes('while (replacedInline)') &&
    !convertersSlice.includes('while (replaced)') &&
    convertersSlice.includes('for (let i = replacements.length - 1; i >= 0; i--)'),
  'Conversores ProseMirror devem coletar em 1 passada e aplicar em ordem reversa'
);

const viteServer = await createServer({
  root,
  logLevel: 'silent',
  server: { middlewareMode: true },
  appType: 'custom'
});
try {
  const pm = await viteServer.ssrLoadModule('/src/lib/editor/proseMirrorSetup.ts');
  const fm = await viteServer.ssrLoadModule('/src/lib/utils/frontmatter.ts');

  const fmRes = fm.extractFrontmatter('---\r\ntitle: Test\r\n---\r\nBody');
  assert.strictEqual(fmRes.frontmatter, 'title: Test');
  assert.strictEqual(fmRes.body, 'Body');

  const rawDoc = pm.veuMarkdownParser.parse(
    'Veja [[nota-a]] e [[nota-b|Alias B]] com $a+b$ e $c+d$.\n\n$$\nx^2 + y^2 = z^2\n$$\n\n```mermaid\ngraph TD\n  A --> B\n```'
  );
  let converted = pm.convertWikiLinksInDoc(rawDoc, pm.veuSchema);
  converted = pm.convertMathInDoc(converted, pm.veuSchema);
  converted = pm.convertMermaidInDoc(converted, pm.veuSchema);

  let wikiCount = 0;
  let mathInlineCount = 0;
  let mathBlockCount = 0;
  let mermaidCount = 0;
  converted.descendants((node) => {
    if (node.isText && node.marks.some((m) => m.type.name === 'wiki_link')) wikiCount++;
    if (node.type.name === 'math_inline') mathInlineCount++;
    if (node.type.name === 'math_block') mathBlockCount++;
    if (node.type.name === 'mermaid_block') mermaidCount++;
  });
  assert.strictEqual(wikiCount, 2, 'Deve converter 2 wiki-links em passada única');
  assert.strictEqual(mathInlineCount, 2, 'Deve converter 2 fórmulas math_inline em passada única');
  assert.strictEqual(mathBlockCount, 1, 'Deve converter 1 bloco math_block em passada única');
  assert.strictEqual(mermaidCount, 1, 'Deve converter 1 bloco mermaid_block em passada única');
} finally {
  await viteServer.close();
}
console.log('✓ PERF-05 AC3: ProseMirror converters use single-pass reverse-order replacement');
