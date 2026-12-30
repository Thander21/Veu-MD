<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import type { EditorView } from '@codemirror/view';
  import { Copy, Check, Sparkles, FileCode2, Eye } from 'lucide-svelte';
  import { formatDocument } from '../utils/codeFormatter';
  import { getTheme } from '../theme/themeStore';

  export let documentId: string;
  export let content: string = '';
  export let fileName: string = '';
  export let filePath: string = '';
  export let onContentChange: ((newContent: string, documentId: string) => void) | undefined = undefined;

  let containerEl: HTMLDivElement;
  let view: EditorView | null = null;
  const mountedDocumentId = documentId;
  let copied = false;
  let copyTimeout: ReturnType<typeof setTimeout> | null = null;
  let isVisualFormatted = false;
  let rawOriginalContent = '';
  let ignoreProgrammaticUpdate = false;
  let docLines = 0;
  let isDestroyed = false;
  let initSeq = 0;

  let cmCorePromise: Promise<{
    EditorView: typeof import('@codemirror/view').EditorView;
    lineNumbers: typeof import('@codemirror/view').lineNumbers;
    highlightActiveLineGutter: typeof import('@codemirror/view').highlightActiveLineGutter;
    EditorState: typeof import('@codemirror/state').EditorState;
    syntaxHighlighting: typeof import('@codemirror/language').syntaxHighlighting;
    foldGutter: typeof import('@codemirror/language').foldGutter;
    defaultHighlightStyle: typeof import('@codemirror/language').defaultHighlightStyle;
    oneDark: typeof import('@codemirror/theme-one-dark').oneDark;
    oneDarkHighlightStyle: typeof import('@codemirror/theme-one-dark').oneDarkHighlightStyle;
  }> | null = null;

  function loadCodeMirrorCore() {
    if (!cmCorePromise) {
      cmCorePromise = Promise.all([
        import('@codemirror/view'),
        import('@codemirror/state'),
        import('@codemirror/language'),
        import('@codemirror/theme-one-dark')
      ]).then(([cmView, cmState, cmLang, cmTheme]) => ({
        EditorView: cmView.EditorView,
        lineNumbers: cmView.lineNumbers,
        highlightActiveLineGutter: cmView.highlightActiveLineGutter,
        EditorState: cmState.EditorState,
        syntaxHighlighting: cmLang.syntaxHighlighting,
        foldGutter: cmLang.foldGutter,
        defaultHighlightStyle: cmLang.defaultHighlightStyle,
        oneDark: cmTheme.oneDark,
        oneDarkHighlightStyle: cmTheme.oneDarkHighlightStyle
      }));
    }
    return cmCorePromise;
  }

  function isLikelyMinified(text: string, name: string): boolean {
    if (!text || text.length <= 120 || text.length >= 500_000) return false;
    const ext = name.includes('.') ? (name.split('.').pop() || '').toLowerCase() : '';
    if (!['json', 'jsonc', 'html', 'htm'].includes(ext)) return false;
    return text.split('\n').length <= 3;
  }

  function resolveInitialDisplayContent(raw: string, name: string): string {
    rawOriginalContent = raw || '';
    if (isLikelyMinified(rawOriginalContent, name)) {
      const res = formatDocument(rawOriginalContent, name);
      if (res.success && res.formattedText && res.formattedText !== rawOriginalContent) {
        isVisualFormatted = true;
        return res.formattedText;
      }
    }
    isVisualFormatted = false;
    return rawOriginalContent;
  }

  async function getLanguageExtension(name: string) {
    const ext = name.includes('.') ? (name.split('.').pop() || '').toLowerCase() : '';
    switch (ext) {
      case 'json':
      case 'jsonc': {
        const { json } = await import('@codemirror/lang-json');
        return json();
      }
      case 'html':
      case 'htm': {
        const { html } = await import('@codemirror/lang-html');
        return html();
      }
      case 'js':
      case 'mjs':
      case 'cjs':
      case 'jsx': {
        const { javascript } = await import('@codemirror/lang-javascript');
        return javascript({ jsx: true });
      }
      case 'ts':
      case 'mts':
      case 'cts':
      case 'tsx': {
        const { javascript } = await import('@codemirror/lang-javascript');
        return javascript({ typescript: true, jsx: true });
      }
      case 'css':
      case 'scss':
      case 'less': {
        const { css } = await import('@codemirror/lang-css');
        return css();
      }
      case 'rs': {
        const { rust } = await import('@codemirror/lang-rust');
        return rust();
      }
      case 'py':
      case 'pyw': {
        const { python } = await import('@codemirror/lang-python');
        return python();
      }
      case 'yaml':
      case 'yml': {
        const { yaml } = await import('@codemirror/lang-yaml');
        return yaml();
      }
      default:
        return [];
    }
  }

  function getLanguageLabel(name: string): string {
    const ext = name.includes('.') ? (name.split('.').pop() || '').toLowerCase() : '';
    const map: Record<string, string> = {
      json: 'JSON',
      jsonc: 'JSON with Comments',
      html: 'HTML',
      htm: 'HTML',
      js: 'JavaScript',
      jsx: 'JavaScript (JSX)',
      mjs: 'JavaScript Module',
      ts: 'TypeScript',
      tsx: 'TypeScript (TSX)',
      css: 'CSS',
      scss: 'SCSS',
      less: 'LESS',
      rs: 'Rust',
      toml: 'TOML',
      yaml: 'YAML',
      yml: 'YAML',
      sql: 'SQL',
      py: 'Python',
      sh: 'Shell Script',
      ps1: 'PowerShell'
    };
    return map[ext] || (ext ? ext.toUpperCase() : 'Código Puro');
  }

  async function initEditor() {
    if (!containerEl || isDestroyed) return;
    const seq = ++initSeq;

    const [cm, langExt] = await Promise.all([
      loadCodeMirrorCore(),
      getLanguageExtension(fileName)
    ]);

    if (isDestroyed || !containerEl || seq !== initSeq) return;

    if (view) {
      view.destroy();
      view = null;
    }

    const veuCodeTheme = cm.EditorView.theme({
      '&': {
        height: '100%',
        fontSize: '13.5px',
        fontFamily: "ui-monospace, 'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace",
        backgroundColor: 'var(--veu-bg-editor, #1e1e2e) !important',
        color: 'var(--veu-text-color, #cdd6f4)'
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: 'inherit',
        lineHeight: '1.6'
      },
      '.cm-content': {
        padding: '16px 0',
        caretColor: 'var(--veu-h1-color, #cba6f7)'
      },
      '.cm-gutters': {
        backgroundColor: 'var(--veu-bg-sidebar, #181825)',
        color: 'var(--veu-text-muted, #6c7086)',
        borderRight: '1px solid var(--veu-border-color, rgba(255, 255, 255, 0.08))',
        paddingRight: '6px'
      },
      '.cm-activeLineGutter': {
        backgroundColor: 'rgba(203, 166, 247, 0.12)',
        color: 'var(--veu-h1-color, #cba6f7)'
      },
      '.cm-activeLine': {
        backgroundColor: 'rgba(255, 255, 255, 0.03)'
      },
      '.cm-selectionBackground, ::selection': {
        backgroundColor: 'rgba(203, 166, 247, 0.25) !important'
      }
    });

    const activeTheme = getTheme();
    const isDarkTheme = activeTheme?.isDark ?? true;
    const initialDoc = resolveInitialDisplayContent(content || '', fileName);

    const themeExtensions = isDarkTheme
      ? [cm.oneDark, cm.syntaxHighlighting(cm.oneDarkHighlightStyle, { fallback: true })]
      : [cm.syntaxHighlighting(cm.defaultHighlightStyle, { fallback: true })];

    const state = cm.EditorState.create({
      doc: initialDoc,
      extensions: [
        cm.lineNumbers(),
        cm.highlightActiveLineGutter(),
        cm.foldGutter(),
        veuCodeTheme,
        ...themeExtensions,
        langExt,
        cm.EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            docLines = update.state.doc.lines;
            if (!ignoreProgrammaticUpdate) {
              const val = update.state.doc.toString();
              rawOriginalContent = val;
              content = val;
              isVisualFormatted = false;
              if (onContentChange) {
                onContentChange(val, mountedDocumentId);
              }
            }
          }
        }),
        cm.EditorView.lineWrapping
      ]
    });

    view = new cm.EditorView({
      state,
      parent: containerEl
    });
    docLines = view.state.doc.lines;

    setTimeout(() => {
      try {
        view?.focus();
      } catch {}
    }, 50);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(content);
      copied = true;
      if (copyTimeout) clearTimeout(copyTimeout);
      copyTimeout = setTimeout(() => {
        copied = false;
      }, 2000);
    } catch (e) {
      console.error('Erro ao copiar código:', e);
    }
  }

  function toggleVisualFormat() {
    if (!view || !rawOriginalContent) return;
    ignoreProgrammaticUpdate = true;
    try {
      if (isVisualFormatted) {
        isVisualFormatted = false;
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: rawOriginalContent }
        });
      } else {
        const res = formatDocument(rawOriginalContent, fileName);
        if (res.success && res.formattedText) {
          isVisualFormatted = true;
          view.dispatch({
            changes: { from: 0, to: view.state.doc.length, insert: res.formattedText }
          });
        }
      }
    } finally {
      ignoreProgrammaticUpdate = false;
    }
  }

  function handleAutoFormat() {
    const res = formatDocument(content, fileName);
    if (res.success && res.formattedText && res.formattedText !== content) {
      content = res.formattedText;
      if (onContentChange) {
        onContentChange(content, mountedDocumentId);
      }
      if (view) {
        view.dispatch({
          changes: { from: 0, to: view.state.doc.length, insert: content }
        });
      }
    }
  }

  function handleContainerKeyDown(e: KeyboardEvent) {
    if (e.shiftKey && e.altKey && (e.key === 'F' || e.key === 'f')) {
      e.preventDefault();
      handleAutoFormat();
    }
  }

  $: if (containerEl && (content !== undefined || fileName)) {
    if (!view) {
      initEditor();
    } else if (content !== rawOriginalContent) {
      const nextDoc = resolveInitialDisplayContent(content || '', fileName);
      const currentDoc = view.state.doc.toString();
      if (currentDoc !== nextDoc) {
        ignoreProgrammaticUpdate = true;
        try {
          view.dispatch({
            changes: { from: 0, to: currentDoc.length, insert: nextDoc }
          });
        } finally {
          ignoreProgrammaticUpdate = false;
        }
      }
    }
  }

  onMount(() => {
    initEditor();
  });

  onDestroy(() => {
    isDestroyed = true;
    if (copyTimeout) clearTimeout(copyTimeout);
    if (view) {
      view.destroy();
      view = null;
    }
  });

  $: lineCount = view ? docLines : (content ? content.split('\n').length : 0);
  $: charCount = content ? content.length : 0;
