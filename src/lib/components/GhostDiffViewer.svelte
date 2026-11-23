<script lang="ts">
  export let diffText: string = '';
  export let fileName: string = '';
  // Referência do nome do arquivo preservada para telemetria de visualização
  $: _currentFile = fileName;

  interface DiffLine {
    type: 'add' | 'del' | 'context' | 'hunk' | 'header';
    oldLine?: number;
    newLine?: number;
    text: string;
  }

  function parseUnifiedDiff(raw: string): DiffLine[] {
    if (!raw) return [];
    const lines = raw.split(/\r?\n/);
    const parsed: DiffLine[] = [];

    let currentOld = 0;
    let currentNew = 0;

    for (const line of lines) {
      if (line.startsWith('@@')) {
        // Hunk header: @@ -oldStart,oldCount +newStart,newCount @@
        const match = line.match(/@@\s*-(\d+)(?:,\d+)?\s*\+(\d+)(?:,\d+)?\s*@@/);
        if (match) {
          currentOld = parseInt(match[1], 10);
          currentNew = parseInt(match[2], 10);
        }
        parsed.push({ type: 'hunk', text: line });
      } else if (line.startsWith('diff --git') || line.startsWith('index ') || line.startsWith('--- ') || line.startsWith('+++ ')) {
        parsed.push({ type: 'header', text: line });
      } else if (line.startsWith('+')) {
        parsed.push({
          type: 'add',
          newLine: currentNew++,
          text: line.slice(1)
        });
      } else if (line.startsWith('-')) {
        parsed.push({
          type: 'del',
          oldLine: currentOld++,
          text: line.slice(1)
        });
      } else {
        // Context line
        parsed.push({
          type: 'context',
          oldLine: currentOld++,
          newLine: currentNew++,
          text: line.startsWith(' ') ? line.slice(1) : line
        });
      }
    }

    return parsed;
  }

  $: diffLines = parseUnifiedDiff(diffText);
</script>

<div class="ghost-diff-viewer">
  {#if diffLines.length === 0}
    <div class="empty-diff">
      <p>Nenhuma alteração de texto registrada para este arquivo.</p>
    </div>
  {:else}
    <div class="diff-table-container">
      <table class="diff-table">
        <tbody>
          {#each diffLines as line, idx}
            {#if line.type === 'hunk'}
              <tr class="diff-row hunk-row">
                <td class="line-num line-num-hunk" colspan="2">...</td>
                <td class="line-code hunk-text">{line.text}</td>
              </tr>
            {:else if line.type === 'header'}
              <!-- Linhas de cabeçalho git são compactadas para focar no código -->
              <tr class="diff-row header-row">
                <td class="line-num" colspan="2"></td>
                <td class="line-code header-text">{line.text}</td>
              </tr>
            {:else}
              <tr class="diff-row" class:add-row={line.type === 'add'} class:del-row={line.type === 'del'}>
                <td class="line-num line-old">{line.oldLine ?? ''}</td>
                <td class="line-num line-new">{line.newLine ?? ''}</td>
                <td class="line-code">
                  <span class="sign-marker">{line.type === 'add' ? '+' : line.type === 'del' ? '-' : ' '}</span>
                  <span class="code-text">{line.text}</span>
                </td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  .ghost-diff-viewer {
    display: flex;
    flex-direction: column;
    height: 100%;
    width: 100%;
    overflow: hidden;
    background-color: var(--veu-bg-app, #11111b);
    font-family: 'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace;
    font-size: 11.5px;
  }

  .diff-table-container {
    flex: 1;
    overflow: auto;
  }

  .diff-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    user-select: text;
  }

  .diff-row {
    line-height: 19px;
  }

  .line-num {
    width: 36px;
    min-width: 36px;
    padding: 0 6px;
    text-align: right;
    color: var(--veu-text-color, #cdd6f4);
    opacity: 0.35;
    font-size: 10px;
    user-select: none;
    border-right: 1px solid var(--veu-border-color, #313244);
  }

  .line-num-hunk {
    text-align: center;
    background-color: rgba(203, 166, 247, 0.08);
  }

  .hunk-row {
    background-color: rgba(203, 166, 247, 0.08);
  }

  .hunk-text {
    color: var(--veu-h1-color, #cba6f7);
    font-size: 10.5px;
    padding-left: 8px;
    font-style: italic;
  }

  .header-row {
    background-color: rgba(0, 0, 0, 0.15);
    opacity: 0.5;
  }

  .header-text {
    color: var(--veu-text-color, #cdd6f4);
    padding-left: 8px;
    font-size: 10px;
  }

  .add-row {
    background-color: rgba(34, 197, 94, 0.13);
  }

  .add-row .line-new {
    color: #4ade80;
    opacity: 0.85;
    background-color: rgba(34, 197, 94, 0.1);
  }

  .add-row .line-code {
    color: #86efac;
  }

  .del-row {
    background-color: rgba(239, 68, 68, 0.13);
  }

  .del-row .line-old {
    color: #f87171;
    opacity: 0.85;
    background-color: rgba(239, 68, 68, 0.1);
  }

  .del-row .line-code {
    color: #fca5a5;
  }

  .line-code {
    padding: 0 8px;
    white-space: pre-wrap;
    word-break: break-all;
    color: var(--veu-text-color, #cdd6f4);
  }

  .sign-marker {
    display: inline-block;
    width: 12px;
    user-select: none;
    font-weight: 700;
  }

  .empty-diff {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    color: var(--veu-text-color, #cdd6f4);
    opacity: 0.5;
    font-size: 12px;
  }
</style>
