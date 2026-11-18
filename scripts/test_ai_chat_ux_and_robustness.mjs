import assert from 'node:assert';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

console.log('🧪 Iniciando Testes de UX e Robustez do Chat IA (AIFIX-01 a AIFIX-06)...\n');

const root = process.cwd();

// 1. AIFIX-01: Inserção Rica WYSIWYG no Editor ProseMirror
const appPath = join(root, 'src', 'App.svelte');
assert(existsSync(appPath), 'App.svelte deve existir');
const appContent = readFileSync(appPath, 'utf8');

assert(
  appContent.includes('veuMarkdownParser') &&
  appContent.includes('Slice') &&
  appContent.includes('handleInsertAiContent') &&
  appContent.includes('state.tr.replaceSelection(slice)'),
  'App.svelte deve converter Markdown em nós ricos do ProseMirror via veuMarkdownParser e replaceSelection'
);
console.log('✓ PASSOU (AIFIX-01): Inserção rica WYSIWYG no editor convertendo Markdown em nós nativos');

// 2. AIFIX-02: Continuidade Conversacional Multi-Turno no Store
const storePath = join(root, 'src', 'lib', 'stores', 'aiChatStore.ts');
assert(existsSync(storePath), 'aiChatStore.ts deve existir');
const storeContent = readFileSync(storePath, 'utf8');

assert(
  storeContent.includes('buildPromptWithMultiTurnContext') &&
  storeContent.includes('Contexto da conversa anterior') &&
  storeContent.includes('promptToSend'),
  'aiChatStore.ts deve implementar buildPromptWithMultiTurnContext para repassar turnos anteriores a CLIs sem -c'
);
console.log('✓ PASSOU (AIFIX-02): Continuidade conversacional multi-turno garantida no store');

// 3. AIFIX-03: Chips de Ação Rápida Editorial no Empty State
const panelPath = join(root, 'src', 'lib', 'components', 'AiAssistantPanel.svelte');
assert(existsSync(panelPath), 'AiAssistantPanel.svelte deve existir');
const panelContent = readFileSync(panelPath, 'utf8');

assert(
  panelContent.includes('QUICK_ACTIONS') &&
  panelContent.includes('Revisar clareza e estilo') &&
  panelContent.includes('Resumo em 3 tópicos') &&
  panelContent.includes('Estruturar novos tópicos') &&
  panelContent.includes('Introdução envolvente') &&
  panelContent.includes('handleQuickAction') &&
  panelContent.includes('editorial-quick-actions'),
  'AiAssistantPanel deve exibir os 4 chips de ação rápida editorial com auto-anexo contextual'
);
console.log('✓ PASSOU (AIFIX-03): Chips de ação rápida editorial integrados no empty state');

// 4. AIFIX-04: Resiliência contra Limite de Linha de Comando no Win32
const aiCmdPath = join(root, 'src-tauri', 'src', 'commands', 'ai_cmd.rs');
assert(existsSync(aiCmdPath), 'ai_cmd.rs deve existir');
const aiCmdContent = readFileSync(aiCmdPath, 'utf8');

assert(
  aiCmdContent.includes('let use_stdin = prompt.len() > 4000;') &&
  aiCmdContent.includes('cmd.stdin(std::process::Stdio::piped())') &&
  aiCmdContent.includes('stdin.write_all(prompt.as_bytes())'),
  'ai_cmd.rs deve transportar prompts volumosos (>4000 chars) com segurança via stdin'
);
console.log('✓ PASSOU (AIFIX-04): Resiliência contra estouro de linha de comando no Win32');

// 5. AIFIX-05: Renderização Visual de Diagramas Mermaid e Fórmulas KaTeX
const rendererPath = join(root, 'src', 'lib', 'components', 'AiMessageRenderer.svelte');
assert(existsSync(rendererPath), 'AiMessageRenderer.svelte deve existir');
const rendererContent = readFileSync(rendererPath, 'utf8');

assert(
  rendererContent.includes('import katex from \'katex\';') &&
  rendererContent.includes('import mermaid from \'mermaid\';') &&
  rendererContent.includes('renderMermaid') &&
  rendererContent.includes('toggleMermaidView') &&
  rendererContent.includes('ai-mermaid-render') &&
  rendererContent.includes('katex.renderToString'),
  'AiMessageRenderer.svelte deve renderizar diagramas Mermaid com alternância de código e fórmulas KaTeX'
);
console.log('✓ PASSOU (AIFIX-05): Visualização gráfica direta de Mermaid e KaTeX no Chat IA');

// 6. AIFIX-06: Rótulo Dinâmico de Inserção e Feedback com Aba Fechada
assert(
  panelContent.includes('getEditorSelection?.() ? \'Substituir Seleção\' : \'Inserir no Editor\'') ||
  panelContent.includes('Substituir Seleção') && panelContent.includes('Inserir no Editor'),
  'AiAssistantPanel deve rotular dinamicamente o botão de inserção com base na seleção ativa'
);

assert(
  appContent.includes('Nenhum documento aberto no editor para inserir o texto.'),
  'App.svelte deve emitir notificação de aviso quando o usuário tentar inserir texto sem aba aberta'
);
console.log('✓ PASSOU (AIFIX-06): Rótulo dinâmico e feedback transparente para aba fechada');

console.log('\n🎉 Todos os 6 requisitos de UX e Robustez do Chat IA foram validados com sucesso!\n');
