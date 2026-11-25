import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const appSvelte = fs.readFileSync(path.join(root, 'src', 'App.svelte'), 'utf8');

// PERF-01 AC1: tabs array not cloned when already dirty
assert.ok(
  appSvelte.includes('const wasDirty = ') && appSvelte.includes('if (!wasDirty)'),
  'App.svelte deve verificar wasDirty antes de reatribuir tabs = [...tabs]'
);
console.log('✓ PERF-01 AC1: tabs array not cloned when already dirty');

// PERF-01 AC2: sentinel guards for title, backlinks, and active document dir
assert.ok(
  appSvelte.includes('prevTitleKey') &&
    appSvelte.includes('prevActivePath') &&
    appSvelte.includes('prevActiveDirPath'),
  'App.svelte deve proteger blocos $: com sentinelas prevTitleKey, prevActivePath e prevActiveDirPath'
);
console.log('✓ PERF-01 AC2: reactive title, backlink, and dir updates guarded by sentinels');

// PERF-02 AC3: saveTab preserves isDirty when content changes during async write
const saveTabSlice = appSvelte.slice(appSvelte.indexOf('async function saveTab('), appSvelte.indexOf('async function saveCurrentFile('));
assert.ok(
  saveTabSlice.includes('const savedContent = targetTab.content') &&
    saveTabSlice.includes('if (targetTab.content === savedContent)'),
  'saveTab deve capturar savedContent antes do await e só limpar isDirty se targetTab.content === savedContent'
);
console.log('✓ PERF-02 AC3: saveTab preserves isDirty when content changes during async write');

