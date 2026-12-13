import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

/**
 * @param {string} relPath
 * @param {Record<string, any>} deps
 * @returns {typeof import('../src/lib/utils/terminalContext')}
 */
function loadTsModule(relPath, deps = {}) {
  const fullPath = path.join(rootDir, relPath);
  const rawTs = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(rawTs, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;

  const moduleObj = { exports: {} };
  const customRequire = (/** @type {string} */ id) => {
    if (deps[id]) return deps[id];
    return {};
  };
  const fn = new Function('require', 'module', 'exports', transpiled);
  fn(customRequire, moduleObj, moduleObj.exports);
  return /** @type {any} */ (moduleObj.exports);
}

export async function run() {
  const termCtx = loadTsModule('src/lib/utils/terminalContext.ts');

  // C1: Contextual footer rules
  const idleState = termCtx.resolveFooterActionsState({
    hasPendingDecision: false,
    stdoutTail: 'PS W:\\_Projetos\\V.E.U. MD> ',
    isCommandRunning: false,
  });
  assert.equal(idleState.showApprove, false, 'Aprovar deve ficar oculto quando ocioso');
  assert.equal(idleState.showAbort, false, 'Abortar deve ficar oculto quando ocioso');
  assert.equal(idleState.showClear, true, 'Limpar deve permanecer visível no rodapé');

  const runningState = termCtx.resolveFooterActionsState({
    hasPendingDecision: false,
    stdoutTail: 'Compiling crate v1.0.0...',
    isCommandRunning: true,
  });
  assert.equal(runningState.showApprove, false, 'Aprovar oculto sem prompt de confirmação');
  assert.equal(runningState.showAbort, true, 'Abortar visível enquanto comando roda');

  const confirmState = termCtx.resolveFooterActionsState({
    hasPendingDecision: false,
    stdoutTail: '\x1b[33mDeseja continuar? [y/N]\x1b[0m',
    isCommandRunning: true,
  });
  assert.equal(confirmState.showApprove, true, 'Aprovar visível quando há [y/N]');
  assert.equal(confirmState.showAbort, true, 'Abortar visível durante execução');

  const pendingDecState = termCtx.resolveFooterActionsState({
    hasPendingDecision: true,
    stdoutTail: '',
    isCommandRunning: false,
  });
  assert.equal(pendingDecState.showApprove, true, 'Aprovar visível com decisão pendente');

  assert.equal(termCtx.detectPromptIdle('PS W:\\Projetos\\Veu> '), true);
  assert.equal(termCtx.detectPromptIdle('user@host:~/repo$ '), true);
  assert.equal(termCtx.detectPromptIdle('Running build step 2/5...'), false);
  console.log('✓ resolveFooterActionsState hides Aprovar/Abortar when idle and shows each only in context');

  // C4: 4 AI CLIs launch configs
  const modes = termCtx.AI_CLI_LAUNCH_MODES;
  assert.deepEqual(Object.keys(modes).sort(), ['agy', 'claude', 'codex', 'muse']);
  assert.equal(modes.claude.normalCmd, 'claude');
  assert.equal(modes.claude.fullPermissionCmd, 'claude --dangerously-skip-permissions');
  assert.equal(modes.agy.normalCmd, 'agy');
  assert.equal(modes.agy.fullPermissionCmd, 'agy --dangerously-skip-permissions');
  assert.equal(modes.muse.normalCmd, 'muse');
  assert.equal(modes.muse.fullPermissionCmd, 'muse --yolo');
  assert.equal(modes.codex.normalCmd, 'codex');
  assert.equal(modes.codex.fullPermissionCmd, 'codex --dangerously-bypass-approvals-and-sandbox');
  for (const key of /** @type {Array<import('../src/lib/utils/terminalContext').AiCliId>} */ (['claude', 'agy', 'muse', 'codex'])) {
    assert.ok(modes[key].warningNote.toLowerCase().includes('cuidado'), `${key} deve ter aviso de cuidado`);
  }
  console.log('✓ AI_CLI_LAUNCH_MODES defines exact Normal and Full Permission commands with caution note for all 4 CLIs');

  // C5: AiLaunchModal structure & Escape handling (shell unificado no VeuModal)
  const modalSrc = fs.readFileSync(path.join(rootDir, 'src/lib/components/AiLaunchModal.svelte'), 'utf8');
  const veuModalSrc = fs.readFileSync(path.join(rootDir, 'src/lib/components/VeuModal.svelte'), 'utf8');
  assert.ok(modalSrc.includes('<VeuModal') && modalSrc.includes('mode="shell"'), 'Modal deve reusar o shell do VeuModal');
  assert.ok(veuModalSrc.includes('role="dialog"'), 'Modal deve ter role=dialog');
  assert.ok(veuModalSrc.includes('tabindex="-1"'), 'Modal deve ter tabindex=-1');
  assert.ok(modalSrc.includes('Modo Normal'), 'Modal deve exibir Modo Normal');
  assert.ok(modalSrc.includes('Modo Full Permission'), 'Modal deve exibir Modo Full Permission');
  assert.ok(veuModalSrc.includes("e.key === 'Escape'"), 'Modal deve fechar com Escape');
  console.log('✓ AiLaunchModal renders both modes, caution warning, and Escape handler');

  // TERM-03: Command Deck cleanup & footer cleanup (no Aprovar, no Injetar Regras/Spec/Executar, no Orquestrador Veu)
  const termSrcForCleanup = fs.readFileSync(path.join(rootDir, 'src/lib/components/TerminalPanel.svelte'), 'utf8');
  assert.ok(!termSrcForCleanup.includes('Orquestrador Veu'), 'Command Deck não deve ter Orquestrador Veu');
  assert.ok(!termSrcForCleanup.includes('Injetar Regras'), 'Command Deck não deve ter Injetar Regras');
  assert.ok(!termSrcForCleanup.includes('Injetar Spec'), 'Command Deck não deve ter Injetar Spec');
  assert.ok(!termSrcForCleanup.includes('Executar ['), 'Command Deck não deve ter Executar [task]');
  assert.ok(termSrcForCleanup.includes('footerState.showApprove') && termSrcForCleanup.includes('Aprovar (y)'), 'Rodapé deve exibir Aprovar (y) apenas quando footerState.showApprove estiver ativo');
  assert.ok(termSrcForCleanup.includes('Abortar') && termSrcForCleanup.includes('Limpar'), 'Rodapé deve manter Abortar e Limpar');
  console.log('✓ TerminalPanel Command Deck and footer cleaned up (Abortar, Limpar)');

  // C3: First-open terminal syncs theme, WebGL atlas, refresh, and blinking cursor focus
  const termPanelSrc = fs.readFileSync(path.join(rootDir, 'src/lib/components/TerminalPanel.svelte'), 'utf8');
  assert.ok(termPanelSrc.includes('syncTerminalVisuals'), 'TerminalPanel deve ter syncTerminalVisuals');
  assert.ok(termPanelSrc.includes('clearTextureAtlas()'), 'TerminalPanel deve limpar texture atlas WebGL');
  assert.ok(termPanelSrc.includes('cursorBlink = true'), 'TerminalPanel deve reforçar cursorBlink');
  assert.ok(termPanelSrc.includes('document.fonts?.ready'), 'TerminalPanel deve re-sincronizar após fontes carregarem');
  console.log('✓ TerminalPanel syncs theme, WebGL atlas, refresh, and focus on first open');

  // C2: Bottom footer bar, no duplicate top Clear button or VeuLab switcher
  assert.ok(termPanelSrc.includes('terminal-footer-bar'), 'TerminalPanel deve ter terminal-footer-bar');
  const clearClickMatches = termPanelSrc.match(/on:click=\{handleClearTerminal\}/g) || [];
  assert.equal(clearClickMatches.length, 1, 'handleClearTerminal deve aparecer apenas uma vez (no rodapé, sem duplicata no topo)');
  assert.ok(termPanelSrc.includes('ensureSessionForActiveProject()') && termPanelSrc.includes('if (!getActiveTab())'), 'handleConfirmAiLaunch deve garantir sessão ativa antes de injetar comando');
  assert.ok(!termPanelSrc.includes('TerminalVeuPanel'), 'TerminalPanel não deve importar TerminalVeuPanel');
  assert.ok(!termPanelSrc.includes('engine-switch'), 'TerminalPanel não deve ter switcher VeuLab');
  assert.ok(!termPanelSrc.includes('AiAssistantPanel'), 'TerminalPanel não deve referenciar AiAssistantPanel');
  console.log('✓ TerminalPanel uses bottom footer bar without VeuLab or Chat IA references');

  // C6: VeuLab and Chat IA files and triggers absent
  const removedFiles = [
    'src/lib/components/TerminalVeuPanel.svelte',
    'src/lib/components/AiAssistantPanel.svelte',
    'src/lib/components/AiMessageRenderer.svelte',
    'src/lib/components/AiWizardView.svelte',
    'src/lib/components/AiSettingsView.svelte',
    'src/lib/stores/aiChatStore.ts',
    'src/lib/ai/aiProviders.ts',
  ];
  for (const rel of removedFiles) {
    assert.equal(fs.existsSync(path.join(rootDir, rel)), false, `${rel} deve estar removido`);
  }
  const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.svelte'), 'utf8');
  assert.ok(!appSrc.includes('AiAssistantPanel'), 'App.svelte não deve referenciar AiAssistantPanel');
  assert.ok(!appSrc.includes('aiAssistantOpen'), 'App.svelte não deve ter aiAssistantOpen');
  console.log('✓ Obsolete VeuLab and Chat IA files and triggers are absent');

  // C7: AGENTS.md updated
  const agentsMd = fs.readFileSync(path.join(rootDir, 'AGENTS.md'), 'utf8');
  assert.ok(!agentsMd.includes('VeuLab'), 'AGENTS.md não deve mais documentar VeuLab');
  assert.ok(!agentsMd.includes('AiAssistantPanel'), 'AGENTS.md não deve mais documentar AiAssistantPanel');
  assert.ok(agentsMd.includes('Terminal xterm.js Único'), 'AGENTS.md deve documentar terminal xterm.js único');
  console.log('✓ AGENTS.md reflects xterm-only terminal without VeuLab or Chat IA');

  // TERM-01 / TERM-02: Unicode fonts, WebGL fallback, stable auto-scroll & no sticky decision card
  const xtermSetupSrc = fs.readFileSync(path.join(rootDir, 'src/lib/terminal/xtermSetup.ts'), 'utf8');
  assert.ok(xtermSetupSrc.includes('Cascadia Mono'), 'TerminalPanel deve priorizar Cascadia Mono para blocos Unicode');
  assert.ok(xtermSetupSrc.includes('Unicode11Addon') && xtermSetupSrc.includes('term.unicode.activeVersion = "11"'), 'TerminalPanel deve ativar Unicode11Addon v11');
  assert.ok(xtermSetupSrc.includes('onContextLoss') && xtermSetupSrc.includes('webgl?.dispose()'), 'TerminalPanel deve descartar WebGL no onContextLoss para fallback Canvas/DOM');
  assert.ok(termPanelSrc.includes('shouldKeepScrollAtBottom') && !termPanelSrc.includes('createTerminalSession(\n        "powershell.exe"'), 'TerminalPanel deve delegar shell padrão ao backend e usar shouldKeepScrollAtBottom');
  assert.ok(!termPanelSrc.includes('<TerminalDecisionCard'), 'TerminalPanel não deve renderizar TerminalDecisionCard preso no topo');
  assert.equal(termCtx.shouldKeepScrollAtBottom('normal', 99, 100), true, 'Deve manter scroll no rodapé quando próximo ao fim');
  assert.equal(termCtx.shouldKeepScrollAtBottom('normal', 40, 100), false, 'Não deve puxar scroll quando usuário rolou para cima');
  assert.equal(termCtx.shouldKeepScrollAtBottom('alternate', 100, 100), false, 'Não deve forçar scrollToBottom em TUI alternate buffer');
  console.log('✓ TerminalPanel enforces Unicode fonts, stable auto-scroll, and native CLI prompts');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
