import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';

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

// 2. ARCH-03 & ARCH-04: App.svelte conectado a projectStore, tabStore, modalStore e bind:this
const appSvelte = fs.readFileSync(path.join(root, 'src', 'App.svelte'), 'utf8');
const tabStoreTs = fs.readFileSync(path.join(root, 'src', 'lib', 'stores', 'tabStore.ts'), 'utf8');
const modalStoreTs = fs.readFileSync(path.join(root, 'src', 'lib', 'stores', 'modalStore.ts'), 'utf8');

assert.ok(tabStoreTs.includes('scheduleTabAutoSave') && tabStoreTs.includes('clearTabAutoSave'), 'tabStore.ts deve gerenciar timers de auto-save');
assert.ok(modalStoreTs.includes('openPromptModalStore') && modalStoreTs.includes('confirmActiveModal'), 'modalStore.ts deve gerenciar fila de modais');
assert.ok(!appSvelte.includes('let openProjects:'), 'App.svelte não deve manter cópia local de openProjects');
assert.ok(!appSvelte.includes('let activeProjectId:'), 'App.svelte não deve manter cópia local de activeProjectId');
assert.ok(!appSvelte.includes("document.querySelector('.editor-pane')"), 'App.svelte deve usar bind:this={editorPaneEl} em vez de querySelector');
assert.ok(appSvelte.includes('bind:this={editorPaneEl}'), 'App.svelte deve declarar bind:this={editorPaneEl}');
console.log('✓ ARCH-03 & ARCH-04: projectStore, tabStore, modalStore e bind:this integrados');

// 3. ARCH-06: Split View focusedPane routing para TopBar e FindReplaceBar
assert.ok(
  appSvelte.includes("let focusedPane: 'primary' | 'secondary' = 'primary'") &&
    appSvelte.includes('editorView={focusedEditorView}') &&
    appSvelte.includes("focusedPane = 'secondary'") &&
    appSvelte.includes("focusedPane = 'primary'"),
  'App.svelte deve rastrear focusedPane e rotear TopBar/FindReplaceBar para focusedEditorView'
);
console.log('✓ ARCH-06: Split View focusedPane routing verificado');

console.log('\n🎉 TODOS OS TESTES DE ARCHITECTURE & STRUCTURAL HARDENING PASSARAM!\n');
