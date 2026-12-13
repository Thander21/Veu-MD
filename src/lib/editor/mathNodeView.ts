import type { Node as ProseMirrorNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';
import {
  acceptNodeViewUpdate,
  commitNodeAttrEdit,
  createListenerRegistry
} from './nodeViewBase';
import { hasMod } from '../utils/keyboard';

let katexPromise: Promise<typeof import('katex')['default']> | null = null;
function getKatex() {
  if (!katexPromise) {
    katexPromise = Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(
      ([m]) => m.default
    );
  }
  return katexPromise;
}

/**
 * Cria um NodeView para fórmulas matemáticas inline ($latex$)
 */
export function createMathInlineNodeView(
  node: ProseMirrorNode,
  view: EditorView,
  getPos: () => number | undefined
) {
  const dom = document.createElement('span');
  dom.className = 'veu-math-node veu-math-inline';
  dom.setAttribute('data-latex', node.attrs.latex || '');
  dom.title = 'Fórmula Matemática (Clique para editar LaTeX)';

  const renderContainer = document.createElement('span');
  renderContainer.className = 'veu-math-render';

  const inputEl = document.createElement('input');
  inputEl.type = 'text';
  inputEl.className = 'veu-math-input';
  inputEl.value = node.attrs.latex || '';
  inputEl.style.display = 'none';

  dom.appendChild(renderContainer);
  dom.appendChild(inputEl);

  let isEditing = false;
  let renderSeq = 0;

  async function renderMath(latex: string) {
    const seq = ++renderSeq;
    renderContainer.className = 'veu-math-render';
    try {
      const katex = await getKatex();
      if (seq !== renderSeq) return;
      katex.render(latex || '\\dots', renderContainer, {
        throwOnError: false,
        displayMode: false
      });
    } catch (e: any) {
      renderContainer.textContent = latex || 'Erro na fórmula';
      renderContainer.className = 'veu-math-render veu-math-error';
    }
  }

  renderMath(node.attrs.latex);

  function enterEdit() {
    isEditing = true;
    renderContainer.style.display = 'none';
    inputEl.style.display = 'inline-block';
    inputEl.value = node.attrs.latex || '';
    inputEl.focus();
    inputEl.select();
  }

  function commitEdit() {
    if (!isEditing) return;
    isEditing = false;
    inputEl.style.display = 'none';
    renderContainer.style.display = 'inline-block';

    const newLatex = inputEl.value.trim();
    commitNodeAttrEdit(view, getPos, 'latex', node.attrs.latex, newLatex, renderMath);
  }

  const onDomClick = (e: MouseEvent) => {
    e.stopPropagation();
    if (!isEditing) enterEdit();
  };

  const onInputKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit();
      view.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      isEditing = false;
      inputEl.style.display = 'none';
      renderContainer.style.display = 'inline-block';
      renderMath(node.attrs.latex);
      view.focus();
    }
  };

  const onInputBlur = () => {
    commitEdit();
  };

  const listeners = createListenerRegistry();
  listeners.on(dom, 'click', onDomClick);
  listeners.on(inputEl, 'keydown', onInputKeydown);
  listeners.on(inputEl, 'blur', onInputBlur);

  return {
    dom,
    update(updatedNode: ProseMirrorNode) {
      const next = acceptNodeViewUpdate(updatedNode, 'math_inline');
      if (!next) return false;
      node = next;
      dom.setAttribute('data-latex', node.attrs.latex || '');
      inputEl.value = node.attrs.latex || '';
      renderMath(node.attrs.latex);
      return true;
    },
    destroy() {
      listeners.destroy();
    }
  };
}

/**
 * Cria um NodeView para blocos de fórmulas matemáticas ($$latex$$)
 */
export function createMathBlockNodeView(
  node: ProseMirrorNode,
  view: EditorView,
  getPos: () => number | undefined
) {
  const dom = document.createElement('div');
  dom.className = 'veu-math-node veu-math-block';
  dom.setAttribute('data-latex', node.attrs.latex || '');
  dom.title = 'Bloco Matemático (Clique para editar LaTeX)';

  const renderContainer = document.createElement('div');
  renderContainer.className = 'veu-math-render';

  const textareaEl = document.createElement('textarea');
  textareaEl.className = 'veu-math-textarea';
  textareaEl.value = node.attrs.latex || '';
  textareaEl.rows = 3;
  textareaEl.style.display = 'none';

  dom.appendChild(renderContainer);
  dom.appendChild(textareaEl);

  let isEditing = false;
  let renderSeq = 0;

  async function renderMath(latex: string) {
    const seq = ++renderSeq;
    renderContainer.className = 'veu-math-render';
    try {
      const katex = await getKatex();
      if (seq !== renderSeq) return;
      katex.render(latex || '\\dots', renderContainer, {
        throwOnError: false,
        displayMode: true
      });
    } catch (e: any) {
      renderContainer.textContent = latex || 'Erro no bloco matemático';
      renderContainer.className = 'veu-math-render veu-math-error';
    }
  }

  renderMath(node.attrs.latex);

  function enterEdit() {
    isEditing = true;
    renderContainer.style.display = 'none';
    textareaEl.style.display = 'block';
    textareaEl.value = node.attrs.latex || '';
    textareaEl.focus();
    textareaEl.select();
  }

  function commitEdit() {
    if (!isEditing) return;
    isEditing = false;
    textareaEl.style.display = 'none';
    renderContainer.style.display = 'block';

    const newLatex = textareaEl.value.trim();
    commitNodeAttrEdit(view, getPos, 'latex', node.attrs.latex, newLatex, renderMath);
  }

  const onDomClick = (e: MouseEvent) => {
    e.stopPropagation();
    if (!isEditing) enterEdit();
  };

  const onTextareaKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && hasMod(e)) {
      e.preventDefault();
      commitEdit();
      view.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      isEditing = false;
      textareaEl.style.display = 'none';
      renderContainer.style.display = 'block';
      renderMath(node.attrs.latex);
      view.focus();
    }
  };

  const onTextareaBlur = () => {
    commitEdit();
  };

  const listeners = createListenerRegistry();
  listeners.on(dom, 'click', onDomClick);
  listeners.on(textareaEl, 'keydown', onTextareaKeydown);
  listeners.on(textareaEl, 'blur', onTextareaBlur);

  return {
    dom,
    update(updatedNode: ProseMirrorNode) {
      const next = acceptNodeViewUpdate(updatedNode, 'math_block');
      if (!next) return false;
      node = next;
      dom.setAttribute('data-latex', node.attrs.latex || '');
      textareaEl.value = node.attrs.latex || '';
      renderMath(node.attrs.latex);
      return true;
    },
    destroy() {
      listeners.destroy();
    }
  };
}
