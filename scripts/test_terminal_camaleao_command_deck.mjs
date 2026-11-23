import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

export async function run() {
  console.log('--- Testando: Terminal Camaleão, Command Deck e Idle Hook (BL-001) ---');

  // 1. Validar existência do módulo de tema camaleão do terminal
  const terminalThemePath = path.join(rootDir, 'src', 'lib', 'theme', 'terminalTheme.ts');
  assert.ok(fs.existsSync(terminalThemePath), 'terminalTheme.ts deve existir');
  const terminalThemeSource = fs.readFileSync(terminalThemePath, 'utf8');

  // Checar presença da função getCamaleaoXtermTheme e paletas Catppuccin, Crepúsculo e Clara
  assert.ok(terminalThemeSource.includes('export function getCamaleaoXtermTheme'), 'Deve exportar getCamaleaoXtermTheme');
  assert.ok(terminalThemeSource.includes('VEUMD_PALETTE'), 'Deve conter paleta oficial Catppuccin Mocha (veumd)');
  assert.ok(terminalThemeSource.includes('VEU_CREPUSCULO_PALETTE'), 'Deve conter paleta Crepúsculo (veu)');
  assert.ok(terminalThemeSource.includes('LIGHT_PALETTE'), 'Deve conter paleta clara de alto contraste');

  // Validar que 16 cores ANSI estão mapeadas
  const ansiColors = [
    'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
    'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite'
  ];
  for (const color of ansiColors) {
    assert.ok(terminalThemeSource.includes(`${color}:`), `terminalTheme.ts deve mapear ${color}`);
  }

  // 2. Validar integração no TerminalPanel.svelte
  const terminalPanelPath = path.join(rootDir, 'src', 'lib', 'components', 'TerminalPanel.svelte');
  assert.ok(fs.existsSync(terminalPanelPath), 'TerminalPanel.svelte deve existir');
  const terminalPanelSource = fs.readFileSync(terminalPanelPath, 'utf8');

  assert.ok(terminalPanelSource.includes('getCamaleaoXtermTheme'), 'TerminalPanel deve importar e utilizar getCamaleaoXtermTheme');
  assert.ok(terminalPanelSource.includes('command-deck-bar'), 'TerminalPanel deve renderizar o Command Deck');

  // Validar botões de CLIs: Claude, Antigravity, Muse e Codex
  assert.ok(terminalPanelSource.includes("injectToActiveTerminal('claude\\r')"), 'Command Deck deve suportar iniciar Claude Code');
  assert.ok(terminalPanelSource.includes("injectToActiveTerminal('agy\\r')"), 'Command Deck deve suportar iniciar Antigravity CLI');
  assert.ok(terminalPanelSource.includes("injectToActiveTerminal('muse\\r')"), 'Command Deck deve suportar iniciar Muse Code');
  assert.ok(terminalPanelSource.includes("injectToActiveTerminal('codex\\r')"), 'Command Deck deve suportar iniciar OpenAI/ChatGPT Codex');

  // Validar ações de SDD, aprovação e controle
  assert.ok(terminalPanelSource.includes('handleInjectActiveSpec'), 'Command Deck deve suportar injeção de spec ativa');
  assert.ok(terminalPanelSource.includes("injectToActiveTerminal('y\\r')"), 'Command Deck deve conter botão Aprovar (y)');
  assert.ok(terminalPanelSource.includes("injectToActiveTerminal('\\x03')"), 'Command Deck deve conter botão Abortar (Ctrl+C)');
  assert.ok(terminalPanelSource.includes("injectToActiveTerminal('clear\\r')"), 'Command Deck deve conter botão Limpar (clear)');

  // Validar Idle Hook & Bell listener
  assert.ok(terminalPanelSource.includes('term.onBell'), 'TerminalPanel deve escutar term.onBell');
  assert.ok(terminalPanelSource.includes('attentionSessionIds'), 'TerminalPanel deve gerenciar attentionSessionIds');

  // 3. Validar Live Peek na StatusBar.svelte
  const statusBarPath = path.join(rootDir, 'src', 'lib', 'components', 'StatusBar.svelte');
  assert.ok(fs.existsSync(statusBarPath), 'StatusBar.svelte deve existir');
  const statusBarSource = fs.readFileSync(statusBarPath, 'utf8');

  assert.ok(statusBarSource.includes('terminalSessionStatus'), 'StatusBar deve aceitar prop terminalSessionStatus');
  assert.ok(statusBarSource.includes('terminal-peek-chip'), 'StatusBar deve renderizar chip terminal-peek-chip quando terminal estiver oculto');
  assert.ok(statusBarSource.includes('peek-dot'), 'StatusBar deve renderizar indicador peek-dot');
  assert.ok(statusBarSource.includes('pulsing'), 'StatusBar deve suportar animação pulsante para atenção');

  // 4. Validar conexão no App.svelte
  const appPath = path.join(rootDir, 'src', 'App.svelte');
  const appSource = fs.readFileSync(appPath, 'utf8');

  assert.ok(appSource.includes('terminalSessionStatus'), 'App.svelte deve manter estado terminalSessionStatus');
  assert.ok(appSource.includes('onTerminalStatusChange'), 'App.svelte deve repassar callback onTerminalStatusChange para TerminalPanel');
  assert.ok(appSource.includes('{terminalSessionStatus}'), 'App.svelte deve passar terminalSessionStatus para StatusBar');

  console.log('✓ Todas as verificações do Terminal Camaleão, Command Deck e Idle Hook passaram com sucesso!');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch((err) => {
    console.error('Falha no teste:', err);
    process.exit(1);
  });
}
