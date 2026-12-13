import { Schema, Slice, DOMSerializer, Node as ProseMirrorNode, type DOMOutputSpec, type NodeSpec } from 'prosemirror-model';
import { defaultMarkdownParser, defaultMarkdownSerializer, MarkdownParser, MarkdownSerializer } from 'prosemirror-markdown';
import { schema as baseSchema } from 'prosemirror-schema-basic';
import { convertFileSrc } from '@tauri-apps/api/core';
import { addListNodes, splitListItem, liftListItem, sinkListItem } from 'prosemirror-schema-list';
import {
  tableNodes,
  tableEditing,
  columnResizing,
  goToNextCell,
  addRowAfter,
  addColumnAfter,
  deleteRow,
  deleteColumn,
  deleteTable,
  isInTable
} from 'prosemirror-tables';
import { EditorState, Plugin, PluginKey } from 'prosemirror-state';
import { EditorView, Decoration, DecorationSet } from 'prosemirror-view';
import { history, undo, redo } from 'prosemirror-history';
import { Transform } from 'prosemirror-transform';
import { keymap } from 'prosemirror-keymap';
import { baseKeymap, toggleMark } from 'prosemirror-commands';
import { inputRules, wrappingInputRule, textblockTypeInputRule, InputRule } from 'prosemirror-inputrules';
import { acceptNodeViewUpdate } from './nodeViewBase';

// Wiki-link e math-inline definidos uma única vez; input rules e conversores
// derivam flags/âncoras desta fonte via `new RegExp(source, flags)`.
const WIKI_LINK_RE = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/;
const MATH_INLINE_CORE_RE = /(?<!\$)\$(?!\$)([^\n$]+?)(?<!\$)/;

// 1. Estendendo o Schema com Tabelas, Listas, Fórmulas Matemáticas e Marcas
const mathNodes: Record<string, NodeSpec> = {
  math_inline: {
    group: 'inline',
    inline: true,
    atom: true,
    attrs: { latex: { default: '' } },
    parseDOM: [
      {
        tag: 'span[data-latex]',
        getAttrs: (dom: HTMLElement) => ({ latex: dom.getAttribute('data-latex') || '' })
      }
    ],
    toDOM: (node: ProseMirrorNode): DOMOutputSpec => [
      'span',
      { class: 'veu-math-node veu-math-inline', 'data-latex': node.attrs.latex },
      node.attrs.latex
    ]
  },
  math_block: {
    group: 'block',
    atom: true,
    attrs: { latex: { default: '' } },
    parseDOM: [
      {
        tag: 'div[data-latex]',
        getAttrs: (dom: HTMLElement) => ({ latex: dom.getAttribute('data-latex') || '' })
      }
    ],
    toDOM: (node: ProseMirrorNode): DOMOutputSpec => [
      'div',
      { class: 'veu-math-node veu-math-block', 'data-latex': node.attrs.latex },
      node.attrs.latex
    ]
  },
  mermaid_block: {
    group: 'block',
    atom: true,
    attrs: { code: { default: '' } },
    parseDOM: [
      {
        tag: 'div[data-mermaid]',
        getAttrs: (dom: HTMLElement) => ({ code: dom.getAttribute('data-mermaid') || '' })
      }
    ],
    toDOM: (node: ProseMirrorNode): DOMOutputSpec => [
      'div',
      { class: 'veu-mermaid-container', 'data-mermaid': node.attrs.code },
      node.attrs.code
    ]
  }
};

const baseNodes = addListNodes(baseSchema.spec.nodes, 'paragraph block*', 'block');
const allNodes = baseNodes
  .append(
    tableNodes({
      tableGroup: 'block',
      cellContent: 'inline*',
      cellAttributes: {}
    })
  )
  .append(mathNodes);

