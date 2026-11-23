import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

export async function run() {
  console.log('--- Testando: Injeção Automática de Contexto & Active Task Lock (BL-002) ---');

  // 1. Validar detector de constituição (constitutionService.ts)
  const constitutionPath = path.join(rootDir, 'src', 'lib', 'services', 'constitutionService.ts');
  assert.ok(fs.existsSync(constitutionPath), 'constitutionService.ts deve existir');
  const constitutionSource = fs.readFileSync(constitutionPath, 'utf8');

  assert.ok(constitutionSource.includes('findConstitutionFile'), 'Deve exportar findConstitutionFile');
  assert.ok(constitutionSource.includes('AGENTS.md'), 'Deve priorizar AGENTS.md');
  assert.ok(constitutionSource.includes('CLAUDE.md'), 'Deve suportar CLAUDE.md');
  assert.ok(constitutionSource.includes('.rules.md'), 'Deve suportar .rules.md');
  assert.ok(constitutionSource.includes('.veu/rules.md') || constitutionSource.includes('.veu'), 'Deve suportar .veu/rules.md');

  // 2. Validar store de gerenciamento de Task Lock (taskLockStore.ts)
  const taskLockStorePath = path.join(rootDir, 'src', 'lib', 'stores', 'taskLockStore.ts');
  assert.ok(fs.existsSync(taskLockStorePath), 'taskLockStore.ts deve existir');
  const taskLockSource = fs.readFileSync(taskLockStorePath, 'utf8');

  assert.ok(taskLockSource.includes('export const taskLockStore'), 'Deve exportar taskLockStore');
  assert.ok(taskLockSource.includes('export function extractTasksFromMarkdown'), 'Deve exportar extractTasksFromMarkdown');
  assert.ok(taskLockSource.includes('lockTask:'), 'Deve prover método lockTask');
  assert.ok(taskLockSource.includes('unlockTask:'), 'Deve prover método unlockTask');
  assert.ok(taskLockSource.includes('buildScopedPrompt:'), 'Deve prover método buildScopedPrompt');
  assert.ok(taskLockSource.includes('Escopo estrito de arquivos autorizados'), 'Prompt deve delimitar escopo cirúrgico');

  const sidebarPath = path.join(rootDir, 'src', 'lib', 'components', 'Sidebar.svelte');
  const sidebarSource = fs.readFileSync(sidebarPath, 'utf8');
  assert.ok(sidebarSource.includes('taskLockStore.lockTask'), 'Sidebar deve permitir travar tarefa diretamente da lista SDD');

  // 3. Validar componente ActiveTaskBanner.svelte
  const bannerPath = path.join(rootDir, 'src', 'lib', 'components', 'ActiveTaskBanner.svelte');
  assert.ok(fs.existsSync(bannerPath), 'ActiveTaskBanner.svelte deve existir');
  const bannerSource = fs.readFileSync(bannerPath, 'utf8');

  assert.ok(bannerSource.includes('active-task-banner'), 'Deve renderizar container active-task-banner');
  assert.ok(bannerSource.includes('handleSendToTerminal'), 'Deve ter ação de enviar p/ terminal');
  assert.ok(bannerSource.includes('handleComplete'), 'Deve ter ação de concluir tarefa');
  assert.ok(bannerSource.includes('handleUnlock'), 'Deve ter ação de destravar tarefa');

  // 4. Validar integração no TerminalPanel.svelte (Command Deck)
  const terminalPanelPath = path.join(rootDir, 'src', 'lib', 'components', 'TerminalPanel.svelte');
  const terminalPanelSource = fs.readFileSync(terminalPanelPath, 'utf8');

  assert.ok(terminalPanelSource.includes('constitutionFilePath'), 'TerminalPanel deve receber prop constitutionFilePath');
  assert.ok(terminalPanelSource.includes('sdd-rules'), 'Command Deck deve conter botão sdd-rules (Injetar Regras)');
  assert.ok(terminalPanelSource.includes('sdd-task-lock'), 'Command Deck deve conter botão sdd-task-lock (Executar Tarefa)');
  assert.ok(terminalPanelSource.includes('handleInjectLockedTask'), 'TerminalPanel deve manipular injeção da tarefa travada');

  // 5. Validar conexão no App.svelte
  const appPath = path.join(rootDir, 'src', 'App.svelte');
  const appSource = fs.readFileSync(appPath, 'utf8');

  assert.ok(appSource.includes('findConstitutionFile'), 'App.svelte deve importar findConstitutionFile');
  assert.ok(appSource.includes('ActiveTaskBanner'), 'App.svelte deve importar e renderizar ActiveTaskBanner');
  assert.ok(appSource.includes('constitutionFilePath'), 'App.svelte deve calcular e repassar constitutionFilePath');

  console.log('✓ Todas as verificações de Injeção de Contexto & Active Task Lock passaram com sucesso!');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch((err) => {
    console.error('Falha no teste:', err);
    process.exit(1);
  });
}
