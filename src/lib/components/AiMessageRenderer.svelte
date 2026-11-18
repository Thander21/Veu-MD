<script lang="ts">
  import {
    ChevronDown,
    ChevronRight,
    Copy,
    Check,
    CornerDownLeft,
    Sparkles,
    FileCode2,
    Eye,
    Code2
  } from 'lucide-svelte';
  import katex from 'katex';
  import mermaid from 'mermaid';

  export let content: string = '';
  export let isStreaming: boolean = false;
  export let onInsertText: ((text: string) => void) | undefined = undefined;

  interface CodeBlock {
    type: 'code';
    lang: string;
    code: string;
    id: string;
  }

  interface TextBlock {
    type: 'text';
    html: string;
  }

  type ContentBlock = CodeBlock | TextBlock;

  let showThinking: boolean = false;
  let copiedBlockId: string | null = null;
  let insertedBlockId: string | null = null;

  // Estado e renderização de diagramas Mermaid
  let mermaidInitialized = false;
  let mermaidSvgs: Record<string, string> = {};
  let mermaidViewModes: Record<string, 'graph' | 'code'> = {};

  function initMermaid() {
    if (!mermaidInitialized) {
      try {
        mermaid.initialize({
          startOnLoad: false,
          theme: 'dark',
          securityLevel: 'strict',
          fontFamily: 'Roboto, ui-sans-serif, system-ui, sans-serif'
        });
        mermaidInitialized = true;
      } catch (e) {
        console.warn('Falha ao inicializar mermaid no Chat IA:', e);
      }
    }
  }

  async function renderMermaid(id: string, code: string) {
    initMermaid();
    try {
      const cleanId = `mermaid-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      const { svg } = await mermaid.render(cleanId, code);
      mermaidSvgs[id] = svg;
      mermaidSvgs = { ...mermaidSvgs };
    } catch {
      mermaidSvgs[id] = `<div class="mermaid-err">Diagrama Mermaid com erro de sintaxe</div>`;
      mermaidSvgs = { ...mermaidSvgs };
    }
  }

  function toggleMermaidView(id: string) {
    mermaidViewModes[id] = mermaidViewModes[id] === 'code' ? 'graph' : 'code';
    mermaidViewModes = { ...mermaidViewModes };
  }

  // Extração de blocos <thinking>...</thinking>
  $: thinkingData = extractThinking(content);
  $: parsedBlocks = parseContentBlocks(thinkingData.cleanText);

  $: {
    if (parsedBlocks && parsedBlocks.length > 0) {
      for (const b of parsedBlocks) {
        if (b.type === 'code' && b.lang === 'mermaid' && !mermaidSvgs[b.id]) {
          renderMermaid(b.id, b.code);
        }
      }
    }
  }

  interface ThinkingExtract {
    hasThinking: boolean;
    isThinkingActive: boolean;
    thinkingContent: string;
    cleanText: string;
  }

  function extractThinking(raw: string): ThinkingExtract {
    if (!raw) {
      return { hasThinking: false, isThinkingActive: false, thinkingContent: '', cleanText: '' };
    }

    const startTag = '<thinking>';
    const endTag = '</thinking>';

    const startIndex = raw.indexOf(startTag);
    if (startIndex === -1) {
      return { hasThinking: false, isThinkingActive: false, thinkingContent: '', cleanText: raw };
    }

    const endIndex = raw.indexOf(endTag, startIndex);
    if (endIndex === -1) {
      // Bloco de pensamento ainda aberto durante streaming
      const thinkingContent = raw.slice(startIndex + startTag.length);
      const cleanText = raw.slice(0, startIndex);
      return {
        hasThinking: true,
        isThinkingActive: isStreaming,
        thinkingContent,
        cleanText
      };
    }

    // Bloco de pensamento concluído
    const thinkingContent = raw.slice(startIndex + startTag.length, endIndex);
    const cleanText = (raw.slice(0, startIndex) + raw.slice(endIndex + endTag.length)).trim();
    return {
      hasThinking: true,
      isThinkingActive: false,
      thinkingContent,
      cleanText
    };
  }

  function escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatInlineMarkdown(text: string): string {
    let out = escapeHtml(text);

    // Inline code `code`
    out = out.replace(/`([^`]+)`/g, '<code class="ai-inline-code">$1</code>');

    // Negrito **bold** ou __bold__
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__([^_]+)__/g, '<strong>$1</strong>');

    // Itálico *italic* ou _italic_
    out = out.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
    out = out.replace(/(^|[^_])_([^_]+)_(?!_)/g, '$1<em>$2</em>');

    // Tachado ~~strike~~
    out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');

    // Fórmulas matemáticas de bloco $$...$$
    out = out.replace(/\$\$([^\$]+)\$\$/g, (_match, formula) => {
      try {
        const decoded = formula.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
        return `<div class="ai-math-block">${katex.renderToString(decoded, { displayMode: true, throwOnError: false })}</div>`;
      } catch {
        return `<pre class="ai-math-block">$$${formula}$$</pre>`;
      }
    });

    // Fórmulas matemáticas inline $...$
    out = out.replace(/\$([^\$\n]+)\$/g, (_match, formula) => {
      try {
        const decoded = formula.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
        return katex.renderToString(decoded, { displayMode: false, throwOnError: false });
      } catch {
        return `<code>$${formula}$</code>`;
      }
    });

    // Links [title](url)
    out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="ai-md-link">$1</a>');

    return out;
  }

  function formatMarkdownText(markdown: string): string {
    const lines = markdown.split(/\r?\n/);
    const htmlLines: string[] = [];
    let inList = false;
    let listType: 'ul' | 'ol' = 'ul';

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Títulos
      const h3Match = line.match(/^### (.*)$/);
      if (h3Match) {
        if (inList) { htmlLines.push(listType === 'ul' ? '</ul>' : '</ol>'); inList = false; }
        htmlLines.push(`<h4 class="ai-h3">${formatInlineMarkdown(h3Match[1])}</h4>`);
        continue;
      }
      const h2Match = line.match(/^## (.*)$/);
      if (h2Match) {
        if (inList) { htmlLines.push(listType === 'ul' ? '</ul>' : '</ol>'); inList = false; }
        htmlLines.push(`<h3 class="ai-h2">${formatInlineMarkdown(h2Match[1])}</h3>`);
        continue;
      }
      const h1Match = line.match(/^# (.*)$/);
      if (h1Match) {
        if (inList) { htmlLines.push(listType === 'ul' ? '</ul>' : '</ol>'); inList = false; }
        htmlLines.push(`<h2 class="ai-h1">${formatInlineMarkdown(h1Match[1])}</h2>`);
        continue;
      }

      // Blockquotes
      const bqMatch = line.match(/^> (.*)$/);
      if (bqMatch) {
        if (inList) { htmlLines.push(listType === 'ul' ? '</ul>' : '</ol>'); inList = false; }
        htmlLines.push(`<blockquote class="ai-blockquote">${formatInlineMarkdown(bqMatch[1])}</blockquote>`);
        continue;
      }

      // Lista com marcadores (- ou *)
      const ulMatch = line.match(/^[-*]\s+(.*)$/);
      if (ulMatch) {
        if (!inList || listType !== 'ul') {
          if (inList) htmlLines.push(listType === 'ul' ? '</ul>' : '</ol>');
          htmlLines.push('<ul class="ai-ul">');
          inList = true;
          listType = 'ul';
        }
        htmlLines.push(`<li>${formatInlineMarkdown(ulMatch[1])}</li>`);
        continue;
      }

      // Lista numerada (1. item)
      const olMatch = line.match(/^(\d+)\.\s+(.*)$/);
      if (olMatch) {
        if (!inList || listType !== 'ol') {
          if (inList) htmlLines.push(listType === 'ul' ? '</ul>' : '</ol>');
          htmlLines.push('<ol class="ai-ol">');
          inList = true;
          listType = 'ol';
        }
        htmlLines.push(`<li>${formatInlineMarkdown(olMatch[2])}</li>`);
        continue;
      }

      // Linha vazia
      if (line.trim() === '') {
        if (inList) {
          htmlLines.push(listType === 'ul' ? '</ul>' : '</ol>');
          inList = false;
        }
        htmlLines.push('<div class="ai-spacer"></div>');
        continue;
      }

      // Linha de texto normal
      if (inList) {
        htmlLines.push(listType === 'ul' ? '</ul>' : '</ol>');
        inList = false;
      }
      htmlLines.push(`<p class="ai-p">${formatInlineMarkdown(line)}</p>`);
    }

    if (inList) {
      htmlLines.push(listType === 'ul' ? '</ul>' : '</ol>');
    }

    return htmlLines.join('');
  }

  function parseContentBlocks(text: string): ContentBlock[] {
    if (!text) return [];

    const blocks: ContentBlock[] = [];
    // Divide por cercas triplas de código ```lang ... ```
    const codeRegex = /```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)(?:```|$)/g;

    let lastIndex = 0;
    let match: RegExpExecArray | null;
    let blockCounter = 0;

    while ((match = codeRegex.exec(text)) !== null) {
      // Texto antes do bloco de código
      if (match.index > lastIndex) {
        const textChunk = text.slice(lastIndex, match.index);
        if (textChunk.trim()) {
          blocks.push({
            type: 'text',
            html: formatMarkdownText(textChunk)
          });
        }
      }

      const lang = match[1] ? match[1].toLowerCase() : 'código';
      const code = match[2] ? match[2].replace(/\r?\n$/, '') : '';

      blocks.push({
        type: 'code',
        lang,
        code,
        id: `code-block-${blockCounter++}`
      });

      lastIndex = codeRegex.lastIndex;
    }

    // Texto remanescente após o último bloco de código
    if (lastIndex < text.length) {
      const rest = text.slice(lastIndex);
      if (rest.trim()) {
        blocks.push({
          type: 'text',
          html: formatMarkdownText(rest)
        });
      }
    }

    return blocks;
  }

  function handleCopyCode(code: string, id: string) {
    if (!code) return;
    navigator.clipboard.writeText(code);
    copiedBlockId = id;
    setTimeout(() => {
      if (copiedBlockId === id) copiedBlockId = null;
    }, 1500);
  }

  function handleInsertCode(code: string, id: string) {
    if (!code || !onInsertText) return;
    onInsertText(code);
    insertedBlockId = id;
    setTimeout(() => {
      if (insertedBlockId === id) insertedBlockId = null;
    }, 1500);
  }
</script>

<div class="ai-rendered-message">
  <!-- Gaveta de Raciocínio (Thinking) -->
  {#if thinkingData.hasThinking}
    <div class="thinking-drawer" class:active={thinkingData.isThinkingActive}>
      <button
        class="thinking-toggle-btn"
        on:click={() => (showThinking = !showThinking)}
        title="Ver processo de pensamento do modelo"
      >
        <div class="thinking-toggle-left">
          {#if showThinking}
            <ChevronDown size={13} />
          {:else}
            <ChevronRight size={13} />
          {/if}
          <Sparkles size={12} class="spark-icon" />
          <span class="thinking-label">
            {thinkingData.isThinkingActive ? 'Pensando no processo...' : 'Processo de Raciocínio'}
          </span>
        </div>
        <span class="thinking-meta">
          {thinkingData.isThinkingActive ? 'streaming' : `${thinkingData.thinkingContent.trim().split(/\s+/).filter(Boolean).length} palavras`}
        </span>
      </button>

      {#if showThinking || thinkingData.isThinkingActive}
        <div class="thinking-body">
          <pre class="thinking-text">{thinkingData.thinkingContent}</pre>
        </div>
      {/if}
    </div>
  {/if}

  <!-- Blocos de Conteúdo Principal -->
  <div class="ai-content-flow">
    {#each parsedBlocks as block}
      {#if block.type === 'text'}
        <div class="text-block">
          {@html block.html}
        </div>
      {:else if block.type === 'code'}
        <div class="code-card">
          <div class="code-card-header">
            <div class="code-card-lang">
              <FileCode2 size={12} />
              <span>{block.lang}</span>
            </div>
            <div class="code-card-actions">
              {#if block.lang === 'mermaid'}
                <button
                  class="code-btn"
                  on:click={() => toggleMermaidView(block.id)}
                  title="Alternar entre visualização gráfica e código-fonte"
                >
                  {#if mermaidViewModes[block.id] === 'code'}
                    <Eye size={11} /> <span>Gráfico</span>
                  {:else}
                    <Code2 size={11} /> <span>Código</span>
                  {/if}
                </button>
              {/if}

              <button
                class="code-btn"
                class:active={copiedBlockId === block.id}
                on:click={() => handleCopyCode(block.code, block.id)}
                title="Copiar código para a área de transferência"
              >
                {#if copiedBlockId === block.id}
                  <Check size={11} /> <span>Copiado</span>
                {:else}
                  <Copy size={11} /> <span>Copiar</span>
                {/if}
              </button>

              {#if onInsertText}
                <button
                  class="code-btn primary"
                  class:active={insertedBlockId === block.id}
                  on:click={() => handleInsertCode(block.code, block.id)}
                  title="Inserir trecho no editor Markdown ativo"
                >
                  {#if insertedBlockId === block.id}
                    <Check size={11} /> <span>Inserido</span>
                  {:else}
                    <CornerDownLeft size={11} /> <span>Inserir</span>
                  {/if}
                </button>
              {/if}
            </div>
          </div>
          {#if block.lang === 'mermaid' && mermaidViewModes[block.id] !== 'code'}
            <div class="ai-mermaid-render">
              {#if mermaidSvgs[block.id]}
                {@html mermaidSvgs[block.id]}
              {:else}
                <div class="ai-mermaid-loading">Renderizando diagrama Mermaid...</div>
              {/if}
            </div>
          {:else}
            <pre class="code-pre"><code>{block.code}</code></pre>
          {/if}
        </div>
      {/if}
    {/each}

    {#if parsedBlocks.length === 0 && thinkingData.cleanText}
      <div class="text-block">
        <p class="ai-p">{thinkingData.cleanText}</p>
      </div>
    {/if}

    {#if isStreaming}
      <span class="streaming-caret" title="Gerando resposta..."></span>
    {/if}
  </div>
</div>

<style>
  .ai-rendered-message {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    color: var(--veu-text-color);
    font-size: 13px;
    line-height: 1.6;
    overflow-wrap: break-word;
    word-break: break-word;
    user-select: text !important;
    -webkit-user-select: text !important;
  }

  .text-block,
  .code-pre,
  .thinking-text {
    user-select: text !important;
    -webkit-user-select: text !important;
  }

  /* Thinking Drawer */
  .thinking-drawer {
    background: rgba(148, 163, 184, 0.06);
    border: 1px solid var(--veu-border-color);
    border-radius: 6px;
    overflow: hidden;
    margin-bottom: 6px;
    transition: border-color 0.15s ease;
  }

  .thinking-drawer.active {
    border-color: rgba(203, 166, 247, 0.4);
    background: rgba(203, 166, 247, 0.05);
  }

  .thinking-toggle-btn {
    display: flex;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 6px 10px;
    background: transparent;
    border: none;
    cursor: pointer;
    color: var(--veu-text-color);
    font-size: 11px;
    font-weight: 500;
    opacity: 0.85;
    transition: opacity 0.15s, background-color 0.15s;
  }

  .thinking-toggle-btn:hover {
    opacity: 1;
    background: rgba(255, 255, 255, 0.03);
  }

  .thinking-toggle-left {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .thinking-label {
    letter-spacing: 0.2px;
  }

  .thinking-meta {
    font-size: 10px;
    font-family: monospace;
    opacity: 0.6;
  }

  .thinking-body {
    padding: 8px 10px;
    border-top: 1px dashed var(--veu-border-color);
    max-height: 220px;
    overflow-y: auto;
    background: rgba(0, 0, 0, 0.15);
  }

  .thinking-text {
    margin: 0;
    font-family: var(--veu-font-mono, monospace);
    font-size: 11px;
    line-height: 1.45;
    white-space: pre-wrap;
    opacity: 0.75;
    color: var(--veu-text-color);
  }

  /* Fluxo de Conteúdo */
  .ai-content-flow {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .text-block :global(.ai-h1) {
    font-size: 15px;
    font-weight: 700;
    color: var(--veu-h1-color, #cba6f7);
    margin: 10px 0 4px 0;
  }

  .text-block :global(.ai-h2) {
    font-size: 14px;
    font-weight: 600;
    color: var(--veu-h2-color, #f5c2e7);
    margin: 8px 0 4px 0;
  }

  .text-block :global(.ai-h3) {
    font-size: 13px;
    font-weight: 600;
    color: var(--veu-h3-color, #89b4fa);
    margin: 6px 0 2px 0;
  }

  .text-block :global(.ai-p) {
    margin: 0 0 6px 0;
    color: var(--veu-text-color, #cdd6f4);
  }

  .text-block :global(.ai-p:last-child) {
    margin-bottom: 0;
  }

  .text-block :global(.ai-spacer) {
    height: 6px;
  }

  .text-block :global(.ai-inline-code) {
    background: rgba(255, 255, 255, 0.08);
    color: var(--veu-h2-color, #f5c2e7);
    padding: 1px 5px;
    border-radius: 4px;
    font-family: var(--veu-font-mono, monospace);
    font-size: 12px;
  }

  .text-block :global(.ai-blockquote) {
    margin: 4px 0;
    padding: 4px 10px;
    border-left: 3px solid var(--veu-h1-color, #cba6f7);
    background: rgba(203, 166, 247, 0.05);
    border-radius: 0 4px 4px 0;
    opacity: 0.9;
    font-style: italic;
  }

  .text-block :global(.ai-ul),
  .text-block :global(.ai-ol) {
    margin: 4px 0 6px 18px;
    padding: 0;
  }

  .text-block :global(li) {
    margin-bottom: 3px;
  }

  .text-block :global(.ai-md-link) {
    color: var(--veu-link-color, #89b4fa);
    text-decoration: underline;
    text-underline-offset: 2px;
  }

  /* Card de Código com Estilo IDE */
  .code-card {
    background: #11111b;
    border: 1px solid var(--veu-border-color);
    border-radius: 6px;
    overflow: hidden;
    margin: 6px 0;
  }

  .code-card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 8px;
    background: rgba(255, 255, 255, 0.04);
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    user-select: none;
  }

  .code-card-lang {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    font-family: var(--veu-font-mono, monospace);
    color: var(--veu-h2-color, #f5c2e7);
    opacity: 0.9;
    font-weight: 500;
  }

  .code-card-actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .code-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: transparent;
    border: 1px solid rgba(255, 255, 255, 0.1);
    color: var(--veu-text-color);
    font-size: 10.5px;
    padding: 2px 6px;
    border-radius: 4px;
    cursor: pointer;
    opacity: 0.8;
    transition: all 0.15s ease;
  }

  .code-btn:hover {
    opacity: 1;
    background: rgba(255, 255, 255, 0.08);
  }

  .code-btn.active {
    border-color: #22c55e;
    color: #22c55e;
  }

  .code-btn.primary {
    border-color: rgba(203, 166, 247, 0.3);
    color: var(--veu-h1-color, #cba6f7);
  }

  .code-btn.primary:hover {
    background: rgba(203, 166, 247, 0.15);
  }

  .code-pre {
    margin: 0;
    padding: 10px 12px;
    overflow-x: auto;
    font-family: var(--veu-font-mono, monospace);
    font-size: 12px;
    line-height: 1.5;
    background: transparent;
    color: #cdd6f4;
  }

  .code-pre code {
    font-family: inherit;
    font-size: inherit;
  }

  .ai-mermaid-render {
    padding: 12px;
    background: #0e0b16;
    overflow-x: auto;
    display: flex;
    justify-content: center;
    align-items: center;
    border-radius: 0 0 6px 6px;
  }

  .ai-mermaid-render :global(svg) {
    max-width: 100%;
    height: auto;
  }

  .ai-mermaid-loading {
    font-size: 11px;
    color: var(--veu-h3-color, #89b4fa);
    font-style: italic;
    padding: 8px;
  }

  .text-block :global(.ai-math-block) {
    margin: 8px 0;
    padding: 6px 10px;
    background: rgba(203, 166, 247, 0.05);
    border-radius: 6px;
    overflow-x: auto;
    text-align: center;
  }

  /* Cursor Pulsante de Streaming */
  .streaming-caret {
    display: inline-block;
    width: 7px;
    height: 13px;
    background-color: var(--veu-h1-color, #cba6f7);
    border-radius: 1px;
    margin-left: 2px;
    vertical-align: middle;
    animation: pulse-caret 0.9s infinite cubic-bezier(0.4, 0, 0.6, 1);
  }

  @keyframes pulse-caret {
    0%, 100% {
      opacity: 1;
    }
    50% {
      opacity: 0.15;
    }
  }
</style>
