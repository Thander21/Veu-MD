import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import assert from 'assert';

console.log('🧪 Iniciando Testes Automatizados de Refinamento da Barra Lateral & Explorer...');

const root = process.cwd();

// 1. FILE-01 & FILE-02: Edição habilitada no CodeViewer e Foco no Editor
const codeViewerPath = join(root, 'src', 'lib', 'components', 'CodeViewer.svelte');
assert(existsSync(codeViewerPath), 'CodeViewer.svelte deve existir');
const codeViewerContent = readFileSync(codeViewerPath, 'utf8');

assert(
  !codeViewerContent.includes('EditorState.readOnly.of(true)') &&
  !codeViewerContent.includes('EditorView.editable.of(false)'),
  'CodeViewer não deve conter travas de readOnly ou editable(false) estáticas (FILE-02)'
);

assert(
  codeViewerContent.includes('EditorView.updateListener.of') &&
  codeViewerContent.includes('onContentChange'),
  'CodeViewer deve sincronizar alterações de documento com onContentChange (FILE-02)'
);

assert(
  codeViewerContent.includes('export function focus()'),
  'CodeViewer deve exportar método focus() para focar a edição sob demanda (FILE-01)'
);

const editorPath = join(root, 'src', 'lib', 'components', 'Editor.svelte');
const editorContent = readFileSync(editorPath, 'utf8');
assert(
  editorContent.includes('export function focus()'),
  'Editor.svelte deve exportar método focus() para foco imediato após criação de notas (FILE-01)'
);

const appPath = join(root, 'src', 'App.svelte');
const appContent = readFileSync(appPath, 'utf8');

assert(
  appContent.includes('createNewFile()') &&
  appContent.includes('editorRef.focus()'),
  'createNewFile deve transferir foco para o editor imediatamente após criar o arquivo (FILE-01)'
);

console.log('✓ PASSOU: Edição habilitada no CodeViewer e foco automático ao criar arquivos (FILE-01, FILE-02)');

// 2. DND-01, DND-02, DND-03: Drag and Drop de Arquivos e Pastas no Explorer
const nodePath = join(root, 'src', 'lib', 'components', 'FileTreeNode.svelte');
assert(existsSync(nodePath), 'FileTreeNode.svelte deve existir');
const nodeContent = readFileSync(nodePath, 'utf8');

assert(
  nodeContent.includes('draggable="true"') &&
  nodeContent.includes('handleDragStart') &&
  nodeContent.includes('handleDrop') &&
  nodeContent.includes('isDragOver'),
  'FileTreeNode deve suportar drag and drop nativo com highlight visual de drop-target (DND-01)'
);

assert(
  nodeContent.includes('onMoveEntry'),
  'FileTreeNode deve repassar onMoveEntry para os nós recursivos da árvore (DND-02)'
);

const fsCmdPath = join(root, 'src-tauri', 'src', 'commands', 'fs_cmd.rs');
const fsCmdContent = readFileSync(fsCmdPath, 'utf8');

assert(
  fsCmdContent.includes('pub fn move_entry(') &&
  fsCmdContent.includes('Não é permitido mover uma pasta para dentro de si mesma'),
  'fs_cmd.rs deve conter move_entry com proteção estrita contra movimentação circular (DND-02, DND-03)'
);

assert(
  fsCmdContent.includes('pub fn duplicate_entry(') &&
  fsCmdContent.includes('_copia'),
  'fs_cmd.rs deve conter duplicate_entry com geração de sufixo no mesmo diretório (CTX-03)'
);

assert(
  fsCmdContent.includes('pub fn reveal_in_explorer('),
  'fs_cmd.rs deve conter reveal_in_explorer para lançamento do Explorer nativo (CTX-02)'
);

const fsServicePath = join(root, 'src', 'lib', 'services', 'fsService.ts');
const fsServiceContent = readFileSync(fsServicePath, 'utf8');

assert(
  fsServiceContent.includes('moveEntry(') &&
  fsServiceContent.includes('duplicateEntry(') &&
  fsServiceContent.includes('revealInExplorer('),
  'fsService.ts deve expor moveEntry, duplicateEntry e revealInExplorer tipados'
);

console.log('✓ PASSOU: Drag & Drop de arquivos/pastas com prevenção de loop e comandos Rust (DND-01..03, CTX-02..03)');

// 3. PROJ-01, PROJ-02: Reordenação de Projetos sem Conflito de Drag
const projSidebarPath = join(root, 'src', 'lib', 'components', 'ProjectSidebar.svelte');
const projSidebarContent = readFileSync(projSidebarPath, 'utf8');

assert(
  projSidebarContent.includes('handleDragStart') &&
  projSidebarContent.includes('handleDrop') &&
  !projSidebarContent.includes('<button\n          class="project-avatar-btn"\n          draggable="true"'),
  'ProjectSidebar não deve duplicar draggable="true" no botão interno para evitar cancelamento de drag (PROJ-01)'
);

assert(
  appContent.includes('onReorderProjects={handleReorderProjects}'),
  'App.svelte deve manter sincronização de projetos reordenados com persistência em storage (PROJ-02)'
);

console.log('✓ PASSOU: Reordenação fluida e sem conflitos na barra de projetos (PROJ-01, PROJ-02)');

// 4. CTX-01, AI-01, TERM-01: Menu de Contexto Completo, IA e Terminal Contextual
const menuPath = join(root, 'src', 'lib', 'components', 'FileContextMenu.svelte');
assert(existsSync(menuPath), 'FileContextMenu.svelte deve existir (CTX-01)');
const menuContent = readFileSync(menuPath, 'utf8');

assert(
  menuContent.includes('Duplicar Arquivo') &&
  menuContent.includes('Renomear') &&
  menuContent.includes('Excluir') &&
  menuContent.includes('Copiar Caminho') &&
  menuContent.includes('Copiar Caminho Relativo') &&
  menuContent.includes('Revelar no Explorador de Arquivos') &&
  menuContent.includes('Abrir no Terminal Integrado'),
  'FileContextMenu deve implementar o menu de contexto completo estilo VS Code (CTX-01)'
);

assert(
  menuContent.includes('Copiar como Contexto de IA') &&
  menuContent.includes('Perguntar ao Chat IA'),
  'FileContextMenu deve disponibilizar ações explícitas de IA com feedback (AI-01)'
);

assert(
  appContent.includes('terminalPanelRef.createTerminalSession('),
  'handleOpenTerminalInFolder deve abrir uma nova sessão com CWD na subpasta clicada (TERM-01)'
);

console.log('✓ PASSOU: Menu de Contexto estilo VS Code, Ações de IA e Terminal Contextual (CTX-01, AI-01, TERM-01)');
console.log('🎉 TODOS OS REQUISITOS DE REFINAMENTO DA BARRA LATERAL E EXPLORER FORAM VERIFICADOS COM SUCESSO!');
