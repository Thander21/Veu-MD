import type { Node as ProseMirrorNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';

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
    if (newLatex !== node.attrs.latex && typeof getPos === 'function') {
      const pos = getPos();
      if (typeof pos === 'number') {
        const tr = view.state.tr.setNodeMarkup(pos, undefined, { latex: newLatex });
        view.dispatch(tr);
      }
    } else {
      renderMath(newLatex);
    }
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

  dom.addEventListener('click', onDomClick);
  inputEl.addEventListener('keydown', onInputKeydown);
  inputEl.addEventListener('blur', onInputBlur);

  return {
    dom,
    update(updatedNode: ProseMirrorNode) {
      if (updatedNode.type.name !== 'math_inline') return false;
      node = updatedNode;
      dom.setAttribute('data-latex', node.attrs.latex || '');
      inputEl.value = node.attrs.latex || '';
      renderMath(node.attrs.latex);
      return true;
    },
    destroy() {
      dom.removeEventListener('click', onDomClick);
      inputEl.removeEventListener('keydown', onInputKeydown);
      inputEl.removeEventListener('blur', onInputBlur);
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
    if (newLatex !== node.attrs.latex && typeof getPos === 'function') {
      const pos = getPos();
      if (typeof pos === 'number') {
        const tr = view.state.tr.setNodeMarkup(pos, undefined, { latex: newLatex });
        view.dispatch(tr);
      }
    } else {
      renderMath(newLatex);
    }
  }

  const onDomClick = (e: MouseEvent) => {
    e.stopPropagation();
    if (!isEditing) enterEdit();
  };

  const onTextareaKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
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

  dom.addEventListener('click', onDomClick);
  textareaEl.addEventListener('keydown', onTextareaKeydown);
  textareaEl.addEventListener('blur', onTextareaBlur);

  return {
    dom,
    update(updatedNode: ProseMirrorNode) {
      if (updatedNode.type.name !== 'math_block') return false;
      node = updatedNode;
      dom.setAttribute('data-latex', node.attrs.latex || '');
      textareaEl.value = node.attrs.latex || '';
      renderMath(node.attrs.latex);
      return true;
    },
    destroy() {
      dom.removeEventListener('click', onDomClick);
      textareaEl.removeEventListener('keydown', onTextareaKeydown);
      textareaEl.removeEventListener('blur', onTextareaBlur);
    }
  };
}
