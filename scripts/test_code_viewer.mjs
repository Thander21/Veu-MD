import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

console.log('🧪 Iniciando Testes Automatizados do Leitor de Código CodeMirror 6 (CODE-01..CODE-04)...\n');

const root = process.cwd();

// 1. Validação de Roteamento Especializado e Isolamento do ProseMirror (CODE-01 & CODE-02)
const appPath = join(root, 'src', 'App.svelte');
const appContent = readFileSync(appPath, 'utf8');

assert(
  appContent.includes("import CodeViewer from './lib/components/CodeViewer.svelte';"),
  'App.svelte deve importar o componente CodeViewer'
);

assert(
  appContent.includes("const isMarkdown = fileName.endsWith('.md') || fileName.endsWith('.markdown') || fileName.endsWith('.txt');") &&
  appContent.includes('const isCode = !isMarkdown && !isImg;'),
  'App.svelte deve classificar arquivos .md/.txt como isMarkdown e outros formatos estruturados como isCode'
);

assert(
  appContent.includes('{:else if activeTab.isCode || (!activeTab.isMarkdown && !activeTab.isImage)}') &&
  appContent.includes('<CodeViewer') &&
  appContent.includes('content={activeTab.content}') &&
  appContent.includes('fileName={activeTab.title}'),
  'Painel primário do App.svelte deve renderizar CodeViewer para arquivos estruturados'
);

assert(
  appContent.includes('{:else if secondaryTab.isCode || (!secondaryTab.isMarkdown && !secondaryTab.isImage)}') &&
  appContent.includes('fileName={secondaryTab.title}'),
  'Painel secundário (Split View) deve suportar renderização de CodeViewer'
);

assert(
  appContent.includes('<Editor') &&
  appContent.includes('bind:this={editorRef}') &&
  appContent.includes('isMarkdown={activeTab.isMarkdown}'),
  'ProseMirror WYSIWYG Editor deve ser preservado estritamente para arquivos Markdown (CODE-02)'
);

console.log('✓ PASSOU: Roteamento de código e isolamento do ProseMirror WYSIWYG (CODE-01, CODE-02)');

// 2. Validação do Componente CodeViewer.svelte e Suporte a CodeMirror 6 (CODE-03)
const codeViewerPath = join(root, 'src', 'lib', 'components', 'CodeViewer.svelte');
const codeViewerContent = readFileSync(codeViewerPath, 'utf8');

assert(
  (codeViewerContent.includes("from '@codemirror/view'") || codeViewerContent.includes("import('@codemirror/view')")) &&
  (codeViewerContent.includes("from '@codemirror/state'") || codeViewerContent.includes("import('@codemirror/state')")) &&
  (codeViewerContent.includes("from '@codemirror/language'") || codeViewerContent.includes("import('@codemirror/language')")),
  'CodeViewer.svelte deve utilizar os pacotes modulares centrais do CodeMirror 6'
);

assert(
  codeViewerContent.includes('lineNumbers()') &&
  codeViewerContent.includes('foldGutter()') &&
  codeViewerContent.includes('syntaxHighlighting('),
  'CodeViewer.svelte deve configurar numeração de linhas, folding e realce de sintaxe'
);

assert(
  (codeViewerContent.includes("from '@codemirror/lang-json'") || codeViewerContent.includes("import('@codemirror/lang-json')")) &&
  (codeViewerContent.includes("from '@codemirror/lang-javascript'") || codeViewerContent.includes("import('@codemirror/lang-javascript')")) &&
  (codeViewerContent.includes("from '@codemirror/lang-html'") || codeViewerContent.includes("import('@codemirror/lang-html')")) &&
  (codeViewerContent.includes("from '@codemirror/lang-css'") || codeViewerContent.includes("import('@codemirror/lang-css')")) &&
  (codeViewerContent.includes("from '@codemirror/lang-rust'") || codeViewerContent.includes("import('@codemirror/lang-rust')")) &&
  (codeViewerContent.includes("from '@codemirror/lang-python'") || codeViewerContent.includes("import('@codemirror/lang-python')")) &&
  (codeViewerContent.includes("from '@codemirror/lang-yaml'") || codeViewerContent.includes("import('@codemirror/lang-yaml')")),
  'CodeViewer.svelte deve incluir extensões oficiais de linguagem (JSON, JS/TS, HTML, CSS, Rust, Python, YAML)'
);

console.log('✓ PASSOU: Realce sintático padrão e numeração de linhas no CodeMirror 6 (CODE-03)');

// 3. Validação do Modo de Edição/Leitura Formatada e Ações de UX (CODE-04)
assert(
  (codeViewerContent.includes('EditorState.readOnly.of(true)') ||
   codeViewerContent.includes('EditorView.updateListener.of')) &&
  codeViewerContent.includes('onContentChange'),
  'CodeViewer.svelte deve sincronizar conteúdo formatado e edições com onContentChange'
);

assert(
  codeViewerContent.includes('navigator.clipboard.writeText(content)') &&
  codeViewerContent.includes('copied'),
  'CodeViewer.svelte deve prover ação de cópia com feedback visual'
);

assert(
  codeViewerContent.includes('formatDocument(content, fileName)') &&
  codeViewerContent.includes('handleAutoFormat'),
  'CodeViewer.svelte deve integrar com formatDocument para auto-formatação estruturada'
);

assert(
  codeViewerContent.includes("class=\"mode-tag\"") &&
  codeViewerContent.includes('Modo Leitura'),
  'CodeViewer.svelte deve exibir tag indicativa de Modo Leitura no cabeçalho'
);

assert(
  !/color:\s*var\(--veu-text-color[^;]*!important/i.test(codeViewerContent),
  'CodeViewer.svelte não deve forçar color !important em nenhuma regra CSS (.cm-content, .cm-line ou global) (CODE-01)'
);

assert(
  codeViewerContent.includes('defaultHighlightStyle') &&
  codeViewerContent.includes('toggleVisualFormat') &&
  codeViewerContent.includes('isLikelyMinified'),
  'CodeViewer.svelte deve suportar tema claro/escuro e toggle visual não-destrutivo (CODE-01)'
);

console.log('✓ PASSOU: Modo de leitura formatada read-only com seleção, cópia e auto-formatação (CODE-04)');

console.log('\n🎉 TODOS OS TESTES DO LEITOR DE CÓDIGO PASSARAM COM SUCESSO!\n');
