import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

export async function run() {
  const src = fs.readFileSync(path.join(rootDir, 'src/lib/components/TerminalPanel.svelte'), 'utf8');

  // LAZY-01: ocultar o painel suspende sessões ociosas (modo lazy)
  assert.ok(src.includes('function suspendIdleSessions('), 'TerminalPanel deve definir suspendIdleSessions');
  const hideAt = src.indexOf('} else if (!visible && prevVisible) {');
  assert.ok(hideAt !== -1, 'TerminalPanel deve manter o branch reativo de hide');
  const hideSlice = src.slice(hideAt, hideAt + 400);
  assert.ok(hideSlice.includes('suspendIdleSessions()'), 'Branch de hide deve chamar suspendIdleSessions()');
  console.log('✓ LAZY-01: hide do painel suspende sessões ociosas');

  // LAZY-02: sessões com comando em execução nunca são suspensas
  const suspendAt = src.indexOf('function suspendIdleSessions(');
  const suspendSlice = src.slice(suspendAt, suspendAt + 1800);
  assert.ok(suspendSlice.includes('!runningBySession'), 'suspendIdleSessions deve filtrar apenas abas ociosas via runningBySession');
  assert.ok(suspendSlice.includes('disposeTabResources('), 'suspendIdleSessions deve descartar via disposeTabResources');
  console.log('✓ LAZY-02: sessões em execução são preservadas');

  // LAZY-03: descarte compartilhado mata PTY e dispoe frontend (xterm + WebGL)
  assert.ok(src.includes('function disposeTabResources('), 'TerminalPanel deve definir disposeTabResources compartilhado');
  const disposeAt = src.indexOf('function disposeTabResources(');
  const disposeSlice = src.slice(disposeAt, disposeAt + 1800);
  assert.ok(disposeSlice.includes('killTerminalIpc(id)'), 'disposeTabResources deve encerrar o PTY no backend');
  assert.ok(disposeSlice.includes('tab.termInstance.dispose()'), 'disposeTabResources deve descartar a instância xterm');
  assert.ok(disposeSlice.includes('tab.webglAddon.dispose()'), 'disposeTabResources deve descartar o WebGL addon');
  assert.ok(disposeSlice.includes('tab.unlisten'), 'disposeTabResources deve remover o listener IPC');
  console.log('✓ LAZY-03: descarte mata PTY e libera frontend');

  // LAZY-04: Records por sessão não crescem sem limite (sem leak entre suspensões)
  assert.ok(disposeSlice.includes('delete outputTailBySession[id]'), 'dispose deve limpar outputTailBySession');
  assert.ok(disposeSlice.includes('delete exitedBySession[id]'), 'dispose deve limpar exitedBySession');
  assert.ok(disposeSlice.includes('delete runningBySession[id]'), 'dispose deve limpar runningBySession');
  console.log('✓ LAZY-04: estado por sessão é limpo no descarte');

  // LAZY-05: buffer de scrollback limitado (teto de memória por aba)
  const xtermSetupSrc = fs.readFileSync(path.join(rootDir, 'src/lib/terminal/xtermSetup.ts'), 'utf8');
  assert.ok(xtermSetupSrc.includes('scrollback: 500'), 'Terminal deve declarar scrollback limitado (500)');
  console.log('✓ LAZY-05: scrollback do xterm é limitado');

  // LAZY-06: reabrir o painel recria a sessão (lazy preserva UX)
  assert.ok(src.includes('ensureSessionForActiveProject'), 'TerminalPanel deve manter ensureSessionForActiveProject para recriar sessão ao reabrir');
  console.log('✓ LAZY-06: sessão é recriada ao reabrir o painel');

  // LAZY-07: suspensão alcança todos os projetos (AD-045), sem recorte pelo projeto ativo
  const suspendBody = suspendSlice.slice(0, suspendSlice.indexOf('\n  }'));
  assert.ok(suspendBody.includes('allTabs.filter(isIdle)') && !suspendBody.includes('effectiveProjectId'), 'suspendIdleSessions deve considerar as abas de todos os projetos');
  console.log('✓ LAZY-07: suspensão alcança as sessões de todos os projetos');

  // LAZY-08: opt-out persiste em localStorage e condiciona a suspensão no hide
  assert.ok(src.includes('veu_terminal_lazy_suspend'), 'TerminalPanel deve persistir o opt-out em veu_terminal_lazy_suspend');
  assert.ok(src.includes('function toggleLazySuspend('), 'TerminalPanel deve definir toggleLazySuspend');
  assert.ok(hideSlice.includes('if (lazySuspendEnabled)'), 'Branch de hide só deve suspender com lazy ligado');
  console.log('✓ LAZY-08: opt-out do lazy persiste e condiciona a suspensão');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