// PERF-02 AC4: handleSelectTab strips YAML frontmatter via extractFrontmatter
const selectTabSlice = appSvelte.slice(appSvelte.indexOf('async function handleSelectTab('), appSvelte.indexOf('async function handleSelectTab(') + 1200);
assert.ok(
  selectTabSlice.includes('extractFrontmatter(diskContent)') && selectTabSlice.includes('targetTab.frontmatter = parsed.frontmatter'),
  'handleSelectTab deve aplicar extractFrontmatter(diskContent) ao recarregar aba Markdown'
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

// PERF-03 AC6 & AC7, PERF-04 AC3, PERF-06 AC4: CodeViewer fixes
const codeViewerSvelte = fs.readFileSync(path.join(root, 'src', 'lib', 'components', 'CodeViewer.svelte'), 'utf8');
assert.ok(
  codeViewerSvelte.includes('rawOriginalContent = val;'),
  'CodeViewer.svelte deve sincronizar rawOriginalContent = val no updateListener'
);
console.log('✓ PERF-03 AC6: CodeViewer syncs rawOriginalContent on edit');

assert.ok(
  codeViewerSvelte.includes('view.state.doc.lines'),
  'CodeViewer.svelte deve ler view.state.doc.lines para lineCount'
);
console.log('✓ PERF-03 AC7: CodeViewer uses view.state.doc.lines for lineCount');

assert.ok(
  !codeViewerSvelte.includes("import { EditorView,") &&
    codeViewerSvelte.includes("import('@codemirror/view')") &&
    codeViewerSvelte.includes("import('@codemirror/lang-json')") &&
    codeViewerSvelte.includes('isDestroyed'),
  'CodeViewer.svelte deve carregar @codemirror/* dinamicamente via import() com guarda de unmount'
);
console.log('✓ PERF-06 AC4: CodeViewer lazy-loads CodeMirror modules via dynamic import');

assert.ok(
  codeViewerSvelte.includes('if (copyTimeout) clearTimeout(copyTimeout);'),
  'CodeViewer.svelte deve limpar copyTimeout no onDestroy'
);
console.log('✓ PERF-04 AC3: CodeViewer clears copyTimeout in onDestroy');

// PERF-05 AC1 & AC2: Editor selection-only vs debounced docChanged metrics
const editorSvelte = fs.readFileSync(path.join(root, 'src', 'lib', 'components', 'Editor.svelte'), 'utf8');
const handleSelSlice = editorSvelte.slice(editorSvelte.indexOf('function handleSelection('), editorSvelte.indexOf('export function alignTypewriter('));
assert.ok(
  !handleSelSlice.includes('onHeadingsChange(') && !handleSelSlice.includes('onStatsChange('),
  'handleSelection não deve recalcular headings ou stats em mudanças apenas de cursor'
);
console.log('✓ PERF-05 AC1: selection-only updates skip headings and stats recalculation');

assert.ok(
  editorSvelte.includes('scheduleMetricsUpdate(') &&
    editorSvelte.includes('200') &&
    editorSvelte.includes('if (statsDebounceTimer)'),
  'Editor.svelte deve agendar recálculo de métricas com debounce de 200ms em docChanged e limpar no onDestroy'
);
console.log('✓ PERF-05 AC2: docChanged triggers 200ms debounced headings and stats update');

// PERF-05 AC3: ProseMirror converters use single-pass reverse-order replacement
const pmSetupTs = fs.readFileSync(path.join(root, 'src', 'lib', 'editor', 'proseMirrorSetup.ts'), 'utf8');
const convertersSlice = pmSetupTs.slice(
  pmSetupTs.indexOf('export function convertWikiLinksInDoc'),
  pmSetupTs.indexOf('export const focusPluginKey')
);
assert.ok(
  !convertersSlice.includes('while (hasReplacements)') &&
    !convertersSlice.includes('while (replacedBlock)') &&
    !convertersSlice.includes('while (replacedInline)') &&
    !convertersSlice.includes('while (replaced)') &&
    convertersSlice.includes('for (let i = replacements.length - 1; i >= 0; i--)'),
  'Conversores ProseMirror devem coletar em 1 passada e aplicar em ordem reversa'
);

const { createServer } = await import('vite');
const viteServer = await createServer({
  root,
  logLevel: 'silent',
  server: { middlewareMode: true },
  appType: 'custom'
});
try {
  const pm = await viteServer.ssrLoadModule('/src/lib/editor/proseMirrorSetup.ts');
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

// PERF-04 AC2: TerminalPanel timers and window resize listeners cleaned up in onDestroy
const termPanelSvelte = fs.readFileSync(path.join(root, 'src', 'lib', 'components', 'TerminalPanel.svelte'), 'utf8');
assert.ok(
  termPanelSvelte.includes('unsubscribeTaskLock') &&
    termPanelSvelte.includes('if (unsubscribeTaskLock) unsubscribeTaskLock();') &&
    termPanelSvelte.includes('if (copyTimeout) clearTimeout(copyTimeout);') &&
    termPanelSvelte.includes('if (insertTimeout) clearTimeout(insertTimeout);') &&
    termPanelSvelte.includes('if (activeResizeCleanup)'),
  'TerminalPanel.svelte deve limpar unsubscribeTaskLock, timers e listeners de resize no onDestroy'
);
console.log('✓ PERF-04 AC2: TerminalPanel timers and window resize listeners cleaned up in onDestroy');

// PERF-04 AC1 & PERF-08 AC4: Sidebar taskLockStore cleanup and outline-only task scan
const sidebarSvelte = fs.readFileSync(path.join(root, 'src', 'lib', 'components', 'Sidebar.svelte'), 'utf8');
assert.ok(
  sidebarSvelte.includes('unsubscribeTaskLock') &&
    sidebarSvelte.includes('onDestroy(') &&
    termPanelSvelte.includes('unsubscribeTaskLock'),
  'TerminalPanel.svelte e Sidebar.svelte devem limpar subscription de taskLockStore no onDestroy'
);
console.log('✓ PERF-04 AC1: taskLockStore subscriptions cleaned up on destroy');

assert.ok(
  sidebarSvelte.includes("activeTab === 'outline' ? extractTasksFromMarkdown(activeDocumentContent, activeDocumentPath) : []"),
  'Sidebar.svelte deve guardar extractTasksFromMarkdown com activeTab === outline'
);
console.log('✓ PERF-08 AC4: Sidebar guards extractTasksFromMarkdown with activeTab === outline');
