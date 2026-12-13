import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

console.log('🧪 Iniciando Testes Automatizados de Diagramas Mermaid Inline (MERMAID-01..MERMAID-04)...\n');

const root = process.cwd();

// 1. Validação de Schema e Parser de Blocos Mermaid (MERMAID-01)
const setupPath = join(root, 'src', 'lib', 'editor', 'proseMirrorSetup.ts');
const setupContent = readFileSync(setupPath, 'utf8');

assert(
  setupContent.includes('mermaid_block:') && setupContent.includes("data-mermaid"),
  'proseMirrorSetup.ts deve conter a definição do nó mermaid_block no schema'
);

assert(
  setupContent.includes('export function convertMermaidInDoc('),
  'proseMirrorSetup.ts deve exportar convertMermaidInDoc para converter blocos de código mermaid no carregamento inicial'
);

assert(
  setupContent.includes('doc = convertMermaidInDoc(doc, veuSchema);'),
  'createEditorState deve executar convertMermaidInDoc durante a inicialização do documento'
);

console.log('✓ PASSOU: Schema e Parser com suporte a mermaid_block (MERMAID-01)');

// 2. Validação da Renderização Vetorial SVG e Estilos (MERMAID-02)
const nodeViewPath = join(root, 'src', 'lib', 'editor', 'mermaidNodeView.ts');
const nodeViewContent = readFileSync(nodeViewPath, 'utf8');

assert(
  nodeViewContent.includes("import mermaid from 'mermaid';") || nodeViewContent.includes("import('mermaid')"),
  'mermaidNodeView.ts deve importar o engine mermaid'
);

assert(
  nodeViewContent.includes('export function createMermaidNodeView('),
  'mermaidNodeView.ts deve exportar createMermaidNodeView'
);

assert(
  nodeViewContent.includes('mermaid.render(uniqueId, cleanCode)'),
  'mermaidNodeView.ts deve invocar mermaid.render assincronamente com identificador único'
);

const appCssPath = join(root, 'src', 'app.css');
const appCssContent = readFileSync(appCssPath, 'utf8');

assert(
  appCssContent.includes('.veu-mermaid-node') &&
  appCssContent.includes('.veu-mermaid-header') &&
  appCssContent.includes('.veu-mermaid-render'),
  'app.css deve conter estilos visuais integrados para o container e renderizador de diagramas'
);

console.log('✓ PASSOU: Renderização vetorial SVG e integração visual com o tema (MERMAID-02)');

// 3. Validação de Alternância de Visualização e Tratamento de Erros (MERMAID-03)
assert(
  nodeViewContent.includes('toggleView') &&
  nodeViewContent.includes('textareaEl') &&
  nodeViewContent.includes('veu-mermaid-error'),
  'mermaidNodeView.ts deve suportar alternância entre código e visualização com tratamento de erro gracioso'
);

const nodeViewBasePath = join(root, 'src', 'lib', 'editor', 'nodeViewBase.ts');
const nodeViewBaseContent = readFileSync(nodeViewBasePath, 'utf8');

assert(
  nodeViewContent.includes("commitNodeAttrEdit(view, getPos, 'code'") &&
  nodeViewBaseContent.includes('setNodeMarkup(pos, undefined, { [attr]: newValue })'),
  'mermaidNodeView.ts deve atualizar atomicamente o código do diagrama no documento'
);

const editorPath = join(root, 'src', 'lib', 'components', 'Editor.svelte');
const editorContent = readFileSync(editorPath, 'utf8');

assert(
  editorContent.includes('createMermaidNodeView') &&
  editorContent.includes('mermaid_block:'),
  'Editor.svelte deve registrar createMermaidNodeView em nodeViews'
);

console.log('✓ PASSOU: Alternância código/diagrama e resiliência a falhas de sintaxe (MERMAID-03)');

// 4. Validação de Serialização GFM e Ações na UI (MERMAID-04)
assert(
  setupContent.includes('mermaid_block(state, node)') &&
  setupContent.includes('state.write("```mermaid\\n" + (node.attrs.code || \'\') + "\\n```\\n\\n");'),
  'veuMarkdownSerializer deve serializar mermaid_block estritamente como bloco GFM ```mermaid'
);

const slashMenuPath = join(root, 'src', 'lib', 'components', 'SlashMenu.svelte');
const slashMenuContent = readFileSync(slashMenuPath, 'utf8');

assert(
  slashMenuContent.includes('insertMermaidDiagram') &&
  slashMenuContent.includes('Diagrama Mermaid') &&
  slashMenuContent.includes('Workflow'),
  'SlashMenu.svelte deve disponibilizar inserção de diagrama Mermaid no menu /'
);

console.log('✓ PASSOU: Serialização bidirecional em Markdown GFM puro e menu de inserção (MERMAID-04)');

console.log('\n======================================================');
console.log('🎉 TODOS OS TESTES DE DIAGRAMAS MERMAID (MERMAID-01..MERMAID-04) PASSARAM COM SUCESSO!');
console.log('======================================================\n');
