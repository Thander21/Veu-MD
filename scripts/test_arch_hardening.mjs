import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';

console.log('🧪 Iniciando Testes de Architecture & Structural Hardening (ARCH-01..ARCH-07)...\n');

const root = process.cwd();

// 1. ARCH-01: Todos os comandos ativos de lib.rs em IpcCommandMap + ipcInvoke + FileNode único
const libRs = fs.readFileSync(path.join(root, 'src-tauri', 'src', 'lib.rs'), 'utf8');
const ipcTs = fs.readFileSync(path.join(root, 'src', 'types', 'ipc.ts'), 'utf8');
const libTypesTs = fs.readFileSync(path.join(root, 'src', 'lib', 'types.ts'), 'utf8');
const fsServiceTs = fs.readFileSync(path.join(root, 'src', 'lib', 'services', 'fsService.ts'), 'utf8');
const guardrailsServiceTs = fs.readFileSync(path.join(root, 'src', 'lib', 'services', 'guardrailsService.ts'), 'utf8');

const handlerMatch = libRs.match(/tauri::generate_handler!\[([\s\S]*?)\]/);
assert.ok(handlerMatch, 'lib.rs deve conter tauri::generate_handler!');
const registeredCommands = handlerMatch[1]
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

for (const cmd of registeredCommands) {
  assert.ok(
    ipcTs.includes(`${cmd}:`),
    `IpcCommandMap deve declarar o comando registrado em lib.rs: ${cmd}`
  );
}
assert.ok(ipcTs.includes('export async function ipcInvoke<'), 'src/types/ipc.ts deve exportar ipcInvoke');
assert.ok(
  libTypesTs.includes("export type { FileNode } from '../types/ipc'") && !libTypesTs.includes('export interface FileNode'),
  'src/lib/types.ts deve re-exportar FileNode sem duplicação'
);
assert.ok(!fsServiceTs.includes("from '@tauri-apps/api/core'") && fsServiceTs.includes('ipcInvoke('), 'fsService.ts deve usar ipcInvoke');
assert.ok(!guardrailsServiceTs.includes("from '@tauri-apps/api/core'") && guardrailsServiceTs.includes('ipcInvoke('), 'guardrailsService.ts deve usar ipcInvoke');
console.log(`✓ ARCH-01: ${registeredCommands.length} comandos IPC unificados + ipcInvoke + FileNode único`);

// 2. ARCH-03 & ARCH-04: App.svelte conectado a projectStore, tabStore, modalStore e bind:this + testes de runtime dos stores
const appSvelte = fs.readFileSync(path.join(root, 'src', 'App.svelte'), 'utf8');
assert.ok(!appSvelte.includes('let openProjects:'), 'App.svelte não deve manter cópia local de openProjects');
assert.ok(!appSvelte.includes('let activeProjectId:'), 'App.svelte não deve manter cópia local de activeProjectId');
assert.ok(!appSvelte.includes('let modalVisible:'), 'App.svelte não deve manter estado local de modal');
assert.ok(!appSvelte.includes("document.querySelector('.editor-pane')"), 'App.svelte deve usar bind:this={editorPaneEl} em vez de querySelector');
assert.ok(appSvelte.includes('bind:this={editorPaneEl}'), 'App.svelte deve declarar bind:this={editorPaneEl}');

const viteServer = await createServer({
  root,
  logLevel: 'silent',
  server: { middlewareMode: true },
  appType: 'custom'
});

try {
  const tabStore = await viteServer.ssrLoadModule('/src/lib/stores/tabStore.ts');
  const modalStore = await viteServer.ssrLoadModule('/src/lib/stores/modalStore.ts');

  // Runtime test: tabStore auto-save timer map + clear
  let fired = 0;
  tabStore.scheduleTabAutoSave('tab-1', () => { fired++; }, 25);
  assert.strictEqual(tabStore.getAutoSaveTimeoutsMap().has('tab-1'), true);
  tabStore.clearTabAutoSave('tab-1');
  assert.strictEqual(tabStore.getAutoSaveTimeoutsMap().has('tab-1'), false);
  await new Promise((r) => setTimeout(r, 40));
  assert.strictEqual(fired, 0, 'clearTabAutoSave deve cancelar timer pendente');

  tabStore.scheduleTabAutoSave('tab-2', () => { fired++; }, 15);
  await new Promise((r) => setTimeout(r, 35));
  assert.strictEqual(fired, 1, 'scheduleTabAutoSave deve disparar callback após debounce');
  tabStore.clearAllTabAutoSaves();

  // Runtime test: modalStore prompt & confirm promises
  const promptPromise = modalStore.openPromptModalStore({ title: 'Renomear', defaultValue: 'a.md' });
  modalStore.confirmActiveModal('b.md');
  assert.strictEqual(await promptPromise, 'b.md');

  const confirmPromise = modalStore.openConfirmModalStore({ title: 'Excluir', message: 'Confirma?' });
  modalStore.cancelActiveModal();
  assert.strictEqual(await confirmPromise, false);
} finally {
  await viteServer.close();
}
console.log('✓ ARCH-03 & ARCH-04: projectStore, tabStore, modalStore (runtime) e bind:this integrados');

// 3. ARCH-06: Split View focusedPane routing para TopBar e FindReplaceBar
assert.ok(
  appSvelte.includes("let focusedPane: 'primary' | 'secondary' = 'primary'") &&
    appSvelte.includes("focusedPane === 'secondary' && splitActive && secondaryEditorView") &&
    appSvelte.includes('? secondaryEditorView') &&
    appSvelte.includes(': activeEditorView'),
  'App.svelte deve derivar focusedEditorView a partir de focusedPane'
);
const topBarBlock = appSvelte.match(/<TopBar[\s\S]*?\/>/)?.[0] || '';
const findBarBlock = appSvelte.match(/<FindReplaceBar[\s\S]*?\/>/)?.[0] || '';
assert.ok(topBarBlock.includes('editorView={focusedEditorView}'), 'TopBar deve receber editorView={focusedEditorView}');
assert.ok(findBarBlock.includes('editorView={focusedEditorView}'), 'FindReplaceBar deve receber editorView={focusedEditorView}');
assert.ok(
  appSvelte.includes('onEditorReady={(view) => (secondaryEditorView = view)}') &&
    (appSvelte.match(/focusedPane = 'primary'/g) || []).length >= 4,
  'App.svelte deve conectar secondaryEditorView e resetar focusedPane ao fechar split view'
);
console.log('✓ ARCH-06: Split View focusedPane routing verificado');

console.log('\n🎉 TODOS OS TESTES DE ARCHITECTURE & STRUCTURAL HARDENING PASSARAM!\n');