export const veuSchema = new Schema({
  nodes: allNodes,
  marks: baseSchema.spec.marks.append({
    strikethrough: {
      parseDOM: [{ tag: 's' }, { tag: 'del' }, { style: 'text-decoration=line-through' }],
      toDOM: () => ['s', 0]
    },
    underline: {
      parseDOM: [{ tag: 'u' }, { style: 'text-decoration=underline' }],
      toDOM: () => ['u', 0]
    },
    highlight: {
      parseDOM: [{ tag: 'mark' }],
      toDOM: () => ['mark', 0]
    },
    wiki_link: {
      attrs: {
        target: {},
        alias: { default: null }
      },
      inclusive: false,
      parseDOM: [
        {
          tag: 'a[data-wiki-link]',
          getAttrs(dom: HTMLElement) {
            return {
              target: dom.getAttribute('data-wiki-target') || '',
              alias: dom.getAttribute('data-wiki-alias') || null
            };
          }
        }
      ],
      toDOM(node) {
        return [
          'a',
          {
            class: 'veu-wiki-link',
            'data-wiki-link': 'true',
            'data-wiki-target': node.attrs.target,
            'data-wiki-alias': node.attrs.alias || '',
            href: `#wiki:${encodeURIComponent(node.attrs.target)}`,
            title: `Wiki-Link: [[${node.attrs.target}]] (Ctrl + Clique para abrir)`
          },
          0
        ];
      }
    }
  })
});

// 2. Parser Markdown GFM completo (reconhece tabelas e strikethrough)
const tokenizer = defaultMarkdownParser.tokenizer;
tokenizer.enable(['table', 'strikethrough']);

export const veuMarkdownParser = new MarkdownParser(veuSchema, tokenizer, {
  ...defaultMarkdownParser.tokens,
  s: { mark: 'strikethrough' },
  table: { block: 'table' },
  thead: { ignore: true },
  tbody: { ignore: true },
  tr: { block: 'table_row' },
  th: { block: 'table_header' },
  td: { block: 'table_cell' }
});

function renderTableCellContent(state: any, node: any) {
  state.write(' ');
  state.renderInline(node);
  state.write(' ');
}

// 3. Serializador Markdown customizado (Gera Markdown puro .md no disco com tabelas GFM)
export const veuMarkdownSerializer = new MarkdownSerializer(
  {
    ...defaultMarkdownSerializer.nodes,
    table(state, node) {
      state.renderContent(node);
      state.closeBlock(node);
    },
    table_row(state, node) {
      state.write('|');
      let isHeader = false;
      node.forEach((cell, _, i) => {
        if (cell.type.name === 'table_header') {
          isHeader = true;
        }
        state.render(cell, node, i);
        state.write('|');
      });
      state.write('\n');
      if (isHeader) {
        state.write('|');
        node.forEach(() => {
          state.write(' --- |');
        });
        state.write('\n');
      }
    },
    table_cell: renderTableCellContent,
    table_header: renderTableCellContent,
    image(state, node) {
      const src = node.attrs.src || '';
      state.write(
        "![" +
          state.esc(node.attrs.alt || "") +
          "](" +
          state.esc(src) +
          ")"
      );
    },
    math_inline(state, node) {
      state.write(`$${node.attrs.latex}$`);
    },
    math_block(state, node) {
      state.write(`$$\n${node.attrs.latex}\n$$\n\n`);
      state.closeBlock(node);
    },
    mermaid_block(state, node) {
      state.write("```mermaid\n" + (node.attrs.code || '') + "\n```\n\n");
      state.closeBlock(node);
    }
  },
  {
    ...defaultMarkdownSerializer.marks,
    strikethrough: { open: '~~', close: '~~', mixable: true, expelEnclosingWhitespace: true },
    underline: { open: '<u>', close: '</u>', mixable: true, expelEnclosingWhitespace: true },
    highlight: { open: '==', close: '==', mixable: true, expelEnclosingWhitespace: true },
    wiki_link: {
      open(_state, mark) {
        return mark.attrs.alias && mark.attrs.alias !== mark.attrs.target
          ? `[[${mark.attrs.target}|`
          : '[[';
      },
      close(_state, _mark) {
        return ']]';
      }
    }
  }
);

