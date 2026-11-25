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
