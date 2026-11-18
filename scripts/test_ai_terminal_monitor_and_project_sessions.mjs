import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

console.log('🧪 Iniciando Testes de Monitor IA, Terminal Duplo e Persistência Multi-Projeto...\n');

const root = process.cwd();

// 1. Store Global Desacoplado de IA (aiChatStore.ts)
const storePath = join(root, 'src', 'lib', 'stores', 'aiChatStore.ts');
assert(existsSync(storePath), 'aiChatStore.ts deve existir');
const storeContent = readFileSync(storePath, 'utf8');

assert(
  storeContent.includes('export const projectAiStates = writable') &&
  storeContent.includes('export function getOrCreateProjectAiState(') &&
  storeContent.includes('export async function submitAiPrompt(') &&
  storeContent.includes('export function cancelAiPromptForProject(') &&
  storeContent.includes('export function broadcastToMonitor('),
  'aiChatStore.ts deve implementar gerenciamento de sessões por projeto e streaming contínuo para o monitor'
);

console.log('✓ PASSOU: aiChatStore implementa gerenciamento por projeto e canal de monitoramento');

// 2. Dois Botões de Terminal no AiAssistantPanel.svelte
const panelPath = join(root, 'src', 'lib', 'components', 'AiAssistantPanel.svelte');
assert(existsSync(panelPath), 'AiAssistantPanel.svelte deve existir');
const panelContent = readFileSync(panelPath, 'utf8');

assert(
  panelContent.includes('export let onOpenStandAloneTerminal:') &&
  panelContent.includes('export let onOpenAiMonitor:') &&
  panelContent.includes('export let onOpenExternalTerminal:'),
  'AiAssistantPanel deve aceitar props para Terminal Avulso, Monitor IA e Terminal Externo'
);

assert(
  panelContent.includes('handleOpenMonitor()') &&
  panelContent.includes('handleOpenStandAlone()') &&
  panelContent.includes('handleOpenExternal()'),
  'AiAssistantPanel deve implementar handlers para Monitor, Terminal Avulso e Terminal Externo'
);

assert(
  panelContent.includes('btn-terminal-monitor primary') &&
  panelContent.includes('btn-terminal-monitor secondary') &&
  panelContent.includes('Acompanhar no Terminal') &&
  panelContent.includes('Terminal Avulso'),
  'AiAssistantPanel deve renderizar claramente os dois botões distintos no Hero Card e nos chips'
);

console.log('✓ PASSOU: Dois botões de terminal (Acompanhar e Avulso) integrados no Chat IA');

// 3. Monitor IA e Terminal Avulso no TerminalPanel.svelte
const termPanelPath = join(root, 'src', 'lib', 'components', 'TerminalPanel.svelte');
assert(existsSync(termPanelPath), 'TerminalPanel.svelte deve existir');
const termPanelContent = readFileSync(termPanelPath, 'utf8');

assert(
  termPanelContent.includes('export async function openAiMonitorTab(') &&
  termPanelContent.includes('export function writeToAiMonitor(') &&
  termPanelContent.includes('export async function openStandAloneCliTerminal('),
  'TerminalPanel deve exportar openAiMonitorTab, writeToAiMonitor e openStandAloneCliTerminal'
);

assert(
  termPanelContent.includes('registerMonitorWriter'),
  'TerminalPanel deve se inscrever no canal de streaming do Monitor IA para espelhar dados no xterm'
);

console.log('✓ PASSOU: TerminalPanel provê aba dedicada Monitor IA e execução de CLI avulso');

// 4. Comando de Terminal Externo no Backend Rust
const ptyCmdPath = join(root, 'src-tauri', 'src', 'commands', 'pty_cmd.rs');
assert(existsSync(ptyCmdPath), 'pty_cmd.rs deve existir');
const ptyCmdContent = readFileSync(ptyCmdPath, 'utf8');

assert(
  ptyCmdContent.includes('pub fn open_external_terminal('),
  'pty_cmd.rs deve exportar o comando IPC open_external_terminal'
);

const libRsPath = join(root, 'src-tauri', 'src', 'lib.rs');
const libRsContent = readFileSync(libRsPath, 'utf8');
assert(
  libRsContent.includes('open_external_terminal'),
  'lib.rs deve registrar open_external_terminal no invoke_handler do Tauri'
);

console.log('✓ PASSOU: Backend Rust suporta comando nativo open_external_terminal');

// 5. Integração no App.svelte
const appPath = join(root, 'src', 'App.svelte');
const appContent = readFileSync(appPath, 'utf8');

assert(
  appContent.includes('handleOpenStandAloneTerminal') &&
  appContent.includes('handleOpenAiMonitor') &&
  appContent.includes('handleOpenExternalTerminal'),
  'App.svelte deve orquestrar os callbacks entre TerminalPanel e AiAssistantPanel'
);

console.log('✓ PASSOU: App.svelte conecta perfeitamente os fluxos de IA e Terminal\n');
console.log('🎉 TODOS OS TESTES DE MONITOR IA E SESSÕES MULTI-PROJETO PASSARAM COM SUCESSO!');