let activeDocumentDir: string = '';

export function setActiveDocumentDir(dir: string) {
  activeDocumentDir = dir;
}

export function resolveImageSrc(src: string, docDir = activeDocumentDir): string {
  if (!src) return '';
  if (
    src.startsWith('data:') ||
    src.startsWith('http://') ||
    src.startsWith('https://') ||
    src.startsWith('blob:') ||
    src.startsWith('asset:')
  ) {
    return src;
  }
  if (docDir) {
    const cleanSrc = src.replace(/^\.\//, '');
    const sep = docDir.includes('/') ? '/' : '\\';
    const absolutePath = `${docDir}${sep}${cleanSrc}`;
    try {
      return convertFileSrc(absolutePath);
    } catch {
      return src;
    }
  }
  return src;
}

export function createImageNodeView(node: ProseMirrorNode) {
  const dom = document.createElement('img');
  const rawSrc = node.attrs.src || '';
  let currentSrc = rawSrc;
  dom.src = resolveImageSrc(rawSrc);
  if (node.attrs.alt) dom.alt = node.attrs.alt;
  if (node.attrs.title) dom.title = node.attrs.title;
  dom.className = 'veu-editor-image';

  return {
    dom,
    update(updatedNode: ProseMirrorNode) {
      if (!acceptNodeViewUpdate(updatedNode, 'image')) return false;
      const newSrc = updatedNode.attrs.src || '';
      if (newSrc !== currentSrc) {
        currentSrc = newSrc;
        dom.src = resolveImageSrc(newSrc);
      }
      const newAlt = updatedNode.attrs.alt || '';
      if (newAlt) dom.alt = newAlt;
      else dom.removeAttribute('alt');
      const newTitle = updatedNode.attrs.title || '';
      if (newTitle) dom.title = newTitle;
      else dom.removeAttribute('title');
      return true;
    }
  };
}

// 4. Regras de Entrada Inteligentes (Digitar # cria H1 na hora sem mostrar a tag)
export function buildInputRules(schema: Schema) {
  const rules = [];

  // Títulos H1-H6 ao digitar "# " até "###### "
  for (let level = 1; level <= 6; level++) {
    rules.push(
      textblockTypeInputRule(
        new RegExp(`^(#{${level}})\\s$`),
        schema.nodes.heading,
        () => ({ level })
      )
    );
  }

  // Citação ao digitar "> "
  if (schema.nodes.blockquote) {
    rules.push(wrappingInputRule(/^\s*>\s$/, schema.nodes.blockquote));
  }

  // Lista com marcadores ao digitar "- " ou "* "
  if (schema.nodes.bullet_list) {
    rules.push(wrappingInputRule(/^\s*([-*])\s$/, schema.nodes.bullet_list));
  }

  // Lista ordenada ao digitar "1. "
  if (schema.nodes.ordered_list) {
    rules.push(
      wrappingInputRule(
        /^(\d+)\.\s$/,
        schema.nodes.ordered_list,
        (match) => ({ order: +match[1] }),
        (match, node) => node.childCount + node.attrs.order === +match[1]
      )
    );
  }

  // Bloco de código ao digitar "``` "
  if (schema.nodes.code_block) {
    rules.push(textblockTypeInputRule(/^```$/, schema.nodes.code_block));
  }

  // Wiki-Link ao digitar "[[nota]]" ou "[[nota|alias]]" (WIKI-01)
  if (schema.marks.wiki_link) {
    const wikiRule = new InputRule(new RegExp(WIKI_LINK_RE.source + '$'), (state, match, start, end) => {
      const rawTarget = match[1]?.trim();
      if (!rawTarget) return null;
      const rawAlias = match[2]?.trim() || null;
      const displayText = rawAlias || rawTarget;
      const markType = schema.marks.wiki_link;
      if (!markType) return null;

      return state.tr.replaceWith(
        start,
        end,
        schema.text(displayText, [markType.create({ target: rawTarget, alias: rawAlias })])
      );
    });
    rules.push(wikiRule);
  }

  // Fórmula matemática inline ao digitar $latex$ (MATH-01)
  if (schema.nodes.math_inline) {
    const mathRule = new InputRule(new RegExp(MATH_INLINE_CORE_RE.source + '\\$$'), (state, match, start, end) => {
      const latex = match[1]?.trim();
      if (!latex) return null;
      return state.tr.replaceWith(start, end, schema.nodes.math_inline.create({ latex }));
    });
    rules.push(mathRule);
  }

  return inputRules({ rules });
}

// 5. Plugin de Notificação de Seleção (Para Barra Flutuante e Barra de Status)
export const selectionPluginKey = new PluginKey('veuSelectionPlugin');

export function createSelectionPlugin(onSelectionChange: (view: EditorView) => void) {
  return new Plugin({
    key: selectionPluginKey,
    view() {
      return {
        update(view, prevState) {
          if (!prevState || !prevState.selection.eq(view.state.selection) || prevState.doc !== view.state.doc) {
            onSelectionChange(view);
          }
        }
      };
    }
  });
}

// 6. Plugin de Checklists Interativas (renderiza checkbox clicável no estilo Word sem perder sintaxe GFM)
export const taskListPluginKey = new PluginKey('veuTaskList');

function buildTaskDecorations(doc: ProseMirrorNode, schema: Schema): DecorationSet {
  const decos: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (node.isText && node.text) {
      const match = node.text.match(/^\[([ xX])\] /);
      if (match) {
        const checked = match[1].toLowerCase() === 'x';
        const widget = document.createElement('input');
        widget.type = 'checkbox';
        widget.checked = checked;
        widget.className = 'veu-task-checkbox';
        widget.onmousedown = (e) => e.preventDefault();
        widget.onclick = (e) => {
          e.preventDefault();
          e.stopPropagation();
          const view = (window as any).__veuActiveEditorView as EditorView | undefined;
          if (view) {
            const newChar = checked ? ' ' : 'x';
            const tr = view.state.tr.replaceWith(
              pos,
              pos + 4,
              schema.text(`[${newChar}] `)
            );
            view.dispatch(tr);
          }
        };

        decos.push(
          Decoration.widget(pos, widget, { side: -1 }),
          Decoration.inline(pos, pos + 4, {
            class: 'veu-hidden-task-syntax'
          })
        );
      }
    }
  });
  return DecorationSet.create(doc, decos);
}

// Rebuild only when the edit can affect a `^\[([ xX])\] ` match at a text-node
// start: any bracket within the changed range ± context, covering bracket edits,
// checked-char flips and node splits/joins that move a pattern to a node start.
function taskEditTouchesCheckboxSyntax(
  tr: Transform,
  oldDoc: ProseMirrorNode,
  newDoc: ProseMirrorNode
): boolean {
  let touched = false;
  for (const map of tr.mapping.maps) {
    map.forEach((oldStart, oldEnd, newStart, newEnd) => {
      if (touched) return;
      const oldWindow = oldDoc.textBetween(
        Math.max(0, oldStart - 8),
        Math.min(oldDoc.content.size, oldEnd + 8)
      );
      const newWindow = newDoc.textBetween(
        Math.max(0, newStart - 8),
        Math.min(newDoc.content.size, newEnd + 8)
      );
      if (/[\[\]]/.test(oldWindow) || /[\[\]]/.test(newWindow)) touched = true;
    });
  }
  return touched;
}

export const taskListPlugin = new Plugin({
  key: taskListPluginKey,
  state: {
    init: (_config, state) => buildTaskDecorations(state.doc, state.schema),
    apply: (tr, decos: DecorationSet, oldState, newState) => {
      if (!tr.docChanged) return decos;
      if (taskEditTouchesCheckboxSyntax(tr, oldState.doc, newState.doc)) {
        return buildTaskDecorations(tr.doc, newState.schema);
      }
      return decos.map(tr.mapping, tr.doc);
    }
  },
  props: {
    decorations(state) {
      return taskListPluginKey.getState(state);
    }
  }
});

// Exporta comandos de tabela para a barra superior e menus
export { addRowAfter, addColumnAfter, deleteRow, deleteColumn, deleteTable, isInTable };

// Converte strings [[alvo]] e [[alvo|alias]] em marcas wiki_link no documento inicial em passada única O(N)
export function convertWikiLinksInDoc(initialDoc: ProseMirrorNode, schema: Schema): ProseMirrorNode {
  const markType = schema.marks.wiki_link;
  if (!markType) return initialDoc;

  const replacements: DocReplacement[] = [];
  const regex = new RegExp(WIKI_LINK_RE.source, 'g');

  initialDoc.descendants((node, pos) => {
    if (node.isText && node.text) {
      if (node.marks.some((m) => m.type === markType)) return;
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(node.text)) !== null) {
        const rawTarget = match[1]?.trim();
        const rawAlias = match[2]?.trim() || null;
        const matchStart = pos + match.index;
        const matchEnd = matchStart + match[0].length;
        const text = rawAlias || rawTarget;
        replacements.push({
          pos: matchStart,
          end: matchEnd,
          node: schema.text(text, [markType.create({ target: rawTarget, alias: rawAlias })])
        });
      }
    }
  });

  return applyReplacementsInReverse(initialDoc, replacements);
}

// Converte strings $latex$ e $$latex$$ em nós math_inline e math_block no documento inicial em passada única O(N)
export function convertMathInDoc(initialDoc: ProseMirrorNode, schema: Schema): ProseMirrorNode {
  const inlineType = schema.nodes.math_inline;
  const blockType = schema.nodes.math_block;
  if (!inlineType && !blockType) return initialDoc;

  const replacements: DocReplacement[] = [];
  const inlineRegex = new RegExp(MATH_INLINE_CORE_RE.source + '\\$(?!\\$)', 'g');

  initialDoc.descendants((node, pos) => {
    if (blockType && node.isTextblock && node.type.name === 'paragraph') {
      const text = node.textContent.trim();
      if (text.startsWith('$$') && text.endsWith('$$') && text.length >= 4) {
        const latex = text.slice(2, -2).trim();
        replacements.push({
          pos,
          end: pos + node.nodeSize,
          node: blockType.create({ latex })
        });
        return false;
      }
    }

    if (inlineType && node.isText && node.text) {
      inlineRegex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = inlineRegex.exec(node.text)) !== null) {
        const latex = match[1].trim();
        const start = pos + match.index;
        const end = start + match[0].length;
        replacements.push({
          pos: start,
          end,
          node: inlineType.create({ latex })
        });
      }
    }
  });

  return applyReplacementsInReverse(initialDoc, replacements);
}

// Converte blocos de código com linguagem mermaid em nós mermaid_block no documento inicial em passada única O(N)
export function convertMermaidInDoc(initialDoc: ProseMirrorNode, schema: Schema): ProseMirrorNode {
  const mermaidType = schema.nodes.mermaid_block;
  if (!mermaidType) return initialDoc;

  const replacements: DocReplacement[] = [];

  initialDoc.descendants((node, pos) => {
    if (node.type.name === 'code_block') {
      const params = (node.attrs.params || '').trim().toLowerCase();
      const text = node.textContent;
      if (params === 'mermaid' || text.startsWith('flowchart ') || text.startsWith('graph ') || text.startsWith('sequenceDiagram')) {
        replacements.push({
          pos,
          end: pos + node.nodeSize,
          node: mermaidType.create({ code: text })
        });
        return false;
      }
    }
  });

  return applyReplacementsInReverse(initialDoc, replacements);
}

interface DocReplacement {
  pos: number;
  end: number;
  node: ProseMirrorNode;
}

// Coleta única + aplicação reversa: substituições aplicadas de trás para frente
// preservam as posições coletadas na passada O(N).
function applyReplacementsInReverse(
  initialDoc: ProseMirrorNode,
  replacements: DocReplacement[]
): ProseMirrorNode {
  if (replacements.length === 0) return initialDoc;

  const tr = new Transform(initialDoc);
  for (let i = replacements.length - 1; i >= 0; i--) {
    const r = replacements[i];
    tr.replaceWith(r.pos, r.end, r.node);
  }
  return tr.doc;
}

// 7. Plugin de Foco em Parágrafo Ativo (Focus Mode)
export const focusPluginKey = new PluginKey('focusPlugin');

export function createFocusPlugin(isFocusActive?: () => boolean) {
  return new Plugin({
    key: focusPluginKey,
    props: {
      decorations(state) {
        if (!isFocusActive || !isFocusActive()) return DecorationSet.empty;
        const { $from } = state.selection;
        const decos: Decoration[] = [];
        state.doc.forEach((node, offset) => {
          const from = offset;
          const to = offset + node.nodeSize;
          if ($from.pos >= from && $from.pos <= to) {
            decos.push(Decoration.node(from, to, { class: 'is-focused-block' }));
          }
        });
        return DecorationSet.create(state.doc, decos);
      }
    }
  });
}

// 8. Inicializador do Editor
export function createEditorState(
  initialMarkdown: string,
  onSelectionChange: (view: EditorView) => void,
  isFocusActive?: () => boolean
): EditorState {
  let doc;
  try {
    doc = veuMarkdownParser.parse(initialMarkdown) || veuSchema.node('doc', null, [veuSchema.node('paragraph')]);
    doc = convertWikiLinksInDoc(doc, veuSchema);
    doc = convertMathInDoc(doc, veuSchema);
    doc = convertMermaidInDoc(doc, veuSchema);
  } catch (e) {
    console.error('Erro ao converter markdown:', e);
    doc = veuSchema.node('doc', null, [veuSchema.node('paragraph')]);
  }

  const customKeymap = {
    'Mod-z': undo,
    'Mod-y': redo,
    'Shift-Mod-z': redo,
    'Mod-b': toggleMark(veuSchema.marks.strong),
    'Mod-i': toggleMark(veuSchema.marks.em),
    'Mod-`': toggleMark(veuSchema.marks.code),
    'Enter': splitListItem(veuSchema.nodes.list_item),
    'Tab': (state: EditorState, dispatch?: any) => {
      if (goToNextCell(1)(state, dispatch)) return true;
      if (isInTable(state) && addRowAfter(state, dispatch)) {
        goToNextCell(1)(state, dispatch);
        return true;
      }
      if (sinkListItem(veuSchema.nodes.list_item)(state, dispatch)) return true;
      return false;
    },
    'Shift-Tab': (state: EditorState, dispatch?: any) => {
      if (goToNextCell(-1)(state, dispatch)) return true;
      if (liftListItem(veuSchema.nodes.list_item)(state, dispatch)) return true;
      return false;
    }
  };

  return EditorState.create({
    schema: veuSchema,
    doc,
    plugins: [
      history(),
      tableEditing(),
      columnResizing(),
      keymap(customKeymap),
      keymap(baseKeymap),
      buildInputRules(veuSchema),
      createSelectionPlugin(onSelectionChange),
      taskListPlugin,
      createFocusPlugin(isFocusActive)
    ]
  });
}

// 8. Smart Paste de IA (AC-ADV-009, AC-ADV-010)
export function sanitizeAiGreetings(text: string): string {
  const greetingPatterns = [
    /^(Com certeza|Claro|Certamente|Com prazer|Sem problemas)[!.,]?\s*(aqui está|segue|veja|aqui estão)?.*?:?\s*\n+/i,
    /^(Aqui está|Aqui estão|Segue|Seguem|Veja abaixo|Abaixo está)[!.,]?\s*(o resumo|o texto|o código|a lista|a tabela|o conteúdo|a versão formatada)?.*?:?\s*\n+/i,
    /^(Sure|Certainly|Of course|Here is|Here are|Here's)[!.,]?\s*(the summary|the text|the code|the content)?.*?:?\s*\n+/i,
    /^(Hello|Hi|Olá|Oi)[!.,]?\s*(Aqui está|Here is)?.*?:?\s*\n+/i
  ];

  const closingPatterns = [
    /\n+\s*(Espero que (isso|esta resposta) ajude|Espero ter ajudado|Qualquer dúvida (estou à disposição|é só falar)|Se precisar de mais alguma coisa).*$/i,
    /\n+\s*(Hope this helps|Let me know if you need anything else|Feel free to ask).*$/i
  ];

  let cleaned = text;
  for (const pattern of greetingPatterns) {
    cleaned = cleaned.replace(pattern, '');
  }
  for (const pattern of closingPatterns) {
    cleaned = cleaned.replace(pattern, '');
  }
  return cleaned.trim();
}

export function handleSmartPaste(
  view: EditorView,
  event: ClipboardEvent,
  sanitizeAi: boolean = true
): boolean {
  const clipboardData = event.clipboardData;
  if (!clipboardData) return false;

  // Imagens são tratadas antes pelo Editor (scan único); aqui só chega texto.
  let text = clipboardData.getData('text/plain') || '';
  if (!text || text.trim().length === 0) return false;

  if (sanitizeAi) {
    text = sanitizeAiGreetings(text);
  }

  // Detecta estruturas Markdown ricas (tabelas, blocos de código, títulos, listas, checklists e marcas inline)
  const hasMarkdownStructures =
    /(?:^|\n)(?:#{1,6}\s|>\s|[-*+]\s|\|\s*.+?\s*\||```|\[[ xX]\]|\d+\.\s)/.test(text) ||
    /(\*\*|__)[^\s].+?\1/.test(text) ||
    /(?:^|[^\w*])\*[^*\s][^*\n]*?\*(?!\*)/.test(text) ||
    /(?:^|[^\w_])_[^_\s][^_\n]*?_(?!_)/.test(text) ||
    /~~[^\s].+?~~/.test(text) ||
    /`[^`\n]+`/.test(text) ||
    /\[.+?\]\(.+?\)/.test(text) ||
    /\[\[[^\]]+\]\]/.test(text);

  if (hasMarkdownStructures) {
    try {
      const parsedDoc = veuMarkdownParser.parse(text);
      if (parsedDoc && parsedDoc.content.size > 0) {
        const convertedDoc = convertWikiLinksInDoc(parsedDoc, veuSchema);
        event.preventDefault();
        const { state, dispatch } = view;
        const slice = new Slice(convertedDoc.content, 0, 0);
        const tr = state.tr.replaceSelection(slice);
        dispatch(tr.scrollIntoView());
        return true;
      }
    } catch {
      // Deixa o comportamento nativo assumir caso o parser falhe
    }
  }

  return false;
}

// 9. Exportação Fiel: Serialização HTML e Cópia Formatada (AC-ADV-017, AC-ADV-018)
export function serializeDocToHtml(doc: ProseMirrorNode): string {
  const serializer = DOMSerializer.fromSchema(veuSchema);
  const container = document.createElement('div');
  container.appendChild(serializer.serializeFragment(doc.content));
  return container.innerHTML;
}

export async function copyFormattedHtml(html: string, plainText: string): Promise<boolean> {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try {
      const htmlBlob = new Blob([html], { type: 'text/html' });
      const textBlob = new Blob([plainText], { type: 'text/plain' });
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': htmlBlob,
          'text/plain': textBlob
        })
      ]);
      return true;
    } catch {
      // Fallback para clipboard.writeText caso a API de ClipboardItem seja restrita
    }
  }

  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(plainText);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
