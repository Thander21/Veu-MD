import type { Node as ProseMirrorNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';

// Configuração harmonizada de tema escuro e contraste alto para diagramas Mermaid
export const VEU_MERMAID_CONFIG = {
  startOnLoad: false,
  // dagre explícito: o padrão puxaria 1.5MB de layout extra em todo render (CLN-18)
  layout: 'dagre',
  theme: 'base' as const,
  themeVariables: {
    darkMode: true,
    fontFamily: "'Roboto', 'Inter', system-ui, -apple-system, sans-serif",
    fontSize: '13px',
    background: '#181825',
    primaryColor: '#1e1e2e',
    primaryTextColor: '#cdd6f4',
    primaryBorderColor: '#cba6f7',
    lineColor: '#89b4fa',
    textColor: '#cdd6f4',
    mainBkg: '#1e1e2e',
    nodeBorder: '#89b4fa',
    // Sequence diagram: caixas e textos de atores, linhas e mensagens
    actorBkg: '#1e1e2e',
    actorBorder: '#cba6f7',
    actorTextColor: '#cdd6f4',
    actorLineColor: '#585b70',
    signalColor: '#89b4fa',
    signalTextColor: '#cdd6f4',
    labelBoxBkgColor: '#1e1e2e',
    labelBoxBorderColor: '#cba6f7',
    labelTextColor: '#cdd6f4',
    loopTextColor: '#f5c2e7',
    noteBkgColor: '#313244',
    noteBorderColor: '#f9e2af',
    noteTextColor: '#f9e2af',
    activationBkgColor: '#45475a',
    activationBorderColor: '#cba6f7',
    sequenceNumberColor: '#11111b',
    // Flowchart e subgrafos
    nodeTextColor: '#cdd6f4',
    clusterBkg: 'rgba(24, 24, 37, 0.75)',
    clusterBorder: '#45475a',
    titleColor: '#cba6f7',
    edgeLabelBackground: '#1e1e2e',
    classText: '#cdd6f4'
  },
  securityLevel: 'strict' as const
};

// Inicializa o engine Mermaid sob demanda (lazy-load para preservar cold start)
let mermaidPromise: Promise<typeof import('mermaid')['default']> | null = null;
async function getMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = import('mermaid').then((mod) => {
      const m = mod.default;
      m.initialize(VEU_MERMAID_CONFIG);
      return m;
    });
  }
  return mermaidPromise;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Cria um NodeView para blocos de diagramas Mermaid (```mermaid ... ```)
 */
