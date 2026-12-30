<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import { EditorView } from 'prosemirror-view';
  import {
    createEditorState,
    veuMarkdownSerializer,
    handleSmartPaste,
    createImageNodeView
  } from '../editor/proseMirrorSetup';
  import { createMathInlineNodeView, createMathBlockNodeView } from '../editor/mathNodeView';
  import { createMermaidNodeView } from '../editor/mermaidNodeView';
  import FloatingMenu from './FloatingMenu.svelte';
  import SlashMenu from './SlashMenu.svelte';
  import { estimateTokens } from '../utils/aiContext';
  import type { HeadingItem } from '../types';
  import { hasMod } from '../utils/keyboard';

  export let documentId: string;
  export let content: string = '';
  export let isMarkdown: boolean = true;
  export let onChange: (newContent: string, documentId: string) => void;
  export let onHeadingsChange: (headings: HeadingItem[]) => void;
  export let onStatsChange: (stats: { words: number; chars: number; tokens: number; readTime: string }) => void;
  export let onEditorReady: (view: EditorView) => void;
  export let onPasteImage: ((base64: string, documentId: string, view: EditorView) => void) | undefined = undefined;
  export let onOpenWikiLink: ((target: string) => void) | undefined = undefined;
  export let smartPasteSanitizeAi: boolean = true;
  export let typewriterMode: boolean = false;
  export let focusMode: boolean = false;
  export let autoFocus: boolean = true;
  /** O mesmo documento está no outro painel, que precisa receber o texto antes de ganhar o foco. */
  export let flushOnBlur: boolean = false;

  let editorContainer: HTMLDivElement;
  let scrollAreaEl: HTMLDivElement;
  let editorView: EditorView | null = null;
  // Capturado na montagem: ao desmontar, a prop já aponta para o próximo documento
  let mountedDocumentId = documentId;
  let mountedIsMarkdown = isMarkdown;
  // Último texto recebido ou emitido: separa a mudança vinda de fora do eco da própria digitação
  let syncedContent = content;

  // Estados dos menus flutuantes
  let floatingVisible = false;
  let floatingCoords = { top: 0, left: 0 };

  let slashVisible = false;
  let slashTrigger: '#' | '/' = '/';
  let slashCoords = { top: 0, left: 0 };

  function serializePlainText(doc: any): string {
    const lines: string[] = [];
    doc.forEach((node: any) => {
      lines.push(node.textContent);
    });
    return lines.join('\n\n');
  }

  let statsDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  function recalculateDocumentMetrics(view: EditorView) {
    const { state } = view;

    // 1. Extrai Sumário (Headings H1..H6)
    const headings: HeadingItem[] = [];
    state.doc.descendants((node, pos) => {
      if (node.type.name === 'heading') {
        headings.push({
          id: `h-${pos}`,
          text: node.textContent,
          level: node.attrs.level,
          pos
        });
      }
    });
    onHeadingsChange(headings);

    // 2. Estatísticas de Texto (Palavras / Caracteres / Tokens)
    const text = state.doc.textContent;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const chars = text.length;
    const tokens = chars === 0 ? 0 : estimateTokens(text);
    const readMinutes = Math.max(1, Math.ceil(words / 200));
    onStatsChange({
      words,
      chars,
      tokens,
      readTime: `${readMinutes} min de leitura`
    });
  }

  function scheduleMetricsUpdate(view: EditorView) {
    if (statsDebounceTimer) clearTimeout(statsDebounceTimer);
    statsDebounceTimer = setTimeout(() => {
      statsDebounceTimer = null;
      recalculateDocumentMetrics(view);
    }, 200);
  }

  let contentDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingDocChanged = false;

  function scheduleContentChange() {
    pendingDocChanged = true;
    if (contentDebounceTimer) clearTimeout(contentDebounceTimer);
    contentDebounceTimer = setTimeout(() => {
      contentDebounceTimer = null;
      flushPendingChange();
    }, 150);
  }

  export function flushPendingChange(): void {
    if (contentDebounceTimer) {
      clearTimeout(contentDebounceTimer);
      contentDebounceTimer = null;
    }
    if (!pendingDocChanged || !editorView) return;
    pendingDocChanged = false;
    const doc = editorView.state.doc;
    const newContent = mountedIsMarkdown ? veuMarkdownSerializer.serialize(doc) : serializePlainText(doc);
    syncedContent = newContent;
    onChange(newContent, mountedDocumentId);
  }

  /** Mostra o texto vindo de fora trocando só o trecho que mudou, sem desfazer nem emitir `onChange`. */
  function showExternalContent(next: string) {
    if (!editorView || documentId !== mountedDocumentId || next === syncedContent || pendingDocChanged) return;
    syncedContent = next;
    const { doc, tr } = editorView.state;
    const nextDoc = createEditorState(next, handleSelection).doc;
    const from = doc.content.findDiffStart(nextDoc.content);
    const end = doc.content.findDiffEnd(nextDoc.content);
    if (from === null || !end) return;
    const overlap = Math.max(0, from - Math.min(end.a, end.b));
    tr.replace(from, end.a + overlap, nextDoc.slice(from, end.b + overlap));
    if (!tr.doc.eq(nextDoc)) {
      tr.replaceWith(0, tr.doc.content.size, nextDoc.content);
    }
    editorView.dispatch(tr.setMeta('addToHistory', false).setMeta('externalContent', true));
  }

  $: showExternalContent(content);

  function cancelPendingChange() {
    pendingDocChanged = false;
    if (contentDebounceTimer) {
      clearTimeout(contentDebounceTimer);
      contentDebounceTimer = null;
    }
  }

  function handleSelection(view: EditorView) {
    const { state } = view;
    const { from, to, empty } = state.selection;

    // 1. Menu Flutuante ao selecionar texto
    if (!empty && to - from > 1) {
      const start = view.coordsAtPos(from);
      const end = view.coordsAtPos(to);
      floatingCoords = {
        top: start.top,
        left: (start.left + end.left) / 2
      };
      floatingVisible = true;
    } else {
      floatingVisible = false;
    }

    if (typewriterMode) {
      alignTypewriter(view);
    }
  }

  export function alignTypewriter(view?: EditorView) {
    const v = view || editorView;
    if (!typewriterMode || !scrollAreaEl || !v) return;
    try {
      const { from } = v.state.selection;
      const coords = v.coordsAtPos(from);
      const scrollRect = scrollAreaEl.getBoundingClientRect();
      const targetY = scrollRect.top + (scrollRect.height * 0.45);
      const diff = coords.top - targetY;
      if (Math.abs(diff) > 4) {
        scrollAreaEl.scrollBy({ top: diff, behavior: 'smooth' });
      }
    } catch {
      // Ignora caso coordenadas não estejam calculadas
    }
  }

  export function jumpToPos(pos: number) {
    if (!editorView) return;
    const dom = editorView.nodeDOM(pos);
    if (dom instanceof HTMLElement) {
      dom.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  export function setEditorContent(newContent: string) {
    if (!editorView) return;
    cancelPendingChange();
    const newState = createEditorState(newContent, handleSelection, () => focusMode);
    editorView.updateState(newState);
    syncedContent = newContent;
    recalculateDocumentMetrics(editorView);
    onChange(newContent, mountedDocumentId);
  }

  function initEditor() {
    cancelPendingChange();
    if (editorView) {
      editorView.destroy();
    }

    mountedDocumentId = documentId;
    mountedIsMarkdown = isMarkdown;
    syncedContent = content;
    const state = createEditorState(content, handleSelection, () => focusMode);

    editorView = new EditorView(editorContainer, {
      state,
      nodeViews: {
        image: (node) => createImageNodeView(node),
        math_inline: (node, v, getPos) => createMathInlineNodeView(node, v, getPos as any),
        math_block: (node, v, getPos) => createMathBlockNodeView(node, v, getPos as any),
        mermaid_block: (node, v, getPos) => createMermaidNodeView(node, v, getPos as any)
      },
      dispatchTransaction(transaction) {
        const newState = editorView!.state.apply(transaction);
        editorView!.updateState(newState);

        if (typewriterMode) {
          alignTypewriter(editorView!);
        }

        if (transaction.docChanged) {
          // Propaga Markdown de volta de forma debounced (serialização integral fora do keystroke)
          if (!transaction.getMeta('externalContent')) scheduleContentChange();
          scheduleMetricsUpdate(editorView!);
        }
      },
      handleDOMEvents: {
        blur() {
          if (flushOnBlur) flushPendingChange();
          return false;
        }
      },
      handlePaste(view, event) {
        const items = event.clipboardData?.items;
        if (!items) return false;

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          if (item.type.startsWith('image/')) {
            event.preventDefault();
            const blob = item.getAsFile();
            if (!blob) return true;

            const reader = new FileReader();
            reader.onload = (e) => {
              const base64Data = e.target?.result as string;
              if (onPasteImage) {
                onPasteImage(base64Data, mountedDocumentId, view);
              }
            };
            reader.readAsDataURL(blob);
            return true;
          }
        }

        // 2. Smart Paste para estruturas Markdown e texto de IA (AC-ADV-009, AC-ADV-010)
        if (handleSmartPaste(view, event, smartPasteSanitizeAi)) {
          return true;
        }

        return false;
      },
      handleClick(view, pos, event) {
        // Navegação de Wiki-Link com Ctrl + Clique (WIKI-02)
        if (hasMod(event)) {
          const target = event.target as HTMLElement | null;
          const linkEl = target?.closest('a[data-wiki-link]') as HTMLElement | null;
          if (linkEl) {
            const wikiTarget = linkEl.getAttribute('data-wiki-target');
            if (wikiTarget && onOpenWikiLink) {
              event.preventDefault();
              event.stopPropagation();
              onOpenWikiLink(wikiTarget);
              return true;
            }
          }
        }
        return false;
      },
      handleKeyDown(view, event) {
        // Detecta atalho de sugestão '#' ou '/' no início da linha
        if (event.key === '#' || event.key === '/') {
          const { $from } = view.state.selection;
          if ($from.parentOffset === 0) {
            const coords = view.coordsAtPos($from.pos);
            slashTrigger = event.key as '#' | '/';
            slashCoords = { top: coords.top, left: coords.left };
            slashVisible = true;
          }
        } else if (slashVisible && (event.key === 'Escape' || event.key === 'Space')) {
          slashVisible = false;
        }
        return false;
      }
    });

    (window as any).__veuActiveEditorView = editorView;
    onEditorReady(editorView);
    handleSelection(editorView);
    recalculateDocumentMetrics(editorView);
  }

  onMount(() => {
    initEditor();
    if (editorView && autoFocus) {
      setTimeout(() => {
        try { editorView?.focus(); } catch {}
      }, 50);
    }
  });

  export function focus() {
    try {
      editorView?.focus();
    } catch {}
  }

  onDestroy(() => {
    flushPendingChange();
    if (statsDebounceTimer) {
      clearTimeout(statsDebounceTimer);
      statsDebounceTimer = null;
    }
    if (editorView) {
      editorView.destroy();
    }
    if ((window as any).__veuActiveEditorView === editorView) {
      (window as any).__veuActiveEditorView = null;
    }
  });

  // Atualiza decorações de foco e alinhamento de máquina de escrever sem loop reativo
  let prevFocusMode = focusMode;
  $: if (editorView && focusMode !== prevFocusMode) {
    prevFocusMode = focusMode;
    editorView.dispatch(editorView.state.tr);
  }

  let prevTypewriterMode = typewriterMode;
  $: if (editorView && typewriterMode && !prevTypewriterMode) {
    prevTypewriterMode = typewriterMode;
    setTimeout(() => {
      if (editorView) alignTypewriter(editorView);
    }, 50);
  } else if (!typewriterMode && prevTypewriterMode) {
    prevTypewriterMode = typewriterMode;
  }
</script>

<div
  class="editor-scroll-area"
  class:typewriter-active={typewriterMode}
  class:focus-active={focusMode}
  bind:this={scrollAreaEl}
>
  <div class="editor-page" style="max-width: var(--veu-max-width);">
    <div bind:this={editorContainer} class="editor-mount"></div>
  </div>
</div>

<FloatingMenu
  {editorView}
  visible={floatingVisible}
  coords={floatingCoords}
/>

<SlashMenu
  {editorView}
  visible={slashVisible}
  trigger={slashTrigger}
  coords={slashCoords}
  onClose={() => (slashVisible = false)}
/>

<style>
  .editor-scroll-area {
    flex: 1;
    overflow-y: auto;
    background-color: var(--veu-bg-editor);
    display: flex;
    justify-content: center;
    padding: 30px 20px 80px 20px;
  }

  .editor-scroll-area.typewriter-active {
    padding-bottom: 50vh !important;
  }

  :global(.editor-scroll-area.focus-active .ProseMirror > *) {
    opacity: 0.35;
    transition: opacity 0.25s ease;
  }

  :global(.editor-scroll-area.focus-active .ProseMirror > *.is-focused-block),
  :global(.editor-scroll-area.focus-active .ProseMirror > *:focus-within) {
    opacity: 1 !important;
  }

  :global(.editor-scroll-area.focus-active .ProseMirror > *:hover) {
    opacity: 0.85;
  }

  .editor-page {
    width: 100%;
    min-height: 100%;
  }

  .editor-mount {
    min-height: 500px;
  }

  :global(.veu-wiki-link) {
    color: var(--veu-h2-color, #89b4fa) !important;
    text-decoration: underline !important;
    text-decoration-style: dashed !important;
    text-decoration-color: rgba(137, 180, 250, 0.45) !important;
    font-weight: 500;
    cursor: pointer;
    border-radius: 3px;
    padding: 1px 3px;
    transition: all 0.15s ease;
  }

  :global(.veu-wiki-link:hover) {
    color: var(--veu-h1-color, #cba6f7) !important;
    text-decoration-style: solid !important;
    background-color: rgba(203, 166, 247, 0.14);
  }
</style>

