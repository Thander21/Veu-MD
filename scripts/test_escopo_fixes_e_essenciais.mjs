import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

/** @param {string} relPath */
function readRepoFile(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

/** @param {string} relPath */
function existsRepoFile(relPath) {
  return fs.existsSync(path.join(rootDir, relPath));
}

console.log('🧪 Iniciando Testes do Escopo Fixes, Limpeza e Essenciais Core...');

// C1: CLN-01, CLN-02, CLN-04, CLN-05 - arquivos órfãos removidos
const orphanFiles = [
  'src/lib/components/TerminalDecisionCard.svelte',
  'src/lib/utils/ansiParser.ts',
  'src/stores/terminalStore.ts',
  'src-tauri/src/commands/ai_cmd.rs',
  'src-tauri/src/commands/theme_cmd.rs'
];
for (const file of orphanFiles) {
  assert.equal(existsRepoFile(file), false, `Arquivo órfão não deveria existir: ${file}`);
}
console.log('✓ PASSOU: CLN-01/02/04/05 arquivos órfãos removidos');

// C2: CLN-03 - modelo legado CommandBlock e appendBlockWithRingBuffer ausentes
const terminalStoreSrc = readRepoFile('src/lib/stores/terminalStore.ts');
assert.equal(/CommandBlock|appendBlockWithRingBuffer/.test(terminalStoreSrc), false, 'terminalStore.ts não deve conter CommandBlock ou appendBlockWithRingBuffer');
for (const entry of fs.readdirSync(path.join(rootDir, 'scripts'))) {
  if (entry === 'test_escopo_fixes_e_essenciais.mjs') continue;
  if (entry === 'test_cleanup_101.mjs') continue;
  const full = path.join(rootDir, 'scripts', entry);
  if (fs.statSync(full).isFile()) {
    const content = fs.readFileSync(full, 'utf8');
    assert.equal(content.includes('appendBlockWithRingBuffer'), false, `Script ${entry} não deve conter appendBlockWithRingBuffer`);
  }
}
console.log('✓ PASSOU: CLN-03 modelo legado CommandBlock e appendBlockWithRingBuffer ausentes');

// C3: CLN-03 - test_ipc_and_ringbuffer.mjs removido do disco e do runner
assert.equal(existsRepoFile('scripts/test_ipc_and_ringbuffer.mjs'), false, 'scripts/test_ipc_and_ringbuffer.mjs deve estar removido');
const runnerSrc = readRepoFile('scripts/run_all_tests.mjs');
assert.equal(runnerSrc.includes('test_ipc_and_ringbuffer.mjs'), false, 'run_all_tests.mjs não deve referenciar test_ipc_and_ringbuffer.mjs');
console.log('✓ PASSOU: CLN-03 test_ipc_and_ringbuffer.mjs removido do disco e do runner');

// C4: CLN-04, CLN-05 - comandos IPC mortos ausentes
const libRs = readRepoFile('src-tauri/src/lib.rs');
const modRs = readRepoFile('src-tauri/src/commands/mod.rs');
const ipcTs = readRepoFile('src/types/ipc.ts');
for (const deadCmd of ['open_external_terminal', 'save_custom_theme', 'load_custom_themes', 'ai_cmd']) {
  assert.equal(libRs.includes(deadCmd), false, `lib.rs não deve conter ${deadCmd}`);
  assert.equal(modRs.includes(deadCmd), false, `commands/mod.rs não deve conter ${deadCmd}`);
  assert.equal(ipcTs.includes(deadCmd), false, `src/types/ipc.ts não deve conter ${deadCmd}`);
}
console.log('✓ PASSOU: CLN-04/05 comandos IPC mortos ausentes');

// C5: CLN-06 - scripts de teste órfãos removidos
const orphanTests = [
  'scripts/test_ai_chat_ux_and_robustness.mjs',
  'scripts/test_ai_native_chat.mjs',
  'scripts/test_ai_wizard_and_providers.mjs',
  'scripts/test_chat_drawer.mjs',
  'scripts/test_terminal_veu_lab.mjs'
];
for (const script of orphanTests) {
  assert.equal(existsRepoFile(script), false, `Script órfão não deveria existir: ${script}`);
}
console.log('✓ PASSOU: CLN-06 scripts de teste órfãos removidos');

// C6 & C7: FIX-01 - botão Aprovar (y) no rodapé contextual do terminal
const terminalPanelSrc = readRepoFile('src/lib/components/TerminalPanel.svelte');
assert.match(terminalPanelSrc, /\{#if\s+footerState\.showApprove\}[\s\S]*?Aprovar\s*\(y\)/, 'TerminalPanel deve renderizar Aprovar (y) quando footerState.showApprove for true');
console.log('✓ PASSOU: FIX-01 botão Aprovar (y) condicionado a footerState.showApprove');

assert.match(terminalPanelSrc, /function\s+handleApproveCommand\s*\(\)\s*\{[\s\S]*?writeTerminalIpc\([^,]+,\s*["']y\\r["']\)/, 'handleApproveCommand deve enviar y\\r ao PTY ativo');
console.log('✓ PASSOU: FIX-01 handleApproveCommand envia y\\r ao PTY ativo');

// C8 & C9: FIX-02 - ciclo de vida term-exit-{termId}
const ptyCmdSrc = readRepoFile('src-tauri/src/commands/pty_cmd.rs');
assert.match(ptyCmdSrc, /let\s+exit_event_id\s*=\s*format!\("term-exit-\{\}"/, 'pty_cmd.rs deve formatar evento term-exit-{termId}');
assert.match(ptyCmdSrc, /map\.remove\(&term_id_clone\)[\s\S]*?app_handle\.emit\(&exit_event_id/, 'pty_cmd.rs deve remover sessão no EOF e emitir term-exit');
console.log('✓ PASSOU: FIX-02 pty_cmd.rs emite term-exit e remove sessão no EOF');

assert.match(terminalPanelSrc, /listen\(`term-exit-\$\{id\}`[\s\S]*?runningBySession\s*=\s*\{\s*\.\.\.runningBySession,\s*\[id\]:\s*false\s*\}/, 'TerminalPanel deve assinar term-exit-{id} e limpar runningBySession');
console.log('✓ PASSOU: FIX-02 TerminalPanel assina term-exit e limpa runningBySession');

// C10: FIX-03 - handleSmartPaste reconhece *italic*, _italic_ e [[wiki-links]]
const pmSetupSrc = readRepoFile('src/lib/editor/proseMirrorSetup.ts');
assert.match(pmSetupSrc, /function\s+handleSmartPaste[\s\S]*?\*\[\^\*\\s\]\[\^\*\\n\]\*\?\\\*[\s\S]*?_\[_\^\\s\]|_\[\^_\\s\]/, 'handleSmartPaste deve detectar itálico com * ou _');
assert.match(pmSetupSrc, /function\s+handleSmartPaste[\s\S]*?convertWikiLinksInDoc\(parsedDoc,\s*veuSchema\)/, 'handleSmartPaste deve converter wiki-links via convertWikiLinksInDoc');
console.log('✓ PASSOU: FIX-03 handleSmartPaste converte itálico e wiki-links');

// C11: FIX-04 - envio de prompt inicial no primeiro output com fallback de 3500ms
assert.match(terminalPanelSrc, /pendingInitialPromptBySession\[targetTabId\]\s*=\s*initialPrompt/, 'handleConfirmAiLaunch deve enfileirar prompt em pendingInitialPromptBySession');
assert.match(terminalPanelSrc, /setTimeout\([\s\S]*?pendingInitialPromptBySession\[targetTabId\]\s*===\s*initialPrompt[\s\S]*?3500\)/, 'Fallback de timeout máximo de 3500ms deve existir sem delay cego de 2800ms');
assert.equal(terminalPanelSrc.includes('2800'), false, 'Delay cego de 2800ms não deve existir em TerminalPanel.svelte');
console.log('✓ PASSOU: FIX-04 envio de prompt inicial no primeiro output com fallback 3500ms');

// C12: FIX-05 - ImageViewer carrega XML SVG via fsService.readTextFile
const imageViewerSrc = readRepoFile('src/lib/components/ImageViewer.svelte');
assert.match(imageViewerSrc, /else\s+if\s*\(isSvg\s*&&\s*path\s*&&\s*path\s*!==\s*lastSvgPathLoaded\)[\s\S]*?fsService[\s\S]*?\.readTextFile\(path\)/, 'ImageViewer deve carregar XML de SVG local via fsService.readTextFile(path)');
console.log('✓ PASSOU: FIX-05 ImageViewer carrega XML SVG via fsService.readTextFile');

// C13: FIX-06 - recent-popover possui tabindex="-1" e handler Escape
const projectSidebarSrc = readRepoFile('src/lib/components/ProjectSidebar.svelte');
assert.match(projectSidebarSrc, /class="recent-popover"[\s\S]*?role="dialog"[\s\S]*?tabindex="-1"[\s\S]*?on:keydown=\{\(e\)\s*=>\s*e\.key\s*===\s*'Escape'\s*&&\s*closeRecentMenu\(\)\}/, 'recent-popover deve declarar tabindex="-1" e handler Escape');
console.log('✓ PASSOU: FIX-06 recent-popover possui tabindex=-1 e handler Escape');

// C14: FIX-07 - onSubmitDecision e handleTerminalDecisionSubmit ausentes
const appSrc = readRepoFile('src/App.svelte');
assert.equal(appSrc.includes('onSubmitDecision'), false, 'App.svelte não deve conter onSubmitDecision');
assert.equal(appSrc.includes('handleTerminalDecisionSubmit'), false, 'App.svelte não deve conter handleTerminalDecisionSubmit');
assert.equal(terminalPanelSrc.includes('onSubmitDecision'), false, 'TerminalPanel.svelte não deve conter onSubmitDecision');
console.log('✓ PASSOU: FIX-07 onSubmitDecision e handleTerminalDecisionSubmit ausentes');

// C15: FEAT-01 - popover de inserir/editar link na TopBar
const topBarSrc = readRepoFile('src/lib/components/TopBar.svelte');
assert.match(topBarSrc, /function\s+openLinkPopover\(\)[\s\S]*?existingHref[\s\S]*?function\s+applyLinkFromPopover\(\)[\s\S]*?veuSchema\.marks\.link\.create\(\{\s*href\s*\}\)/, 'TopBar deve implementar openLinkPopover (com pré-carregamento de href existente) e applyLinkFromPopover');
assert.match(topBarSrc, /title="Inserir Link \(URL\)"/, 'TopBar deve renderizar botão Inserir Link (URL)');
console.log('✓ PASSOU: FEAT-01 popover de inserir link na TopBar');

// C16: FEAT-02 - botão Inserir Imagem Local conectado a handleInsertImageFromPicker
assert.match(topBarSrc, /title="Inserir Imagem Local"\s+on:click=\{onInsertImage\}/, 'TopBar deve renderizar botão Inserir Imagem Local');
assert.match(appSrc, /async\s+function\s+handleInsertImageFromPicker\(\)[\s\S]*?handlePasteImage\(/, 'App.svelte deve implementar handleInsertImageFromPicker');
assert.match(appSrc, /async\s+function\s+handleInsertImageFromPicker\(\)[\s\S]*?await\s+handlePasteImage\(base64Data\)/, 'Picker deve repassar o data URL do backend sem prefixo duplo');
assert.match(appSrc, /onInsertImage=\{handleInsertImageFromPicker\}/, 'App.svelte deve conectar onInsertImage na TopBar');
console.log('✓ PASSOU: FEAT-02 botão Inserir Imagem Local conectado a handleInsertImageFromPicker');

// C17 & C18: FEAT-03 - flush de autoSaveTimeouts em onCloseRequested e erro visível em saveTab
assert.match(appSrc, /onCloseRequested\(async\s*\(\w+\)\s*=>\s*\{[\s\S]*?clearAllTabAutoSaves\(\)[\s\S]*?await\s+saveTab\(dt\)/, 'App.svelte deve limpar os auto-saves via o store e salvar dirtyTabs em onCloseRequested');
console.log('✓ PASSOU: FEAT-03 flush de auto-saves via store em onCloseRequested');

assert.match(appSrc, /async\s+function\s+saveTab[\s\S]*?catch\s*\(err\)\s*\{[\s\S]*?notifyUser\(`Erro ao salvar/, 'saveTab deve exibir aviso visível em statusNotification ao falhar');
console.log('✓ PASSOU: FEAT-03 aviso visível de erro ao falhar saveTab');

// C19: FEAT-04 - QuickOpenModal inclui arquivos de código não-binários
const quickOpenSrc = readRepoFile('src/lib/components/QuickOpenModal.svelte');
assert.match(quickOpenSrc, /const\s+BINARY_SKIP_EXTENSIONS\s*=\s*new\s+Set\(/, 'QuickOpenModal deve filtrar apenas BINARY_SKIP_EXTENSIONS');
assert.match(quickOpenSrc, /if\s*\(!ext\s*\|\|\s*!BINARY_SKIP_EXTENSIONS\.has\(ext\)\)/, 'QuickOpenModal deve incluir arquivos de código não-binários');
console.log('✓ PASSOU: FEAT-04 QuickOpenModal inclui arquivos de código não-binários');

console.log('\n🎉 Todos os 19 checks de escopo-fixes-e-essenciais passaram!');
