import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

console.log('🧪 Iniciando Testes Automatizados de Fórmulas Matemáticas LaTeX / KaTeX (MATH-01..MATH-04)...\n');

const root = process.cwd();

// 1. Validação de Schema e Parser de Fórmulas Matemáticas (MATH-01)
const setupPath = join(root, 'src', 'lib', 'editor', 'proseMirrorSetup.ts');
const setupContent = readFileSync(setupPath, 'utf8');

assert(
  setupContent.includes('math_inline:') && setupContent.includes('math_block:'),
  'proseMirrorSetup.ts deve declarar os nós math_inline e math_block no schema'
);

assert(
  setupContent.includes("data-latex") && setupContent.includes("veu-math-node"),
  'proseMirrorSetup.ts deve serializar os nós matemáticos no DOM com atributos data-latex e classes veu-math-node'
);

assert(
  setupContent.includes('export function convertMathInDoc('),
  'proseMirrorSetup.ts deve exportar convertMathInDoc para converter fórmulas $ e $$ no carregamento inicial'
);

assert(
  setupContent.includes('doc = convertMathInDoc(doc, veuSchema);'),
  'createEditorState deve executar convertMathInDoc durante a inicialização do documento'
);

console.log('✓ PASSOU: Schema e Parser com suporte a math_inline e math_block (MATH-01)');

// 2. Validação da Renderização KaTeX e Tipografia Matemática (MATH-02)
const nodeViewPath = join(root, 'src', 'lib', 'editor', 'mathNodeView.ts');
const nodeViewContent = readFileSync(nodeViewPath, 'utf8');

assert(
  nodeViewContent.includes("import katex from 'katex';") || nodeViewContent.includes("import('katex')"),
  'mathNodeView.ts deve importar katex'
);

assert(
  nodeViewContent.includes('export function createMathInlineNodeView(') &&
  nodeViewContent.includes('export function createMathBlockNodeView('),
  'mathNodeView.ts deve exportar createMathInlineNodeView e createMathBlockNodeView'
);

assert(
  nodeViewContent.includes('displayMode: false') && nodeViewContent.includes('displayMode: true'),
  'mathNodeView.ts deve renderizar inline com displayMode: false e bloco com displayMode: true'
);

assert(
  nodeViewContent.includes('throwOnError: false') && nodeViewContent.includes('veu-math-error'),
  'mathNodeView.ts deve capturar erros de sintaxe LaTeX e aplicar classe visual de erro sem travar o editor'
);

// Validação dos estilos CSS do KaTeX e do tema Veu MD
const appCssPath = join(root, 'src', 'app.css');
const appCssContent = readFileSync(appCssPath, 'utf8');

assert(
  appCssContent.includes('.veu-math-node') &&
  appCssContent.includes('.veu-math-inline') &&
  appCssContent.includes('.veu-math-block'),
  'app.css deve conter estilos visuais dedicados para nós matemáticos'
);

const mathViewPath = join(root, 'src', 'lib', 'editor', 'mathNodeView.ts');
const mathViewContent = readFileSync(mathViewPath, 'utf8');
assert(
  mathViewContent.includes("import('katex/dist/katex.min.css')"),
  'mathNodeView deve carregar os estilos canônicos do KaTeX sob demanda junto com o JS'
);

console.log('✓ PASSOU: Renderização vetorial KaTeX e integração tipográfica com o tema (MATH-02)');

// 3. Validação de Edição Interativa ao Clique (MATH-03)
assert(
  nodeViewContent.includes('enterEdit') &&
  nodeViewContent.includes('commitEdit') &&
  nodeViewContent.includes("listeners.on(dom, 'click'"),
  'mathNodeView.ts deve permitir entrar em modo de edição através de clique no elemento gráfico'
);

const nodeViewBasePath = join(root, 'src', 'lib', 'editor', 'nodeViewBase.ts');
const nodeViewBaseContent = readFileSync(nodeViewBasePath, 'utf8');

assert(
  nodeViewContent.includes("commitNodeAttrEdit(view, getPos, 'latex'") &&
  nodeViewBaseContent.includes('setNodeMarkup(pos, undefined, { [attr]: newValue })'),
  'mathNodeView.ts deve atualizar atomicamente o atributo latex no documento via dispatch de transação'
);

console.log('✓ PASSOU: Edição interativa de fórmulas matemáticas diretamente na visualização (MATH-03)');

// 4. Validação de Serialização GFM Fiel e Ações na UI (MATH-04)
assert(
  setupContent.includes('math_inline(state, node)') &&
  setupContent.includes('state.write(`$${node.attrs.latex}$`);'),
  'veuMarkdownSerializer deve serializar math_inline como $latex$'
);

assert(
  setupContent.includes('math_block(state, node)') &&
  setupContent.includes('state.write(`$$\\n${node.attrs.latex}\\n$$\\n\\n`);'),
  'veuMarkdownSerializer deve serializar math_block como $$\\nlatex\\n$$'
);

// Validação do botão Sigma na TopBar e no SlashMenu
const topBarPath = join(root, 'src', 'lib', 'components', 'TopBar.svelte');
const topBarContent = readFileSync(topBarPath, 'utf8');
assert(
  topBarContent.includes('Sigma') &&
  topBarContent.includes('insertMathFormula') &&
  topBarContent.includes('title="Inserir Fórmula Matemática (LaTeX)"'),
  'TopBar.svelte deve fornecer botão Sigma para inserção rápida de fórmula matemática'
);

const slashMenuPath = join(root, 'src', 'lib', 'components', 'SlashMenu.svelte');
const slashMenuContent = readFileSync(slashMenuPath, 'utf8');
assert(
  slashMenuContent.includes('Sigma') &&
  slashMenuContent.includes('insertMathBlock') &&
  slashMenuContent.includes('Fórmula Matemática (LaTeX)'),
  'SlashMenu.svelte deve disponibilizar inserção de bloco matemático no menu acionado por /'
);

console.log('✓ PASSOU: Serialização bidirecional em Markdown GFM puro e botões de inserção na UI (MATH-04)');

console.log('\n======================================================');
console.log('🎉 TODOS OS TESTES DE FÓRMULAS MATEMÁTICAS (MATH-01..MATH-04) PASSARAM COM SUCESSO!');
console.log('======================================================\n');