</script>

<svelte:window on:keydown={handleContainerKeyDown} />

<div class="code-viewer-container">
  <!-- Barra superior de metadados e ações -->
  <header class="code-viewer-header">
    <div class="header-left">
      <span class="file-badge" title={filePath || fileName}>
        <FileCode2 size={14} color="var(--veu-h1-color, #cba6f7)" />
        <span class="file-name">{fileName}</span>
      </span>
      <span class="lang-tag">{getLanguageLabel(fileName)}</span>
      <span class="mode-tag" title="Visualização estruturada protegida contra alterações acidentais">
        <Eye size={12} />
        Modo Leitura
      </span>
    </div>

    <div class="header-right">
      <span class="stats-text">{lineCount} linhas • {charCount} carac.</span>

      {#if isLikelyMinified(rawOriginalContent, fileName)}
        <button
          class="action-btn"
          on:click={toggleVisualFormat}
          title="Alternar visualização entre Formatado e Original sem alterar o disco"
        >
          <span>{isVisualFormatted ? 'Original' : 'Formatado'}</span>
        </button>
      {/if}

      <button
        class="action-btn"
        on:click={handleAutoFormat}
        title="Formatar documento com indentação padrão de 2 espaços"
      >
        <Sparkles size={13} />
        <span>Formatar</span>
      </button>

      <button
        class="action-btn copy-btn"
        class:copied
        on:click={handleCopy}
        title="Copiar código formatado para a área de transferência"
      >
        {#if copied}
          <Check size={13} color="#a6e3a1" />
          <span style="color: #a6e3a1;">Copiado!</span>
        {:else}
          <Copy size={13} />
          <span>Copiar</span>
        {/if}
      </button>
    </div>
  </header>

  <!-- Container de montagem do CodeMirror 6 -->
  <div class="codemirror-mount-area" bind:this={containerEl}></div>
</div>

<style>
  .code-viewer-container {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    background-color: var(--veu-bg-primary, #11111b);
    overflow: hidden;
  }

  .code-viewer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 14px;
    height: 38px;
    background-color: var(--veu-bg-secondary, #181825);
    border-bottom: 1px solid var(--veu-border-color, rgba(255, 255, 255, 0.08));
    font-size: 12px;
    user-select: none;
    flex-shrink: 0;
  }

  .header-left,
  .header-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .file-badge {
    display: flex;
    align-items: center;
    gap: 6px;
    font-weight: 500;
    color: var(--veu-text-color, #cdd6f4);
  }

  .file-name {
    font-family: ui-monospace, 'JetBrains Mono', Consolas, monospace;
    font-size: 12.5px;
  }

  .lang-tag {
    padding: 2px 7px;
    background: rgba(203, 166, 247, 0.14);
    color: var(--veu-h1-color, #cba6f7);
    border-radius: 4px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }

  .mode-tag {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 2px 7px;
    background: rgba(255, 255, 255, 0.06);
    color: var(--veu-text-muted, #a6adc8);
    border-radius: 4px;
    font-size: 11px;
  }

  .stats-text {
    color: var(--veu-text-muted, #6c7086);
    font-size: 11.5px;
    margin-right: 4px;
  }

  .action-btn {
    display: flex;
    align-items: center;
    gap: 5px;
    padding: 4px 9px;
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid var(--veu-border-color, rgba(255, 255, 255, 0.1));
    border-radius: 5px;
    color: var(--veu-text-color, #cdd6f4);
    font-size: 11.5px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .action-btn:hover {
    background: rgba(255, 255, 255, 0.1);
    border-color: rgba(255, 255, 255, 0.2);
    color: #fff;
  }

  .copy-btn.copied {
    border-color: rgba(166, 227, 161, 0.4);
    background: rgba(166, 227, 161, 0.1);
  }

  .codemirror-mount-area {
    flex: 1;
    height: calc(100% - 38px);
    width: 100%;
    overflow: hidden;
    position: relative;
  }

  :global(.codemirror-mount-area .cm-editor) {
    height: 100% !important;
    width: 100% !important;
    display: flex !important;
    flex-direction: column !important;
    background-color: var(--veu-bg-editor, #1e1e2e) !important;
    color: var(--veu-text-color, #cdd6f4);
    font-family: ui-monospace, 'JetBrains Mono', 'Fira Code', 'Cascadia Code', Consolas, monospace !important;
    font-size: 13.5px !important;
  }

  :global(.codemirror-mount-area .cm-scroller) {
    display: flex !important;
    flex-direction: row !important;
    align-items: flex-start !important;
    height: 100% !important;
    width: 100% !important;
    overflow: auto !important;
    font-family: inherit !important;
    line-height: 1.6 !important;
    position: relative !important;
  }

  :global(.codemirror-mount-area .cm-gutters) {
    display: flex !important;
    flex-direction: row !important;
    flex-shrink: 0 !important;
    min-height: 100% !important;
    background-color: var(--veu-bg-sidebar, #181825) !important;
    color: var(--veu-text-muted, #6c7086) !important;
    border-right: 1px solid var(--veu-border-color, rgba(255, 255, 255, 0.08)) !important;
    padding-right: 4px !important;
    position: sticky !important;
    left: 0 !important;
    z-index: 20 !important;
    user-select: none !important;
  }

  :global(.codemirror-mount-area .cm-gutter) {
    display: flex !important;
    flex-direction: column !important;
    flex-shrink: 0 !important;
    min-height: 100% !important;
  }

  :global(.codemirror-mount-area .cm-gutterElement) {
    padding: 0 5px !important;
    text-align: right !important;
    box-sizing: border-box !important;
  }

  :global(.codemirror-mount-area .cm-content) {
    display: block !important;
    flex: 1 1 auto !important;
    min-width: 0 !important;
    box-sizing: border-box !important;
    padding: 12px 14px !important;
    caret-color: var(--veu-h1-color, #cba6f7) !important;
    outline: none !important;
    white-space: pre-wrap !important;
    word-break: break-word !important;
  }

  :global(.codemirror-mount-area .cm-line) {
    display: block !important;
    box-sizing: border-box !important;
    padding: 0 !important;
    min-height: 1.6em !important;
  }

  :global(.codemirror-mount-area .cm-line *) {
    font-family: inherit;
  }
</style>