export function createMermaidNodeView(
  node: ProseMirrorNode,
  view: EditorView,
  getPos: () => number | undefined
) {
  const dom = document.createElement('div');
  dom.className = 'veu-mermaid-node';
  dom.setAttribute('data-mermaid', node.attrs.code || '');

  // 1. Cabeçalho / Barra de Ferramentas
  const header = document.createElement('div');
  header.className = 'veu-mermaid-header';

  const titleBadge = document.createElement('span');
  titleBadge.className = 'veu-mermaid-badge';
  titleBadge.textContent = 'Diagrama Mermaid';

  const actions = document.createElement('div');
  actions.className = 'veu-mermaid-actions';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'veu-mermaid-btn';
  toggleBtn.textContent = 'Código';
  toggleBtn.title = 'Alternar entre visualização gráfica e código-fonte';

  actions.appendChild(toggleBtn);
  header.appendChild(titleBadge);
  header.appendChild(actions);

  // 2. Container de Renderização Gráfica do SVG
  const renderContainer = document.createElement('div');
  renderContainer.className = 'veu-mermaid-render';

  // 3. Container de Edição de Código
  const editContainer = document.createElement('div');
  editContainer.className = 'veu-mermaid-edit';
  editContainer.style.display = 'none';

  const textareaEl = document.createElement('textarea');
  textareaEl.className = 'veu-mermaid-textarea';
  textareaEl.value = node.attrs.code || '';
  textareaEl.rows = 6;
  textareaEl.placeholder = 'Digite o código Mermaid aqui (ex: flowchart TD...)';

  const editFooter = document.createElement('div');
  editFooter.className = 'veu-mermaid-edit-footer';

  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'veu-mermaid-btn veu-mermaid-btn-primary';
  applyBtn.textContent = 'Aplicar Diagrama (Ctrl+Enter)';

  editFooter.appendChild(applyBtn);
  editContainer.appendChild(textareaEl);
  editContainer.appendChild(editFooter);

  dom.appendChild(header);
  dom.appendChild(renderContainer);
  dom.appendChild(editContainer);

  let isEditing = false;
  let renderCounter = 0;

  async function renderDiagram(code: string) {
    const cleanCode = (code || '').trim();
    if (!cleanCode) {
      renderContainer.innerHTML = '<div class="veu-mermaid-empty">Diagrama Mermaid vazio. Clique em Código para editar.</div>';
      return;
    }

    renderCounter++;
    const currentRender = renderCounter;
    const uniqueId = `mermaid-${Date.now()}-${Math.floor(Math.random() * 10000)}`;

    try {
      const mermaid = await getMermaid();
      const { svg } = await mermaid.render(uniqueId, cleanCode);
      if (currentRender === renderCounter) {
        renderContainer.innerHTML = svg;
        const svgEl = renderContainer.querySelector('svg');
        if (svgEl) {
          svgEl.style.maxWidth = '100%';
          svgEl.style.height = 'auto';
          svgEl.style.display = 'block';
          svgEl.style.margin = '0 auto';
        }
      }
    } catch (err: any) {
      // Remove elementos residuais que o Mermaid possa ter deixado no DOM em caso de falha de sintaxe
      document.getElementById(uniqueId)?.remove();
      document.getElementById('d' + uniqueId)?.remove();
      if (currentRender === renderCounter) {
        renderContainer.innerHTML = `
          <div class="veu-mermaid-error">
            <strong>Erro no Diagrama Mermaid:</strong>
            <p>${escapeHtml(String(err?.message || 'Sintaxe inválida'))}</p>
          </div>
        `;
      }
    }
  }

  // Render inicial
  renderDiagram(node.attrs.code);

  function toggleView() {
    isEditing = !isEditing;
    if (isEditing) {
      renderContainer.style.display = 'none';
      editContainer.style.display = 'block';
      toggleBtn.textContent = 'Ver Diagrama';
      textareaEl.value = node.attrs.code || '';
      textareaEl.focus();
    } else {
      editContainer.style.display = 'none';
      renderContainer.style.display = 'block';
      toggleBtn.textContent = 'Código';
      commitEdit();
    }
  }

  function commitEdit() {
    const newCode = textareaEl.value;
    if (newCode !== node.attrs.code && typeof getPos === 'function') {
      const pos = getPos();
      if (typeof pos === 'number') {
        const tr = view.state.tr.setNodeMarkup(pos, undefined, { code: newCode });
        view.dispatch(tr);
      }
    } else {
      renderDiagram(newCode);
    }
  }

  const onToggleClick = (e: MouseEvent) => {
    e.stopPropagation();
    toggleView();
  };

  const onApplyClick = (e: MouseEvent) => {
    e.stopPropagation();
    isEditing = false;
    editContainer.style.display = 'none';
    renderContainer.style.display = 'block';
    toggleBtn.textContent = 'Código';
    commitEdit();
    view.focus();
  };

  const onTextareaKeydown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      isEditing = false;
      editContainer.style.display = 'none';
      renderContainer.style.display = 'block';
      toggleBtn.textContent = 'Código';
      commitEdit();
      view.focus();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      isEditing = false;
      editContainer.style.display = 'none';
      renderContainer.style.display = 'block';
      toggleBtn.textContent = 'Código';
      textareaEl.value = node.attrs.code || '';
      view.focus();
    }
  };

  // Duplo clique na área de renderização entra em modo de edição
  const onRenderDblclick = (e: MouseEvent) => {
    e.stopPropagation();
    if (!isEditing) toggleView();
  };

  toggleBtn.addEventListener('click', onToggleClick);
  applyBtn.addEventListener('click', onApplyClick);
  textareaEl.addEventListener('keydown', onTextareaKeydown);
  renderContainer.addEventListener('dblclick', onRenderDblclick);

  return {
    dom,
    update(updatedNode: ProseMirrorNode) {
      if (updatedNode.type.name !== 'mermaid_block') return false;
      node = updatedNode;
      dom.setAttribute('data-mermaid', node.attrs.code || '');
      textareaEl.value = node.attrs.code || '';
      renderDiagram(node.attrs.code);
      return true;
    },
    destroy() {
      toggleBtn.removeEventListener('click', onToggleClick);
      applyBtn.removeEventListener('click', onApplyClick);
      textareaEl.removeEventListener('keydown', onTextareaKeydown);
      renderContainer.removeEventListener('dblclick', onRenderDblclick);
    }
  };
}
