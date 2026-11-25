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
