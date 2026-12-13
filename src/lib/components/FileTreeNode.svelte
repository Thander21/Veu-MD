<script lang="ts">
  import {
    Folder,
    FolderOpen,
    FileText,
    FileCode,
    FileCode2,
    FileJson,
    FileQuestion,
    Image,
    File,
    ChevronRight,
    ChevronDown,
    FilePlus,
    FolderPlus,
    TerminalSquare,
    Pencil,
    Trash2,
    Sparkles
  } from 'lucide-svelte';
  import type { FileNode } from '../types';
  import type { GitStatusItem } from '../stores/diffAuditStore';
  import VeuMdIcon from './VeuMdIcon.svelte';

  export let node: FileNode;
  export let level: number = 0;
  export let currentFolderPath: string = '';
  export let gitStatusMap: Record<string, GitStatusItem> = {};
  export let gitChangedDirIndex: Set<string> = new Set();
  export let expandedFolders: Record<string, boolean> = {};
  export let onToggleFolder: (path: string) => void;
  export let onOpenFile: (path: string, name: string) => void;
  export let onDeleteEntry: (path: string, name: string, isDir: boolean) => void;
  export let onRenameEntry: (path: string, currentName: string) => void;
  export let onCreateInFolder: (folderPath: string, isDir: boolean) => void;
  export let onOpenTerminalInFolder: (path: string) => void;
  export let onCopyContext: ((node: FileNode) => void) | undefined = undefined;
  export let onDuplicateEntry: ((path: string) => void) | undefined = undefined;
  export let onMoveEntry: ((sourcePath: string, targetFolderPath: string) => void) | undefined = undefined;
  export let onContextMenu: ((e: MouseEvent, node: FileNode) => void) | undefined = undefined;
  export let onOpenFileDiff: ((relPath: string) => void) | undefined = undefined;

  function toRelativeGitPath(fullPath: string, rootPath: string): string {
    if (!rootPath) return '';
    const normFull = fullPath.replace(/\\/g, '/');
    const normRoot = rootPath.replace(/\\/g, '/').replace(/\/+$/, '');
    if (normFull.toLowerCase().startsWith(normRoot.toLowerCase() + '/')) {
      return normFull.slice(normRoot.length + 1);
    }
    return '';
  }

  $: relativeGitPath = toRelativeGitPath(node.path, currentFolderPath);
  $: fileGitStatus = !node.is_dir && relativeGitPath ? gitStatusMap[relativeGitPath] : undefined;
  $: folderHasChanges = node.is_dir && relativeGitPath
    ? gitChangedDirIndex.has(relativeGitPath)
    : false;

  let isDragOver = false;

  function handleDragStart(e: DragEvent) {
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', node.path);
      e.dataTransfer.setData('application/x-veu-node-path', node.path);
      e.dataTransfer.setData('application/x-veu-is-dir', node.is_dir ? 'true' : 'false');
    }
  }

  function handleDragOver(e: DragEvent) {
    if (!node.is_dir) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    isDragOver = true;
  }

  function handleDragLeave(e: DragEvent) {
    isDragOver = false;
  }

  function handleDrop(e: DragEvent) {
    if (!node.is_dir) return;
    e.preventDefault();
    e.stopPropagation();
    isDragOver = false;
    const sourcePath = e.dataTransfer?.getData('application/x-veu-node-path') || e.dataTransfer?.getData('text/plain');
    if (sourcePath && sourcePath !== node.path && onMoveEntry) {
      onMoveEntry(sourcePath, node.path);
    }
  }

  function handleNodeKeyDown(e: KeyboardEvent) {
    if (e.key === 'F2') {
      e.preventDefault();
      e.stopPropagation();
      onRenameEntry(node.path, node.name);
    } else if (e.key === 'Delete') {
      e.preventDefault();
      e.stopPropagation();
      onDeleteEntry(node.path, node.name, node.is_dir);
    }
  }

  const IMAGE_EXTENSIONS = new Set([
    'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico'
  ]);

  const BINARY_EXTENSIONS = new Set([
    'tiff', 'psd',
    'zip', 'rar', '7z', 'tar', 'gz', 'bz2',
    'exe', 'dll', 'so', 'dylib', 'bin', 'iso', 'apk', 'msi',
    'pdf', 'docx', 'xlsx', 'pptx',
    'mp3', 'wav', 'ogg', 'flac', 'aac',
    'mp4', 'mkv', 'avi', 'mov', 'webm', 'flv',
    'woff', 'woff2', 'ttf', 'otf', 'eot'
  ]);

  function getFileIcon(ext?: string | null) {
    if (!ext) return FileQuestion;
    const lower = ext.toLowerCase();

    // 1. Markdown (.md, .markdown) — Ícone oficial Material Markdown
    if (lower === 'md' || lower === 'markdown') return VeuMdIcon;

    // 2. HTML
    if (lower === 'html' || lower === 'htm') return FileCode;

    // 3. JSON
    if (lower === 'json' || lower === 'jsonc') return FileJson;

    // 4. Estilos (CSS, SCSS, LESS)
    if (['css', 'scss', 'sass', 'less'].includes(lower)) return FileCode;

    // 5. Scripts (JS, TS, JSX, TSX, MJS, CJS)
    if (['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'mts', 'cts'].includes(lower)) return FileCode2;

    // 6. Imagens e Vetores SVG
    if (IMAGE_EXTENSIONS.has(lower)) return Image;

    // 7. Texto comum
    if (lower === 'txt' || lower === 'log') return FileText;

    // 8. Binários conhecidos (não editáveis)
    if (BINARY_EXTENSIONS.has(lower)) return File;

    // 9. Outros arquivos texto (formato indefinido / não mapeado)
    return FileQuestion;
  }

  function getFileIconColor(ext?: string | null): string {
    if (!ext) return 'var(--veu-text-color)';
    const lower = ext.toLowerCase();
    if (lower === 'md' || lower === 'markdown') return '#ab47bc';
    if (lower === 'html' || lower === 'htm') return '#f97316';
    if (lower === 'json' || lower === 'jsonc') return '#facc15';
    if (['css', 'scss', 'sass', 'less'].includes(lower)) return '#38bdf8';
    if (['js', 'jsx', 'mjs', 'cjs'].includes(lower)) return '#fde047';
    if (['ts', 'tsx', 'mts', 'cts'].includes(lower)) return '#60a5fa';
    if (IMAGE_EXTENSIONS.has(lower)) return '#a78bfa';
    if (BINARY_EXTENSIONS.has(lower)) return 'rgba(127, 127, 127, 0.4)';
    return 'var(--veu-text-color)';
  }

  function isViewable(ext?: string | null): boolean {
    if (!ext) return true;
    const lower = ext.toLowerCase();
    if (IMAGE_EXTENSIONS.has(lower)) return true;
    return !BINARY_EXTENSIONS.has(lower);
  }
</script>

<div class="tree-node-wrapper">
  {#if node.is_dir}
    <div
      class="node folder"
      class:drop-target={isDragOver}
      style="padding-left: {level * 14 + 8}px;"
      role="button"
      tabindex="0"
      draggable="true"
      on:dragstart={handleDragStart}
      on:dragover={handleDragOver}
      on:dragleave={handleDragLeave}
      on:drop={handleDrop}
      on:click={() => onToggleFolder(node.path)}
      on:keydown={(e) => {
        if (e.key === 'Enter') onToggleFolder(node.path);
        else handleNodeKeyDown(e);
      }}
      on:contextmenu|preventDefault|stopPropagation={(e) => onContextMenu ? onContextMenu(e, node) : onCopyContext && onCopyContext(node)}
    >
      <span class="chevron">
        {#if expandedFolders[node.path]}
          <ChevronDown size={14} />
        {:else}
          <ChevronRight size={14} />
        {/if}
      </span>
      <span class="folder-icon">
        {#if expandedFolders[node.path]}
          <FolderOpen size={15} color="#eab308" />
        {:else}
          <Folder size={15} color="#eab308" />
        {/if}
      </span>
      <span class="node-name" title={node.name}>{node.name}</span>

      {#if folderHasChanges}
        <span class="git-folder-dot" title="Contém arquivos alterados no Git"></span>
      {/if}

      <!-- Ações ao passar o mouse na pasta -->
      <span class="node-actions" role="toolbar" tabindex="-1" on:click|stopPropagation on:keydown|stopPropagation>
        <button
          class="item-act-btn"
          title="Copiar Contexto da Pasta"
          on:click={() => {
            if (onCopyContext) onCopyContext(node);
          }}
        >
          <Sparkles size={12} color="#cba6f7" />
        </button>
        <button
          class="item-act-btn"
          title="Novo arquivo nesta pasta"
          on:click={() => onCreateInFolder(node.path, false)}
        >
          <FilePlus size={12} />
        </button>
        <button
          class="item-act-btn"
          title="Nova subpasta"
          on:click={() => onCreateInFolder(node.path, true)}
        >
          <FolderPlus size={12} />
        </button>
        <button
          class="item-act-btn"
          title="Abrir terminal aqui"
          on:click={() => onOpenTerminalInFolder(node.path)}
        >
          <TerminalSquare size={12} />
        </button>
        <button
          class="item-act-btn"
          title="Renomear pasta"
          on:click={() => onRenameEntry(node.path, node.name)}
        >
          <Pencil size={12} />
        </button>
        <button
          class="item-act-btn danger"
          title="Excluir pasta"
          on:click={() => onDeleteEntry(node.path, node.name, true)}
        >
          <Trash2 size={12} />
        </button>
      </span>
    </div>

    <!-- Recursão para subitens -->
    {#if expandedFolders[node.path] && node.children}
      <div class="nested-tree">
        {#each node.children as child (child.path)}
          <svelte:self
            node={child}
            level={level + 1}
            {currentFolderPath}
            {gitStatusMap}
            {gitChangedDirIndex}
            {expandedFolders}
            {onToggleFolder}
            {onOpenFile}
            {onDeleteEntry}
            {onRenameEntry}
            {onCreateInFolder}
            {onOpenTerminalInFolder}
            {onCopyContext}
            {onDuplicateEntry}
            {onMoveEntry}
            {onContextMenu}
            {onOpenFileDiff}
          />
        {/each}
      </div>
    {/if}
  {:else}
    <div
      class="node file"
      class:disabled={!isViewable(node.extension)}
      style="padding-left: {level * 14 + 22}px;"
      role="button"
      tabindex="0"
      draggable="true"
      on:dragstart={handleDragStart}
      on:click={() => isViewable(node.extension) && onOpenFile(node.path, node.name)}
      on:keydown={(e) => {
        if (e.key === 'Enter') isViewable(node.extension) && onOpenFile(node.path, node.name);
        else handleNodeKeyDown(e);
      }}
      on:contextmenu|preventDefault|stopPropagation={(e) => onContextMenu ? onContextMenu(e, node) : onCopyContext && onCopyContext(node)}
    >
      <svelte:component
        this={getFileIcon(node.extension)}
        size={14}
        color={getFileIconColor(node.extension)}
      />
      <span class="node-name" title={node.name}>{node.name}</span>

      {#if fileGitStatus}
        <button
          type="button"
          class="git-status-badge"
          class:git-staged={fileGitStatus.staged}
          class:git-untracked={!fileGitStatus.staged && fileGitStatus.status === 'untracked'}
          class:git-deleted={!fileGitStatus.staged && fileGitStatus.status === 'deleted'}
          class:git-modified={!fileGitStatus.staged && fileGitStatus.status !== 'untracked' && fileGitStatus.status !== 'deleted'}
          title={fileGitStatus.staged
            ? 'Pronto para commit (staged) — Clique para ver diff'
            : fileGitStatus.status === 'untracked'
              ? 'Arquivo novo não rastreado — Clique para ver diff'
              : fileGitStatus.status === 'deleted'
                ? 'Arquivo removido — Clique para ver diff'
                : 'Alterado (não commitado) — Clique para ver diff'}
          on:click|stopPropagation={() => {
            if (onOpenFileDiff && relativeGitPath) onOpenFileDiff(relativeGitPath);
          }}
        >
          <span class="git-dot"></span>
          <span class="git-letter">
            {fileGitStatus.staged
              ? 'S'
              : fileGitStatus.status === 'untracked'
                ? 'U'
                : fileGitStatus.status === 'deleted'
                  ? 'D'
                  : 'M'}
          </span>
        </button>
      {/if}

      <!-- Ações ao passar o mouse no arquivo -->
      <span class="node-actions" role="toolbar" tabindex="-1" on:click|stopPropagation on:keydown|stopPropagation>
        {#if isViewable(node.extension) && !BINARY_EXTENSIONS.has((node.extension || '').toLowerCase())}
          <button
            class="item-act-btn"
            title="Copiar Contexto do Arquivo"
            on:click={() => {
              if (onCopyContext) onCopyContext(node);
            }}
          >
            <Sparkles size={12} color="#cba6f7" />
          </button>
        {/if}
        <button
          class="item-act-btn"
          title="Renomear arquivo"
          on:click={() => onRenameEntry(node.path, node.name)}
        >
          <Pencil size={12} />
        </button>
        <button
          class="item-act-btn danger"
          title="Excluir arquivo"
          on:click={() => onDeleteEntry(node.path, node.name, false)}
        >
          <Trash2 size={12} />
        </button>
      </span>
    </div>
  {/if}
</div>

<style>
  .tree-node-wrapper {
    display: flex;
    flex-direction: column;
    width: 100%;
  }

  .node {
    display: flex;
    align-items: center;
    gap: 6px;
    height: 27px;
    padding-right: 8px;
    font-size: 12px;
    color: var(--veu-text-color);
    cursor: pointer;
    border-radius: 4px;
    transition: background-color 0.12s;
    user-select: none;
    position: relative;
  }

  .node:hover {
    background-color: var(--veu-active-item-bg);
  }

  .node.folder.drop-target {
    background-color: rgba(203, 166, 247, 0.22) !important;
    outline: 1.5px dashed var(--veu-h1-color, #cba6f7);
    outline-offset: -1px;
  }

  .node.disabled {
    opacity: 0.45;
    cursor: default;
  }

  .chevron {
    display: flex;
    align-items: center;
    opacity: 0.6;
    width: 14px;
  }

  .folder-icon {
    display: flex;
    align-items: center;
  }

  .node-name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .node-actions {
    display: none;
    align-items: center;
    gap: 2px;
    margin-left: auto;
  }

  .node:hover .node-actions {
    display: flex;
  }

  .node:hover .git-status-badge,
  .node:hover .git-folder-dot {
    display: none;
  }

  .git-folder-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background-color: #f59e0b;
    flex-shrink: 0;
    margin-left: auto;
    opacity: 0.85;
  }

  .git-status-badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    margin-left: auto;
    padding: 1px 4px;
    border-radius: 4px;
    border: none;
    background: transparent;
    font-family: 'JetBrains Mono', 'Fira Code', monospace;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
    flex-shrink: 0;
    line-height: 1;
  }

  .git-status-badge .git-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background-color: currentColor;
  }

  .git-status-badge.git-modified {
    color: #f59e0b;
  }

  .git-status-badge.git-untracked {
    color: #4ade80;
  }

  .git-status-badge.git-deleted {
    color: #f87171;
  }

  .git-status-badge.git-staged {
    color: #38bdf8;
  }

  .git-status-badge:hover {
    background-color: rgba(255, 255, 255, 0.08);
  }

  .item-act-btn {
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 3px;
    opacity: 0.7;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: opacity 0.12s, background-color 0.12s, color 0.12s;
  }

  .item-act-btn:hover {
    opacity: 1;
    background-color: rgba(255, 255, 255, 0.12);
  }

  .item-act-btn.danger:hover {
    color: #ef4444;
    background-color: rgba(239, 68, 68, 0.15);
  }

  .nested-tree {
    display: flex;
    flex-direction: column;
    width: 100%;
  }
</style>
