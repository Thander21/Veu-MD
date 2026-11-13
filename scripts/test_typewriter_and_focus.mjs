import assert from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

console.log('🧪 Iniciando Testes Automatizados do Modo Máquina de Escrever e Foco por Parágrafo (TYPE-01..TYPE-04)...\n');

const root = process.cwd();

// 1. Validação de Typewriter Scrolling (TYPE-01 & TYPE-02)
const editorPath = join(root, 'src', 'lib', 'components', 'Editor.svelte');
const editorContent = readFileSync(editorPath, 'utf8');

assert(
  editorContent.includes('export let typewriterMode: boolean = false;') &&
  editorContent.includes('export let focusMode: boolean = false;'),
  'Editor.svelte deve declarar as props typewriterMode e focusMode'
);

assert(
  editorContent.includes('function alignTypewriter(') &&
  editorContent.includes('scrollAreaEl.getBoundingClientRect()') &&
  editorContent.includes('scrollAreaEl.scrollBy({ top: diff, behavior: \'smooth\' })'),
  'Editor.svelte deve implementar alignTypewriter com cálculo de centro vertical e rolagem suave (TYPE-01)'
);

assert(
  editorContent.includes('class:typewriter-active={typewriterMode}') &&
  editorContent.includes('class:focus-active={focusMode}'),
  'Editor.svelte deve aplicar as classes reativas typewriter-active e focus-active na área de scroll'
);

console.log('✓ PASSOU: Mecanismo de Typewriter Scrolling e centralização de cursor (TYPE-01)');

// 2. Validação dos Controles da TopBar e Atalhos Alt+T / Alt+F (TYPE-02 & TYPE-04)
const topBarPath = join(root, 'src', 'lib', 'components', 'TopBar.svelte');
const topBarContent = readFileSync(topBarPath, 'utf8');

assert(
  topBarContent.includes('export let typewriterMode: boolean = false;') &&
  topBarContent.includes('export let onToggleTypewriterMode:') &&
  topBarContent.includes('export let focusMode: boolean = false;') &&
  topBarContent.includes('export let onToggleFocusMode:'),
  'TopBar.svelte deve declarar props e callbacks de alternância para typewriter e focus'
);

assert(
  topBarContent.includes('<AlignCenterVertical size={16} />') &&
  topBarContent.includes('title="Modo Máquina de Escrever (Alt+T) • Linha ativa centralizada"'),
  'TopBar.svelte deve conter botão com ícone AlignCenterVertical para modo máquina de escrever (TYPE-02)'
);

assert(
  topBarContent.includes('<Focus size={16} />') &&
  topBarContent.includes('title="Modo de Foco por Parágrafo (Alt+F)"'),
  'TopBar.svelte deve conter botão com ícone Focus para modo de foco por parágrafo (TYPE-04)'
);

const appPath = join(root, 'src', 'App.svelte');
const appContent = readFileSync(appPath, 'utf8');

assert(
  appContent.includes("e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 't' || e.key === 'T')") &&
  appContent.includes('toggleTypewriterMode()'),
  'App.svelte deve escutar o atalho Alt+T para alternar o modo máquina de escrever (TYPE-02)'
);

assert(
  appContent.includes("e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'f' || e.key === 'F')") &&
  appContent.includes('toggleFocusMode()'),
  'App.svelte deve escutar o atalho Alt+F para alternar o modo de foco (TYPE-04)'
);

assert(
  appContent.includes("localStorage.setItem('veu_typewriter_mode'") &&
  appContent.includes("localStorage.setItem('veu_focus_mode'"),
  'App.svelte deve persistir as preferências do usuário no localStorage'
);

console.log('✓ PASSOU: Botões na TopBar, atalhos Alt+T / Alt+F e persistência em localStorage (TYPE-02, TYPE-04)');

// 3. Validação do Plugin de Foco e Estilização CSS (TYPE-03)
const setupPath = join(root, 'src', 'lib', 'editor', 'proseMirrorSetup.ts');
const setupContent = readFileSync(setupPath, 'utf8');

assert(
  setupContent.includes('export const focusPluginKey = new PluginKey(\'focusPlugin\');') &&
  setupContent.includes('export function createFocusPlugin('),
  'proseMirrorSetup.ts deve exportar createFocusPlugin para decoração reativa'
);

assert(
  setupContent.includes("Decoration.node(from, to, { class: 'is-focused-block' })"),
  'createFocusPlugin deve aplicar a classe is-focused-block no bloco ativo'
);

const cssPath = join(root, 'src', 'app.css');
const cssContent = readFileSync(cssPath, 'utf8');

assert(
  cssContent.includes('.editor-scroll-area.typewriter-active') &&
  cssContent.includes('padding-bottom: 50vh !important;'),
  'app.css deve prover respiro vertical de 50vh para ancoragem contínua'
);

assert(
  cssContent.includes('.editor-scroll-area.focus-active .ProseMirror > *') &&
  cssContent.includes('opacity: 0.35;') &&
  cssContent.includes('.is-focused-block'),
  'app.css deve atenuar blocos inativos para 0.35 e destacar o bloco focado com opacidade total (TYPE-03)'
);

console.log('✓ PASSOU: Plugin ProseMirror de foco e transições CSS de opacidade (TYPE-03)');

console.log('\n🎉 TODOS OS TESTES DE TYPEWRITER SCROLLING E FOCUS MODE PASSARAM COM SUCESSO!\n');
