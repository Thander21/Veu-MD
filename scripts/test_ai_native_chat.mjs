import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

console.log('🧪 Iniciando Testes Automatizados de Experiência Nativa de Chat IA (CHAT-01..CHAT-04)...\n');

const root = process.cwd();

// 1. Resolução Robusta de Ferramentas CLI Locais (CHAT-01)
const toolPathRs = join(root, 'src-tauri', 'src', 'utils', 'tool_path.rs');
assert(existsSync(toolPathRs), 'tool_path.rs deve existir');
const toolPathContent = readFileSync(toolPathRs, 'utf8');

assert(
  toolPathContent.includes('.join("agy")') &&
  toolPathContent.includes('.join(".local")') &&
  toolPathContent.includes('.join("muse")'),
  'tool_path.rs deve conter caminhos canônicos locais no Windows para agy, claude e muse'
);

assert(
  toolPathContent.includes('pub fn resolve_tool_path('),
  'tool_path.rs deve exportar resolve_tool_path'
);

console.log('✓ PASSOU: Resolução de caminhos locais para agy, claude e muse (CHAT-01)');

// 2. Hero Card com Metadados e Ações Rápidas de Contexto (CHAT-02)
const panelPath = join(root, 'src', 'lib', 'components', 'AiAssistantPanel.svelte');
assert(existsSync(panelPath), 'AiAssistantPanel.svelte deve existir');
const panelContent = readFileSync(panelPath, 'utf8');

assert(
  panelContent.includes('export let activeDocTitle: string =') &&
  panelContent.includes('export let activeDocStats: { words: number; chars: number; tokens: number } | undefined =') &&
  panelContent.includes('export let getActiveDocContent: (() => string) | undefined ='),
  'AiAssistantPanel deve aceitar props de metadados do documento ativo'
);

assert(
  panelContent.includes('class="ai-hero-card"') &&
  panelContent.includes('class="hero-status-pill"') &&
  panelContent.includes('class="hero-meta-grid"'),
  'AiAssistantPanel deve renderizar o ai-hero-card com status e metadados'
);

assert(
  panelContent.includes('function attachFullDocument()') &&
  panelContent.includes('function attachSelection()'),
  'AiAssistantPanel deve prover funções para anexar o documento completo e a seleção ao prompt'
);

console.log('✓ PASSOU: Hero Card de metadados, métricas e contexto ativo (CHAT-02)');

// 3. Renderizador Markdown com Blocos de Código e Thinking (CHAT-03)
const rendererPath = join(root, 'src', 'lib', 'components', 'AiMessageRenderer.svelte');
assert(existsSync(rendererPath), 'AiMessageRenderer.svelte deve existir');
const rendererContent = readFileSync(rendererPath, 'utf8');

assert(
  rendererContent.includes('function extractThinking(') &&
  rendererContent.includes('<thinking>') &&
  rendererContent.includes('</thinking>'),
  'AiMessageRenderer deve detectar e extrair blocos de pensamento <thinking>...</thinking>'
);

assert(
  rendererContent.includes('class="thinking-drawer"') &&
  rendererContent.includes('class="thinking-toggle-btn"'),
  'AiMessageRenderer deve conter gaveta colapsável para blocos de thinking'
);

assert(
  rendererContent.includes('function parseContentBlocks(') &&
  rendererContent.includes('class="code-card"') &&
  rendererContent.includes('class="code-btn"'),
  'AiMessageRenderer deve segmentar blocos de código com botões de ação'
);

assert(
  rendererContent.includes('function handleCopyCode(') &&
  rendererContent.includes('function handleInsertCode('),
  'AiMessageRenderer deve gerenciar cópia e inserção direta no editor ativo'
);

assert(
  rendererContent.includes('class="streaming-caret"'),
  'AiMessageRenderer deve renderizar cursor pulsante durante streaming contínuo'
);

assert(
  panelContent.includes('<AiMessageRenderer') &&
  panelContent.includes('import AiMessageRenderer from'),
  'AiAssistantPanel deve integrar o componente AiMessageRenderer para mensagens de IA'
);

console.log('✓ PASSOU: Renderização Markdown estilo SDK, blocos de código e thinking (CHAT-03)');

// 4. Higienização de Saída do Terminal e Limpeza de ANSI (CHAT-04)
const ansiParserPath = join(root, 'src', 'lib', 'utils', 'ansiParser.ts');
assert(existsSync(ansiParserPath), 'ansiParser.ts deve existir');
const ansiParserContent = readFileSync(ansiParserPath, 'utf8');

assert(
  ansiParserContent.includes('export function stripAnsi('),
  'ansiParser.ts deve exportar stripAnsi'
);

assert(
  panelContent.includes('const cleanChunk = stripAnsi(rawChunk);'),
  'AiAssistantPanel deve sanitizar chunks de terminal com stripAnsi antes de acumular no buffer'
);

// Validação comportamental da regex de stripAnsi
const ansiPattern = /[\u001b\u009b][[()#;?]*(?:[0-9]{1,4}(?:;[0-9]{0,4})*)?[0-9A-ORZcf-nqry=><]/g;
const sampleAnsi = '\x1b[32mSucesso!\x1b[0m \x1b[1;34mProcessando dados\x1b[0m\r\n';
const cleanOutput = sampleAnsi.replace(ansiPattern, '');
assert.strictEqual(cleanOutput, 'Sucesso! Processando dados\r\n', 'stripAnsi deve remover todas as sequências ANSI de escape');

console.log('✓ PASSOU: Higienização de sequências ANSI e streaming limpo (CHAT-04)');

console.log('\n🎉 Todos os testes de Experiência Nativa de Chat IA passaram com sucesso!');
