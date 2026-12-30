import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const read = (/** @type {string} */ p) => fs.readFileSync(path.join(rootDir, p), 'utf8');
const exists = (/** @type {string} */ p) => fs.existsSync(path.join(rootDir, p));

export async function run() {
  // CLN-01: no plugin-fs/plugin-shell JS wrappers, grants or Rust registration (dialog intact)
  const pkg = JSON.parse(read('package.json'));
  assert.ok(!pkg.dependencies['@tauri-apps/plugin-fs'], 'package.json must not depend on plugin-fs');
  assert.ok(!pkg.dependencies['@tauri-apps/plugin-shell'], 'package.json must not depend on plugin-shell');
  assert.ok(pkg.dependencies['@tauri-apps/plugin-dialog'], 'package.json must keep plugin-dialog');
  const caps = read('src-tauri/capabilities/default.json');
  assert.ok(!caps.includes('shell:default'), 'capabilities must not grant shell:default');
  assert.ok(!caps.includes('"fs:default"') && !caps.includes("'fs:default'"), 'capabilities must not grant fs:default');
  assert.ok(caps.includes('dialog:default'), 'capabilities must keep dialog:default');
  const libRs = read('src-tauri/src/lib.rs');
  assert.ok(!libRs.includes('tauri_plugin_shell::init()'), 'lib.rs must not register plugin-shell');
  assert.ok(!libRs.includes('tauri_plugin_fs::init()'), 'lib.rs must not register plugin-fs');
  assert.ok(libRs.includes('tauri_plugin_dialog::init()'), 'lib.rs must keep plugin-dialog');
  console.log('✓ CLN-01: shell/fs plugins unwired on JS, grants and Rust sides');

  // CLN-03: no serde_json, dirs or uuid direct cargo deps
  const cargoToml = read('src-tauri/Cargo.toml');
  assert.ok(!/^serde_json\s*=/m.test(cargoToml), 'Cargo.toml must not depend on serde_json');
  assert.ok(!/^dirs\s*=/m.test(cargoToml), 'Cargo.toml must not depend on dirs');
  assert.ok(!/^uuid\s*=/m.test(cargoToml), 'Cargo.toml must not depend on uuid');
  console.log('✓ CLN-03: serde_json, dirs and uuid removed from Cargo.toml');

  // CLN-04: tool_path module gone
  assert.ok(!exists('src-tauri/src/utils/tool_path.rs'), 'tool_path.rs must not exist');
  assert.ok(!read('src-tauri/src/utils/mod.rs').includes('tool_path'), 'utils/mod.rs must not declare tool_path');
  console.log('✓ CLN-04: tool_path module deleted');

  // CLN-09: no ai_processes map or write-only current_path
  const stateRs = read('src-tauri/src/state.rs');
  assert.ok(!stateRs.includes('ai_processes'), 'state.rs must not declare ai_processes');
  assert.ok(!stateRs.includes('current_path'), 'state.rs must not declare current_path');
  assert.ok(!read('src-tauri/src/commands/watcher_cmd.rs').includes('current_path'), 'watcher_cmd.rs must not write current_path');
  console.log('✓ CLN-09: ai_processes and current_path removed');

  // CLN-02: veu-logo.png gone, icon.png kept, zero references repo-wide
  assert.ok(!exists('public/veu-logo.png'), 'public/veu-logo.png must not exist');
  assert.ok(exists('public/icon.png'), 'public/icon.png must be kept');
  const scanRoots = ['src', 'Docs', 'scripts', 'tests'];
  const hits = [];
  const scan = (/** @type {string} */ dir) => {
    for (const e of fs.readdirSync(path.join(rootDir, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (rel === 'scripts/test_cleanup_101.mjs') continue;
      if (e.isDirectory()) scan(rel);
      else if (/\.(svelte|ts|js|mjs|html|md|json)$/.test(e.name) && read(rel).includes('veu-logo.png')) hits.push(rel);
    }
  };
  scanRoots.forEach(scan);
  if (read('index.html').includes('veu-logo.png')) hits.push('index.html');
  assert.deepStrictEqual(hits, [], `veu-logo.png must have zero references, found in: ${hits.join(', ')}`);
  console.log('✓ CLN-02: veu-logo.png deleted with zero references');

  // CLN-11: dead AI suites gone, AD-040/041 superseded without phantom paths
  assert.ok(!exists('scripts/test_ai_context_and_tokens.mjs'), 'test_ai_context_and_tokens.mjs must not exist');
  assert.ok(!exists('scripts/test_ai_terminal_monitor_and_project_sessions.mjs'), 'test_ai_terminal_monitor_and_project_sessions.mjs must not exist');
  const stateMd = read('.specs/STATE.md');
  assert.ok(!stateMd.includes('test_ai_native_chat'), 'STATE.md must not reference test_ai_native_chat');
  assert.ok(!stateMd.includes('test_ai_chat_ux'), 'STATE.md must not reference test_ai_chat_ux');
  const adBlock = stateMd.slice(stateMd.indexOf('### AD-040'), stateMd.indexOf('### AD-042'));
  assert.ok(!adBlock.includes('**Status**: active'), 'AD-040/041 must not read active');
  console.log('✓ CLN-11: dead AI suites deleted, AD-040/041 superseded');

  // CLN-12: empty scaffold dirs gone
  assert.ok(!exists('src/lib/ai'), 'src/lib/ai must not exist');
  assert.ok(!exists('src/stores'), 'src/stores must not exist');
  console.log('✓ CLN-12: empty dirs removed');

  // CLN-13: the four manifests report the same release version
  const { version } = pkg;
  assert.match(version, /^\d+\.\d+\.\d+$/, 'package.json must report a release version');
  assert.strictEqual(JSON.parse(read('src-tauri/tauri.conf.json')).version, version, `tauri.conf.json must report ${version}`);
  assert.strictEqual(read('src-tauri/Cargo.toml').match(/^version = "([^"]+)"$/m)?.[1], version, `Cargo.toml must report ${version}`);
  assert.strictEqual(read('src-tauri/Cargo.lock').match(/name = "veu-md"\nversion = "([^"]+)"/)?.[1], version, `Cargo.lock must report veu-md ${version}`);
  console.log(`✓ CLN-13: version ${version} synced in the four manifests`);

  // CLN-05: dead handlers, props, threading and helpers gone
  const appSrc = read('src/App.svelte');
  assert.ok(!appSrc.includes('function closeFolder('), 'App.svelte must not define closeFolder');
  assert.ok(!appSrc.includes('handleRunTerminalCommand'), 'App.svelte must not define handleRunTerminalCommand');
  assert.ok(!appSrc.includes('activeDocumentPath={'), 'App.svelte must not thread activeDocumentPath');
  assert.ok(!appSrc.includes('activeDocumentContent={'), 'App.svelte must not thread activeDocumentContent');
  const termSrc = read('src/lib/components/TerminalPanel.svelte');
  assert.ok(!termSrc.includes('runCommandInTerminal'), 'TerminalPanel must not define runCommandInTerminal');
  assert.ok(!termSrc.includes('handleInjectActiveSpec'), 'TerminalPanel must not define handleInjectActiveSpec');
  assert.ok(!termSrc.includes('activeDocumentPath'), 'TerminalPanel must not declare activeDocumentPath');
  const sidebarSrc = read('src/lib/components/Sidebar.svelte');
  assert.ok(!sidebarSrc.includes('activeDocumentContent'), 'Sidebar must not declare activeDocumentContent');
  assert.ok(!sidebarSrc.includes('activeDocumentPath'), 'Sidebar must not declare activeDocumentPath');
  assert.ok(!read('src/lib/editor/proseMirrorSetup.ts').includes('getActiveDocumentDir'), 'proseMirrorSetup must not define getActiveDocumentDir');
  assert.ok(!read('src/lib/components/CodeViewer.svelte').includes('export function focus('), 'CodeViewer must not export focus');
  console.log('✓ CLN-05: dead handlers and props deleted');

  // CLN-06: module-internal symbols unexported
  assert.ok(!read('src/lib/utils/templateRegistry.ts').includes('export function resolveDefaultVariables'), 'resolveDefaultVariables must not be exported');
  const termCtx = read('src/lib/utils/terminalContext.ts');
  assert.ok(!termCtx.includes('export function detectConfirmationPrompt'), 'detectConfirmationPrompt must not be exported');
  assert.ok(!termCtx.includes('export interface FooterActionsInput'), 'FooterActionsInput must not be exported');
  assert.ok(!termCtx.includes('export interface FooterActionsState'), 'FooterActionsState must not be exported');
  assert.ok(!read('src/lib/theme/themeStore.ts').includes('export function applyThemeToDOM'), 'applyThemeToDOM must not be exported');
  assert.ok(!read('src/main.ts').includes('export default'), 'main.ts must not default-export app');
  assert.ok(!read('src/lib/stores/projectStore.ts').includes('export function saveRecentProjectsToStorage'), 'saveRecentProjectsToStorage must not be exported');
  assert.ok(!read('src/lib/types.ts').includes('export interface TagStyle'), 'TagStyle must not be exported');
  assert.ok(!read('src/lib/theme/terminalTheme.ts').includes('export interface XtermThemePalette'), 'XtermThemePalette must not be exported');
  assert.ok(!read('src/lib/stores/diffAuditStore.ts').includes('export interface DiffAuditState'), 'DiffAuditState must not be exported');
  assert.ok(!read('src/lib/stores/modalStore.ts').includes('export interface ModalQueueState'), 'ModalQueueState must not be exported');
  assert.ok(!read('src/lib/utils/frontmatter.ts').includes('export interface FrontmatterResult'), 'FrontmatterResult must not be exported');
  assert.ok(!read('src/types/ipc.ts').includes('export type IpcCommandName'), 'IpcCommandName must not be exported');
  console.log('✓ CLN-06: internal symbols unexported');

  // CLN-07: Editor.svelte imports no EditorState or EditorSelection
  const editorImportLines = read('src/lib/components/Editor.svelte').split('\n').filter((l) => l.trim().startsWith('import'));
  assert.ok(!editorImportLines.some((l) => /\bEditorState\b/.test(l)), 'Editor.svelte must not import EditorState');
  assert.ok(!editorImportLines.some((l) => /\bEditorSelection\b/.test(l)), 'Editor.svelte must not import EditorSelection');
  console.log('✓ CLN-07: unused Editor imports removed');

  // CLN-10: GhostDiff dead chain gone, IpcError deleted
  const ghostSrc = read('src/lib/components/GhostDiffViewer.svelte');
  assert.ok(!ghostSrc.includes('fileName'), 'GhostDiffViewer must not declare fileName');
  assert.ok(!ghostSrc.includes('_currentFile'), 'GhostDiffViewer must not keep _currentFile');
  assert.ok(!ghostSrc.includes('idx'), 'GhostDiffViewer must not declare idx');
  const auditModalSrc = read('src/lib/components/AuditDiffModal.svelte');
  assert.ok(auditModalSrc.includes('<GhostDiffViewer'), 'AuditDiffModal must keep embedding GhostDiffViewer');
  assert.ok(!auditModalSrc.includes('fileName={$selectedDiffItem.path}'), 'AuditDiffModal must not pass fileName');
  const ipcTypesSrc = read('src/types/ipc.ts');
  assert.ok(!ipcTypesSrc.includes('IpcError'), 'ipc.ts must not declare IpcError');
  assert.ok(!ipcTypesSrc.includes('formatIpcError'), 'ipc.ts must not define formatIpcError');
  console.log('✓ CLN-10: GhostDiff chain and IpcError cleaned');

  // CLN-08: dead CSS gone, live mermaid rules kept, print hides drawer
  const appCss = read('src/app.css');
  assert.ok(!appCss.includes('ai-mermaid-render'), 'app.css must not contain ai-mermaid-render selectors');
  assert.ok(!appCss.includes('is-editor-empty'), 'app.css must not contain is-editor-empty rule');
  assert.ok(appCss.includes('.veu-mermaid-render svg'), 'app.css must keep veu-mermaid-render rules');
  assert.ok(!appCss.includes('.theme-settings'), 'app.css must not reference theme-settings');
  assert.ok(appCss.includes('.theme-drawer,'), 'print block must hide theme-drawer');
  console.log('✓ CLN-08: dead CSS removed, print fixed');

  // CLN-15: KaTeX CSS loads lazily with the JS
  assert.ok(!read('src/main.ts').includes('katex/dist/katex.min.css'), 'main.ts must not import katex CSS eagerly');
  assert.ok(read('src/lib/editor/mathNodeView.ts').includes("import('katex/dist/katex.min.css')"), 'mathNodeView must lazy-load katex CSS');
  console.log('✓ CLN-15: KaTeX CSS lazy-loaded');

  // CLN-16: Google Fonts never block first paint
  const indexHtml = read('index.html');
  assert.ok(!/rel="stylesheet"[^>]*fonts\.googleapis/.test(indexHtml) && !/fonts\.googleapis[^>]*rel="stylesheet"/.test(indexHtml), 'index.html must not block on fonts stylesheet');
  assert.ok(read('src/main.ts').includes('fonts.googleapis.com/css2'), 'fonts must load via runtime injection');
  console.log('✓ CLN-16: fonts load async at runtime');

  // CLN-20: single katex copy for app and mermaid
  const pkgLock = read('package-lock.json');
  assert.ok(!pkgLock.includes('mermaid/node_modules/katex'), 'lockfile must not nest katex under mermaid');
  assert.ok(!exists('node_modules/mermaid/node_modules/katex'), 'nested mermaid katex must not be installed');
  console.log('✓ CLN-20: katex deduped to one copy');

  // CLN-17: TerminalPanel (and xterm) loads on demand, never in the entry
  const appSrcLines = appSrc.split('\n').filter((l) => l.trim().startsWith('import'));
  assert.ok(!appSrcLines.some((l) => /import\s+TerminalPanel\s+from/.test(l)), 'App must not statically import TerminalPanel');
  assert.ok(appSrc.includes("import('./lib/components/TerminalPanel.svelte')"), 'App must dynamic-import TerminalPanel');
  assert.ok(appSrc.includes('import type TerminalPanel'), 'App must keep the TerminalPanel type import');
  assert.ok(appSrc.includes('onTerminalStatusChange'), 'App must keep wiring onTerminalStatusChange');
  console.log('✓ CLN-17: TerminalPanel dynamically imported');

  // CLN-18: default diagram renders never pull the elk layout chunk
  assert.ok(!read('src/lib/editor/mermaidNodeView.ts').includes('elk'), 'mermaidNodeView must never name elk');
  assert.ok(read('src/lib/editor/mermaidNodeView.ts').includes("layout: 'dagre'"), 'mermaid config must pin the dagre layout');
  console.log('✓ CLN-18: no elk reference in mermaid loader (e2e locks network behavior)');

  // CLN-19: vendor split configured in the build
  const viteCfg = read('vite.config.ts');
  assert.ok(viteCfg.includes('manualChunks'), 'vite.config must define manualChunks');
  assert.ok(viteCfg.includes('vendor'), 'vite.config must emit a vendor chunk');
  console.log('✓ CLN-19: manualChunks vendor split configured');

  // CLN-21: tab close/save cancel autosave via store helpers, no local shadow map
  assert.ok(!appSrc.includes('let autoSaveTimeouts'), 'App must not keep a local autoSaveTimeouts map');
  assert.ok(!appSrc.includes('clearTimeout(autoSaveTimeouts'), 'App must not clearTimeout the raw map');
  assert.ok(!appSrc.includes('getAutoSaveTimeoutsMap'), 'App must not import the raw map getter');
  const clearTabCalls = (appSrc.match(/clearTabAutoSave\(/g) || []).length;
  assert.ok(clearTabCalls >= 2, `App must call clearTabAutoSave on save+close paths (found ${clearTabCalls})`);
  const clearAllCalls = (appSrc.match(/clearAllTabAutoSaves\(\)/g) || []).length;
  assert.ok(clearAllCalls >= 2, `App must call clearAllTabAutoSaves on teardown paths (found ${clearAllCalls})`);
  assert.ok(read('src/lib/stores/tabStore.ts').includes('export function getAutoSaveTimeoutsMap'), 'tabStore must keep the getter test boundary');
  console.log('✓ CLN-21: autosave cancelled via store helpers');

  // CLN-26: versioned katex renders, fresh alt/title, guarded src resolution
  const mathSrc = read('src/lib/editor/mathNodeView.ts');
  assert.strictEqual((mathSrc.match(/\+\+renderSeq/g) || []).length, 2, 'both math views must version renders');
  assert.strictEqual((mathSrc.match(/seq !== renderSeq/g) || []).length, 2, 'both math views must drop stale renders');
  const pmSetupSrc = read('src/lib/editor/proseMirrorSetup.ts');
  assert.ok(pmSetupSrc.includes('newSrc !== currentSrc'), 'image update must skip redundant src resolution');
  assert.ok(pmSetupSrc.includes("removeAttribute('alt')"), 'image update must drop stale alt');
  assert.ok(pmSetupSrc.includes("removeAttribute('title')"), 'image update must drop stale title');
  console.log('✓ CLN-26: katex versioned, image attrs fresh');

  // CLN-27: no execCommand, destroyed views clear the global ref
  assert.ok(!pmSetupSrc.includes('execCommand'), 'copy path must not use execCommand');
  assert.ok(pmSetupSrc.includes('writeText(plainText)'), 'copy fallback must use clipboard.writeText');
  assert.ok(appSrc.includes('const copyOk = await copyFormattedHtml(html, plainText);'), 'copy caller must branch on the result');
  const editorSrc = read('src/lib/components/Editor.svelte');
  assert.ok(editorSrc.includes('__veuActiveEditorView === editorView'), 'destroy must identify its own global ref');
  assert.ok(editorSrc.includes('__veuActiveEditorView = null'), 'destroy must clear the global ref');
  console.log('✓ CLN-27: modern clipboard, global ref cleared');

  // CLN-28: debounce path documented and used, smart-paste flag constant
  const projectStoreSrc = read('src/lib/stores/projectStore.ts');
  assert.ok(projectStoreSrc.includes('debounced path'), 'store save must document the debounce path');
  const debouncedCalls = (appSrc.match(/debouncedSaveProjects\(\);/g) || []).length;
  assert.ok(debouncedCalls >= 2, `rapid-fire sites must use debouncedSaveProjects (found ${debouncedCalls})`);
  assert.ok(appSrc.includes('const smartPasteSanitizeAi = true;'), 'smart-paste flag must be a constant');
  assert.ok(!appSrc.includes('let smartPasteSanitizeAi'), 'smart-paste flag must not be a mutable let');
  console.log('✓ CLN-28: debounce documented and used');

  // CLN-22: no per-keystroke whole-doc serialize, decorations, deep-compare or sync metrics
  const dispatchSlice = editorSrc.slice(editorSrc.indexOf('dispatchTransaction(transaction)'), editorSrc.indexOf('handlePaste(view, event)'));
  assert.ok(dispatchSlice.includes('if (transaction.docChanged)'), 'dispatch must stay gated on docChanged');
  assert.ok(!dispatchSlice.includes('.serialize('), 'dispatch must not serialize synchronously per keystroke');
  assert.ok(dispatchSlice.includes('scheduleContentChange('), 'dispatch must debounce content propagation');
  assert.ok(dispatchSlice.includes('scheduleMetricsUpdate(editorView!)'), 'dispatch must keep debounced metrics');
  assert.ok(editorSrc.includes('export function flushPendingChange('), 'Editor must expose flushPendingChange');
  const editorDestroySlice = editorSrc.slice(editorSrc.indexOf('onDestroy(() => {'), editorSrc.indexOf('// Atualiza decorações'));
  assert.ok(editorDestroySlice.includes('flushPendingChange()'), 'destroy must flush pending content');
  const saveTabSlice = appSrc.slice(appSrc.indexOf('async function saveTab('), appSrc.indexOf('async function saveCurrentFile('));
  assert.ok(saveTabSlice.includes('flushAllEditors();'), 'saveTab must flush editors before reading content');
  const selectTabSlice = appSrc.slice(appSrc.indexOf('async function handleSelectTab('), appSrc.indexOf('async function handleOpenTerminalInFolder('));
  assert.ok(selectTabSlice.includes('flushAllEditors();'), 'handleSelectTab must flush before the dirty check');
  assert.ok(appSrc.includes('bind:this={secondaryEditorRef}'), 'secondary Editor must be flushable');
  assert.ok(!pmSetupSrc.includes('prevState.doc.eq(view.state.doc)'), 'selection plugin must not deep-compare docs');
  assert.ok(pmSetupSrc.includes('prevState.doc !== view.state.doc'), 'selection plugin must use an O(1) doc check');
  assert.ok(pmSetupSrc.includes("new PluginKey('veuTaskList')"), 'task decorations must live in plugin state');
  assert.ok(pmSetupSrc.includes('decos.map(tr.mapping'), 'task decorations must map through transactions');
  assert.ok(pmSetupSrc.includes('taskListPluginKey.getState(state)'), 'task decorations must read cached state');
  console.log('✓ CLN-22: keystroke hot paths debounced and incremental');

  // CLN-23: search, tree and backlinks use precomputed indexes
  const searchModalSrc = read('src/lib/components/GlobalSearchModal.svelte');
  assert.ok(!searchModalSrc.includes('flatMatches.indexOf(m)'), 'search render must not scan per row');
  assert.ok(searchModalSrc.includes('matchIndexByMatch.get(m)'), 'search render must use the precomputed index');
  const fileTreeNodeSrc = read('src/lib/components/FileTreeNode.svelte');
  assert.ok(!fileTreeNodeSrc.includes('Object.keys(gitStatusMap).some'), 'tree must not scan git keys per folder');
  assert.ok(fileTreeNodeSrc.includes('gitChangedDirIndex.has(relativeGitPath)'), 'tree must use the precomputed dir index');
  assert.ok(fileTreeNodeSrc.includes('export let gitChangedDirIndex'), 'tree must receive the dir index');
  assert.ok(fileTreeNodeSrc.includes('{gitChangedDirIndex}'), 'tree recursion must pass the dir index down');
  assert.ok(read('src/lib/components/Sidebar.svelte').includes('gitChangedDirIndex'), 'sidebar must build and pass the dir index');
  const backlinkSrc = read('src/lib/utils/backlinkScanner.ts');
  assert.ok(backlinkSrc.includes('lowerLine.includes(wikiNeedle)'), 'backlinks must reuse precomputed needles');
  assert.ok(!backlinkSrc.includes('lineText.toLowerCase().includes'), 'backlinks must not lowercase inline per check');
  console.log('✓ CLN-23: search, tree and backlinks use indexes');

  // CLN-24: backend hoists invariants, streams search, spawns git once per query
  const fsCmd = read('src-tauri/src/commands/fs_cmd.rs');
  assert.ok(fsCmd.includes('sort_by_cached_key'), 'listing must sort with cached keys');
  assert.ok(!fsCmd.includes('sort_by_key(|a| a.name.to_lowercase())'), 'listing must not lowercase per comparison');
  assert.ok(fsCmd.includes('fn scan_file_for_matches('), 'search must scan files inline while walking');
  assert.ok(!fsCmd.includes('collect_search_files'), 'search must not pre-collect the whole tree');
  assert.ok(fsCmd.includes('fn git_prefix_for_folder('), 'status must resolve prefix without spawning git');
  assert.ok(!fsCmd.includes('"--show-prefix"'), 'status must not spawn rev-parse per query');
  assert.ok(read('src-tauri/src/commands/watcher_cmd.rs').includes('watched_path_buf'), 'watcher must hoist the watched path');
  console.log('✓ CLN-24: backend hot paths streamlined');

  // CLN-25: kill never blocks on the child mutex, shell cached per process
  const ptyCmd = read('src-tauri/src/commands/pty_cmd.rs');
  const killSlice = ptyCmd.slice(ptyCmd.indexOf('pub fn kill_terminal'), ptyCmd.indexOf('#[cfg(test)]'));
  assert.ok(killSlice.includes('try_lock()'), 'kill must not block on the child mutex');
  assert.ok(!killSlice.includes('child.lock()'), 'kill must never blocking-lock the child');
  assert.ok(ptyCmd.includes('OnceLock'), 'shell resolution must be cached per process');
  assert.ok(ptyCmd.includes('get_or_init(resolve_default_shell_uncached)'), 'shell cache must init once');
  const base64Rs = read('src-tauri/src/utils/base64.rs');
  assert.ok(base64Rs.includes('const DECODE_TABLE'), 'base64 must hoist the decode table');
  assert.ok(!base64Rs.includes('let mut decode_table'), 'base64 must not rebuild the table per call');
  console.log('✓ CLN-25: non-blocking kill, cached shell and table');

  // CLN-29: one editorCommands module owns insertTable and insertHorizontalRule
  assert.ok(exists('src/lib/editor/editorCommands.ts'), 'editorCommands.ts must exist');
  const editorCmds = read('src/lib/editor/editorCommands.ts');
  assert.ok(editorCmds.includes('export function insertTable('), 'module must export insertTable');
  assert.ok(editorCmds.includes('export function insertHorizontalRule('), 'module must export insertHorizontalRule');
  const slashSrc = read('src/lib/components/SlashMenu.svelte');
  const topbarSrc = read('src/lib/components/TopBar.svelte');
  for (const [name, src] of [['SlashMenu', slashSrc], ['TopBar', topbarSrc]]) {
    assert.ok(!src.includes('function insertTable()'), `${name} must not define its own insertTable`);
    assert.ok(!src.includes('function insertHorizontalRule()'), `${name} must not define its own insertHorizontalRule`);
    assert.ok(src.includes("from '../editor/editorCommands'"), `${name} must import the shared module`);
  }
  assert.ok(slashSrc.includes('insertTable(editorView)'), 'SlashMenu must call shared insertTable');
  assert.ok(topbarSrc.includes('insertTable(editorView)'), 'TopBar must call shared insertTable');
  assert.ok(topbarSrc.includes('handleInsertTable'), 'TopBar must keep its focus behavior in a wrapper');
  console.log('✓ CLN-29: editor commands unified');

  // CLN-30: one fileIcon module owns icons, colors and type sets
  assert.ok(exists('src/lib/fileIcon.ts'), 'fileIcon.ts must exist');
  const fileIconSrc = read('src/lib/fileIcon.ts');
  assert.ok(fileIconSrc.includes('IMAGE_EXTENSIONS'), 'module must own the image set');
  assert.ok(fileIconSrc.includes('BINARY_EXTENSIONS'), 'module must own the binary set');
  assert.ok(fileIconSrc.includes('export function getFileIcon('), 'module must export getFileIcon');
  assert.ok(fileIconSrc.includes('export function getFileIconColor('), 'module must export getFileIconColor');
  assert.ok(fileIconSrc.includes('export function isViewable('), 'module must export isViewable');
  assert.ok(!fileTreeNodeSrc.includes('const IMAGE_EXTENSIONS'), 'tree must not keep a local image set');
  assert.ok(!fileTreeNodeSrc.includes('const BINARY_EXTENSIONS'), 'tree must not keep a local binary set');
  assert.ok(!fileTreeNodeSrc.includes('function getFileIcon('), 'tree must not keep local getFileIcon');
  assert.ok(!fileTreeNodeSrc.includes('BINARY_EXTENSIONS'), 'tree must resolve types via the module');
  const tabbarSrc = read('src/lib/components/TabBar.svelte');
  assert.ok(!tabbarSrc.includes("'webp', 'bmp', 'ico'"), 'tabs must not keep an inline image list');
  assert.ok(!tabbarSrc.includes("'mts', 'cts'"), 'tabs must not keep inline script lists');
  assert.ok(tabbarSrc.includes("from '../fileIcon'"), 'tabs must import the shared module');
  assert.ok(tabbarSrc.includes('#94a3b8'), 'tabs must keep their txt tint');
  assert.ok(tabbarSrc.includes('tab.isMarkdown'), 'tabs must keep flag-based icons');
  console.log('✓ CLN-30: file icons unified');

  // CLN-31: all modal shells reuse VeuModal backdrop, card, close and Escape
  const veuModalSrc = read('src/lib/components/VeuModal.svelte');
  assert.ok(veuModalSrc.includes("mode === 'shell'"), 'VeuModal must offer a shell mode');
  assert.ok(veuModalSrc.includes('<slot'), 'VeuModal shell must project content');
  assert.ok(veuModalSrc.includes('veu-modal-shell-card'), 'VeuModal shell must render a dialog wrapper');
  const shells = [
    ['AiLaunchModal', read('src/lib/components/AiLaunchModal.svelte'), 'ai-launch-backdrop'],
    ['AuditDiffModal', auditModalSrc, 'modal-backdrop'],
    ['GlobalSearchModal', searchModalSrc, 'modal-backdrop'],
    ['QuickOpenModal', read('src/lib/components/QuickOpenModal.svelte'), 'modal-backdrop'],
    ['TemplateModal', read('src/lib/components/TemplateModal.svelte'), 'modal-backdrop']
  ];
  for (const [name, src, backdrop] of shells) {
    assert.ok(src.includes('<VeuModal'), `${name} must reuse VeuModal`);
    assert.ok(src.includes('mode="shell"'), `${name} must use shell mode`);
    assert.ok(!src.includes(backdrop), `${name} must not keep its own backdrop`);
  }
  for (const [name, src] of [['AiLaunchModal', shells[0][1]], ['AuditDiffModal', shells[1][1]], ['GlobalSearchModal', shells[2][1]], ['TemplateModal', shells[4][1]]]) {
    assert.ok(!src.includes("'Escape'"), `${name} must reuse VeuModal Escape`);
  }
  assert.ok(veuModalSrc.includes("type === 'prompt'"), 'VeuModal dialog mode must stay intact');
  console.log('✓ CLN-31: modal shells unified');

  // CLN-32: converters share one table cell renderer, one reverse-apply and one regex each
  assert.ok(pmSetupSrc.includes('table_cell: renderTableCellContent,'), 'table_cell must use the shared renderer');
  assert.ok(pmSetupSrc.includes('table_header: renderTableCellContent,'), 'table_header must use the shared renderer');
  assert.strictEqual((pmSetupSrc.match(/renderTableCellContent/g) || []).length, 3, 'cell renderer defined once, used twice');
  assert.ok(pmSetupSrc.includes('function applyReplacementsInReverse('), 'reverse-apply must live in one helper');
  assert.strictEqual((pmSetupSrc.match(/replacements\.length - 1/g) || []).length, 1, 'reverse loop must exist exactly once');
  assert.strictEqual((pmSetupSrc.match(/applyReplacementsInReverse\(initialDoc, replacements\)/g) || []).length, 3, 'all three converters must use the helper');
  assert.strictEqual((pmSetupSrc.split('[^\\]|]+').length - 1), 1, 'wiki regex source must exist exactly once');
  assert.strictEqual((pmSetupSrc.split('[^\\n$]+?').length - 1), 1, 'math regex core must exist exactly once');
  assert.ok(pmSetupSrc.includes('WIKI_LINK_RE'), 'wiki regex must be a shared const');
  assert.ok(pmSetupSrc.includes('MATH_INLINE_CORE_RE'), 'math regex must be a shared const');
  console.log('✓ CLN-32: converters merged');

  // CLN-33: one node-view base, one edit-mode helper, one image paste scan
  assert.ok(exists('src/lib/editor/nodeViewBase.ts'), 'nodeViewBase.ts must exist');
  const nodeViewBaseSrc = read('src/lib/editor/nodeViewBase.ts');
  assert.ok(nodeViewBaseSrc.includes('export function createListenerRegistry('), 'base must own listener lifecycle');
  assert.ok(nodeViewBaseSrc.includes('export function acceptNodeViewUpdate('), 'base must own update acceptance');
  assert.ok(nodeViewBaseSrc.includes('export function commitNodeAttrEdit('), 'base must own attr commits');
  assert.strictEqual((mathSrc.match(/commitNodeAttrEdit\(/g) || []).length, 2, 'both math views must use the commit helper');
  assert.strictEqual((mathSrc.match(/createListenerRegistry\(/g) || []).length, 2, 'both math views must use the registry');
  assert.strictEqual((mathSrc.match(/acceptNodeViewUpdate\(/g) || []).length, 2, 'both math views must use update acceptance');
  const mermaidSrc = read('src/lib/editor/mermaidNodeView.ts');
  assert.ok(mermaidSrc.includes('commitNodeAttrEdit('), 'mermaid must use the commit helper');
  assert.ok(mermaidSrc.includes('createListenerRegistry('), 'mermaid must use the registry');
  assert.ok(mermaidSrc.includes('acceptNodeViewUpdate('), 'mermaid must use update acceptance');
  assert.ok(pmSetupSrc.includes('acceptNodeViewUpdate(updatedNode,'), 'image view must use update acceptance');
  assert.ok(!pmSetupSrc.includes("items[i].type.startsWith('image/')"), 'smart paste must not rescan for images');
  assert.ok(editorSrc.includes("item.type.startsWith('image/')"), 'Editor keeps the single image scan');
  console.log('✓ CLN-33: node views share one base');

  // CLN-34: notifications, focus, dirs and snapshots each use one helper
  assert.ok(appSrc.includes('function notifyUser('), 'App must define notifyUser');
  assert.strictEqual((appSrc.match(/setTimeout\(\(\) => \(statusNotification = ''\),/g) || []).length, 0, 'App must not clear notifications inline');
  assert.ok(appSrc.includes('function focusEditorSoon('), 'App must define focusEditorSoon');
  assert.strictEqual((appSrc.match(/focusEditorSoon\(\);/g) || []).length, 2, 'both create flows must use focusEditorSoon');
  assert.ok(appSrc.includes('function parentDirOf('), 'App must define parentDirOf');
  assert.strictEqual((appSrc.match(/parentDirOf\(/g) || []).length, 4, 'all three dir sites must use parentDirOf');
  assert.ok(appSrc.includes('function snapshotCurrentProject('), 'App must define snapshotCurrentProject');
  assert.strictEqual((appSrc.match(/snapshotCurrentProject\(\);/g) || []).length, 2, 'both project flows must snapshot via the helper');
  assert.ok(!appSrc.includes('currentProj.tabs = tabs'), 'App must not snapshot inline');
  console.log('✓ CLN-34: App helpers unified');

  // CLN-35: paths, modifiers, nearby text and prompt-modal use canonical helpers
  assert.ok(exists('src/lib/utils/keyboard.ts'), 'keyboard.ts must exist');
  assert.ok(read('src/lib/utils/keyboard.ts').includes('export function hasMod('), 'keyboard must export hasMod');
  const templateModalSrc = read('src/lib/components/TemplateModal.svelte');
  const xtermSetupSrc = read('src/lib/terminal/xtermSetup.ts');
  const sevenFiles = appSrc + termSrc + editorSrc + templateModalSrc + mathSrc + mermaidSrc + xtermSetupSrc;
  assert.strictEqual((sevenFiles.match(/hasMod\(/g) || []).length, 21, 'all modifier combos must use hasMod');
  assert.ok(!sevenFiles.includes('ctrlKey'), 'no raw ctrlKey checks must remain');
  assert.ok(exists('src/lib/utils/paths.ts'), 'paths.ts must exist');
  const pathsSrc = read('src/lib/utils/paths.ts');
  assert.ok(pathsSrc.includes('export function normalizeSlashes('), 'paths must export normalizeSlashes');
  assert.ok(pathsSrc.includes('export function toRelativeGitPath('), 'paths must export toRelativeGitPath');
  const aiContextSrc = read('src/lib/utils/aiContext.ts');
  const slashConsumers = fileTreeNodeSrc + sidebarSrc + aiContextSrc + backlinkSrc;
  assert.ok(!slashConsumers.includes("replace(/\\\\/g, '/')"), 'no raw backslash replaces must remain');
  assert.ok(!aiContextSrc.includes('normalizeContextPath'), 'aiContext alias must be gone');
  assert.ok(!fileTreeNodeSrc.includes('function toRelativeGitPath'), 'tree must import the shared helper');
  assert.ok(sidebarSrc.includes('toRelativeGitPath('), 'sidebar must use the shared helper');
  assert.strictEqual((pmSetupSrc.match(/textBetween\(/g) || []).length, 2, 'nearby-text reads stay in one helper');
  assert.ok(!appSrc.includes('function openPromptModal('), 'App prompt alias must be gone');
  assert.ok(!appSrc.includes('function openConfirmModal('), 'App confirm alias must be gone');
  assert.ok(!appSrc.includes('function openAlertModal('), 'App alert alias must be gone');
  assert.strictEqual((appSrc.match(/openPromptModalStore\(/g) || []).length, 4, 'prompt sites must use the store');
  assert.strictEqual((appSrc.match(/openConfirmModalStore\(/g) || []).length, 3, 'confirm sites must use the store');
  assert.strictEqual((appSrc.match(/openAlertModalStore\(/g) || []).length, 9, 'alert sites must use the store');
  console.log('✓ CLN-35: canonical helpers only');

  // CLN-36: App and TerminalPanel split into focused modules with identical behavior
  const welcomeDocSrc = read('src/lib/app/welcomeDoc.ts');
  assert.ok(welcomeDocSrc.includes('export const defaultWelcomeDoc = '), 'welcomeDoc must export defaultWelcomeDoc');
  assert.ok(welcomeDocSrc.includes('export function createWelcomeTab('), 'welcomeDoc must export createWelcomeTab');
  assert.ok(appSrc.includes("from './lib/app/welcomeDoc'"), 'App must import the welcome module');
  assert.ok(!appSrc.includes('const defaultWelcomeDoc = '), 'App must not define the welcome doc inline');
  const windowTitleSrc = read('src/lib/app/windowTitle.ts');
  assert.ok(windowTitleSrc.includes('export async function updateWindowTitle('), 'windowTitle must export updateWindowTitle');
  assert.ok(appSrc.includes("from './lib/app/windowTitle'"), 'App must import the title module');
  assert.ok(!appSrc.includes('async function updateWindowTitle('), 'App must not define the title setter inline');
  assert.ok(appSrc.includes('updateWindowTitle(docTitle, isDirty, projName);'), 'App keeps the sentinel title call');
  const projectTabsSrc = read('src/lib/app/projectTabs.ts');
  assert.ok(projectTabsSrc.includes('export async function restoreProjectTabs('), 'projectTabs must export restoreProjectTabs');
  assert.ok(appSrc.includes('restoreProjectTabs('), 'switchToProject must restore tabs via the module');
  assert.ok(xtermSetupSrc.includes('export function createVeuTerminal('), 'xtermSetup must export createVeuTerminal');
  assert.ok(xtermSetupSrc.includes('export function attachTerminalAddons('), 'xtermSetup must export attachTerminalAddons');
  assert.ok(xtermSetupSrc.includes('export function attachVeuKeyHandler('), 'xtermSetup must export attachVeuKeyHandler');
  assert.ok(xtermSetupSrc.includes('export function attachVeuContextMenu('), 'xtermSetup must export attachVeuContextMenu');
  assert.ok(xtermSetupSrc.includes('export async function waitForTerminalContainer('), 'xtermSetup must export waitForTerminalContainer');
  assert.ok(xtermSetupSrc.includes('export function attachRenderAcceleration('), 'xtermSetup must export attachRenderAcceleration');
  assert.ok(termSrc.includes("from '../terminal/xtermSetup'"), 'TerminalPanel must import the xterm module');
  assert.ok(!termSrc.includes('new Terminal('), 'TerminalPanel must not construct xterm inline');
  assert.ok(!termSrc.includes('attachCustomKeyEventHandler('), 'TerminalPanel must not bind keys inline');
  console.log('✓ CLN-36: monoliths split into focused modules');

  // CLN-37: docs carry no placeholders, scratch or removed-architecture references
  const readmeSrc = read('README.md');
  assert.ok(!readmeSrc.includes('seu-usuario'), 'README must not contain the clone placeholder');
  assert.ok(readmeSrc.includes('https://github.com/Thander21/Veu-MD.git'), 'README must point at the real repo');
  assert.ok(!readmeSrc.includes('src/prosemirror/') && !readmeSrc.includes('src/stores/'), 'README tree must match the src layout');
  assert.ok(!readmeSrc.includes('arquivo de licença'), 'README must not point at a missing license file');
  assert.ok(readmeSrc.includes('Docs/archived/PLANO_E_STACK_VEU_MD.md'), 'README must reference the archived plan path');
  assert.strictEqual((readmeSrc.match(/^```/gm) || []).length % 2, 0, 'README fences must all close');
  assert.ok(/```\n\s*\$env:Path[^\n]*\n\s*rustup target add/m.test(readmeSrc), 'README rustup block must sit inside one fence');
  const cMdSrc = read('Docs/c.md');
  assert.ok(!cMdSrc.includes('Start-Process powershell'), 'c.md must not contain pasted scratch');
  assert.ok(!cMdSrc.includes('VeuLab') && !cMdSrc.includes('AiAssistantPanel'), 'c.md must not reference removed AI panels');
  const notebookSrc = read('.notebook/INDEX.md') + read('.notebook/flows/architecture-flow.md') + read('.notebook/patterns/anti-loop-and-theming.md') + read('.notebook/gotchas/windows-conpty-and-build.md');
  assert.ok(!notebookSrc.includes('TerminalVeuPanel') && !notebookSrc.includes('AiAssistantPanel') && !notebookSrc.includes('ai_cmd') && !notebookSrc.includes('appendBlockWithRingBuffer') && !notebookSrc.includes('Ring-Buffer'), 'notebook must not reference removed architecture');
  assert.ok(notebookSrc.includes('xterm'), 'notebook must describe the xterm terminal');
  console.log('✓ CLN-37: docs free of placeholders and removed architecture');

  // CLN-38: tracked runs and playbook gone, runs gitignored, scratch follows Q3
  assert.ok(!exists('.harness-eval/runs/2026-11-09-full/claims.md'), 'tracked harness run must be gone');
  assert.ok(!exists('.veu/veu-orchestrator.md'), 'veu playbook must be gone');
  assert.ok(!exists('image.png'), 'root image.png scratch must be gone');
  assert.ok(read('.gitignore').includes('.harness-eval/runs/'), 'runs must be gitignored');
  console.log('✓ CLN-38: scratch deleted and runs gitignored');

  // CLN-39: check gate typechecks scripts and e2e with zero errors
  /** @type {{ include: string[] }} */
  const tsconfig = JSON.parse(read('tsconfig.json'));
  assert.ok(tsconfig.include.some((g) => g.startsWith('scripts/')), 'tsconfig must include scripts');
  assert.ok(tsconfig.include.some((g) => g.startsWith('tests/')), 'tsconfig must include tests');
  console.log('✓ CLN-39: check gate covers scripts and e2e');

  // CLN-14: standing gate green (reached only when every assert above passed)
  console.log('✓ CLN-14: cleanup slice gates green');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
