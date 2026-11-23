<script lang="ts">
  import { onMount } from 'svelte';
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
    RefreshCw,
    Search,
    FileSearch,
    ListTree,
    FolderX,
    X,
    Sparkles,
    Link2,
    Lock,
    Unlock
  } from 'lucide-svelte';
  import FileTreeNode from './FileTreeNode.svelte';
  import FileContextMenu from './FileContextMenu.svelte';
  import VeuMdIcon from './VeuMdIcon.svelte';
  import type { FileNode, HeadingItem } from '../types';
  import type { BacklinkItem } from '../utils/backlinkScanner';
  import { extractTasksFromMarkdown, taskLockStore, type LockedTask } from '../stores/taskLockStore';

  export let fileTree: FileNode[] = [];
  export let currentFolderPath: string = '';
  export let headings: HeadingItem[] = [];
  export let backlinks: BacklinkItem[] = [];
  export let activeDocumentContent: string = '';
  export let activeDocumentPath: string = '';
  export let onOpenFile: (path: string, name: string) => void;
  export let onOpenFolder: () => void = () => {};
  export let onCloseFolder: () => void = () => {};
  export let onCreateFile: () => void;
  export let onCreateFolder: () => void;
  export let onRefreshTree: () => void;
  export let onOpenTerminalInFolder: (path: string) => void;
  export let onJumpToHeading: (pos: number) => void;
  export let onDeleteEntry: (path: string, name: string, isDir: boolean) => void = () => {};
  export let onRenameEntry: (path: string, currentName: string) => void = () => {};
  export let onCreateInFolder: (folderPath: string, isDir: boolean) => void = () => {};
  export let onCopyContext: ((node: FileNode) => void) | undefined = undefined;
  export let onOpenAiWithFile: ((node: FileNode) => void) | undefined = undefined;
  export let onDuplicateEntry: ((path: string) => void) | undefined = undefined;
  export let onMoveEntry: ((sourcePath: string, targetFolderPath: string) => void) | undefined = undefined;
  export let onOpenTemplates: (() => void) | undefined = undefined;
  export let onQuickOpen: (() => void) | undefined = undefined;
  export let onGlobalSearch: (() => void) | undefined = undefined;

  let activeTab: 'explorer' | 'outline' = 'explorer';
  let searchQuery = '';
  let expandedFolders: Record<string, boolean> = {};
  let isRefreshing: boolean = false;
  let contextMenu: { x: number; y: number; node: FileNode } | null = null;
  let isRootDragOver = false;
  let activeLockedTask: LockedTask | null = null;
  taskLockStore.subscribe((val) => {
    activeLockedTask = val;
  });
  $: documentTasks = extractTasksFromMarkdown(activeDocumentContent, activeDocumentPath);

  function handleRootDragOver(e: DragEvent) {
    if (!currentFolderPath) return;
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    isRootDragOver = true;
  }

  function handleRootDragLeave(e: DragEvent) {
    if (e.currentTarget === e.target) {
      isRootDragOver = false;
    }
  }

  function handleRootDrop(e: DragEvent) {
    e.preventDefault();
    isRootDragOver = false;
    if (!currentFolderPath) return;
    const sourcePath = e.dataTransfer?.getData('application/x-veu-node-path') || e.dataTransfer?.getData('text/plain');
    if (!sourcePath || !onMoveEntry) return;
    onMoveEntry(sourcePath, currentFolderPath);
  }

  async function handleRefreshClick() {
    if (isRefreshing) return;
    isRefreshing = true;
    try {
      if (onRefreshTree) {
        await onRefreshTree();
      }
    } finally {
      setTimeout(() => {
        isRefreshing = false;
      }, 550);
    }
  }

  // Redimensionamento interativo da barra lateral (180px a 600px)
  let sidebarWidth = 260;
  let isResizing = false;

  onMount(() => {
    const saved = localStorage.getItem('veu_sidebar_width');
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 180 && parsed <= 600) {
        sidebarWidth = parsed;
      }
    }
  });

  function startResizing(e: MouseEvent) {
    e.preventDefault();
    isResizing = true;

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!isResizing) return;
      // 48px corresponde à barra fina de projetos fixa à esquerda
      const newWidth = Math.min(600, Math.max(180, moveEvent.clientX - 48));
      sidebarWidth = newWidth;
    };

    const onMouseUp = () => {
      if (isResizing) {
        isResizing = false;
        localStorage.setItem('veu_sidebar_width', String(sidebarWidth));
      }
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  function resetWidth() {
    sidebarWidth = 260;
    localStorage.setItem('veu_sidebar_width', '260');
  }

  function toggleFolder(path: string) {
    expandedFolders[path] = !expandedFolders[path];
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

  function getFileIcon(ext?: string) {
    if (!ext) return FileQuestion;
    const lower = ext.toLowerCase();
    if (lower === 'md' || lower === 'markdown') return VeuMdIcon;
    if (lower === 'html' || lower === 'htm') return FileCode;
    if (lower === 'json' || lower === 'jsonc') return FileJson;
    if (['css', 'scss', 'sass', 'less'].includes(lower)) return FileCode;
    if (['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'mts', 'cts'].includes(lower)) return FileCode2;
    if (IMAGE_EXTENSIONS.has(lower)) return Image;
    if (lower === 'txt' || lower === 'log') return FileText;
    if (BINARY_EXTENSIONS.has(lower)) return File;
    return FileQuestion;
  }

  function isViewable(ext?: string): boolean {
    if (!ext) return true;
    const lower = ext.toLowerCase();
    if (IMAGE_EXTENSIONS.has(lower)) return true;
    return !BINARY_EXTENSIONS.has(lower);
  }

  function filterTree(nodes: FileNode[], query: string): FileNode[] {
    if (!query) return nodes;
    const q = query.toLowerCase();
    return nodes
      .map((node) => {
        if (node.is_dir) {
          const filteredChildren = node.children ? filterTree(node.children, q) : [];
          if (filteredChildren.length > 0 || node.name.toLowerCase().includes(q)) {
            return { ...node, children: filteredChildren };
          }
          return null;
        } else if (node.name.toLowerCase().includes(q)) {
          return node;
        }
        return null;
      })
      .filter(Boolean) as FileNode[];
  }

  $: displayedTree = filterTree(fileTree, searchQuery);

  let prevFolderPath = currentFolderPath;
  $: if (currentFolderPath !== prevFolderPath) {
    prevFolderPath = currentFolderPath;
    searchQuery = '';
    expandedFolders = {};
  }
</script>

<aside class="sidebar" style="width: {sidebarWidth}px;">
  <!-- Cabeçalho de Ponta a Ponta do Sidebar -->
  <div class="sidebar-top-header">
    <div class="header-left">
      <span class="explorer-brand-title">Workspace</span>
    </div>

    <div class="header-right">
      {#if onGlobalSearch}
        <button
          class="header-action-btn search-quick-btn"
          title="Busca Global no Workspace (Ctrl+Shift+F)"
          on:click={onGlobalSearch}
          aria-label="Busca Global"
        >
          <FileSearch size={14} />
        </button>
      {/if}
      {#if onQuickOpen}
        <button
          class="header-action-btn search-quick-btn"
          title="Localizador Rápido no Projeto (Ctrl+P)"
          on:click={onQuickOpen}
          aria-label="Buscar Arquivos"
        >
          <Search size={14} />
        </button>
      {/if}
    </div>
  </div>

  <!-- Abas do Sidebar: Explorer vs Sumário -->
  <div class="sidebar-tabs">
    <button
      class="tab-btn"
      class:active={activeTab === 'explorer'}
      on:click={() => (activeTab = 'explorer')}
    >
      <Folder size={14} />
      <span>Arquivos</span>
    </button>
    <button
      class="tab-btn"
      class:active={activeTab === 'outline'}
      on:click={() => (activeTab = 'outline')}
    >
      <ListTree size={14} />
      <span>Sumário</span>
    </button>
  </div>

  {#if activeTab === 'explorer'}
    <!-- Barra de Ferramentas do Explorer -->
    <div class="toolbar">
      <div class="folder-title" title={currentFolderPath || 'Nenhuma Pasta Aberta'}>
        <span>{currentFolderPath ? currentFolderPath.split(/[\\/]/).pop() : 'Nenhuma Pasta'}</span>
      </div>
      <div class="actions">
        {#if currentFolderPath}
          <button class="action-btn" title="Novo Arquivo (.md)" on:click={onCreateFile}>
            <FilePlus size={14} />
          </button>
          {#if onOpenTemplates}
            <button class="action-btn" title="Novo a partir de Modelo (Template)" on:click={onOpenTemplates}>
              <Sparkles size={13} />
            </button>
          {/if}
          <button class="action-btn" title="Nova Pasta" on:click={onCreateFolder}>
            <FolderPlus size={14} />
          </button>
          <button
            class="action-btn"
            class:is-refreshing={isRefreshing}
            title={isRefreshing ? "Atualizando..." : "Atualizar Árvore"}
            on:click={handleRefreshClick}
            disabled={isRefreshing}
          >
            <span class="refresh-icon" class:spin-animation={isRefreshing}>
              <RefreshCw size={13} />
            </span>
          </button>
          <button class="action-btn close-folder-btn" title="Fechar Projeto" on:click={onCloseFolder}>
            <X size={14} />
          </button>
        {/if}
      </div>
    </div>

    {#if !currentFolderPath}
      <!-- Estado quando nenhuma pasta está aberta -->
      <div class="no-folder-panel">
        <div class="no-folder-icon-wrapper">
          <FolderOpen size={36} />
        </div>
        <div class="no-folder-title">Nenhuma pasta aberta</div>
        <p class="no-folder-desc">
          Para começar, selecione uma pasta para ler o diretório e criar ou editar documentos.
        </p>
        <button class="open-folder-cta" on:click={onOpenFolder}>
          <FolderOpen size={14} />
          <span>Selecionar Pasta</span>
        </button>
      </div>
    {:else}
      <!-- Campo de Busca -->
      <div class="search-box">
        <Search size={13} />
        <input type="text" placeholder="Filtrar arquivos..." bind:value={searchQuery} />
      </div>

      <!-- Lista em Árvore -->
      <div
        class="tree-container"
        class:drop-target={isRootDragOver}
        on:dragover={handleRootDragOver}
        on:dragleave={handleRootDragLeave}
        on:drop={handleRootDrop}
        role="region"
        aria-label="Árvore de arquivos"
      >
        {#if displayedTree.length === 0}
          <div class="empty-state">
            <span>Nenhum arquivo encontrado</span>
          </div>
        {:else}
          {#each displayedTree as item (item.path)}
            <FileTreeNode
              node={item}
              level={0}
              {expandedFolders}
              onToggleFolder={toggleFolder}
              {onOpenFile}
              {onDeleteEntry}
              {onRenameEntry}
              {onCreateInFolder}
              {onOpenTerminalInFolder}
              {onCopyContext}
              {onOpenAiWithFile}
              {onDuplicateEntry}
              {onMoveEntry}
              onContextMenu={(e, node) => (contextMenu = { x: e.clientX, y: e.clientY, node })}
            />
          {/each}
        {/if}
      </div>

      {#if contextMenu}
        <FileContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          node={contextMenu.node}
          {currentFolderPath}
          onClose={() => (contextMenu = null)}
          {onOpenFile}
          {onCreateInFolder}
          {onRenameEntry}
          {onDeleteEntry}
          onDuplicateEntry={(path) => {
            if (onDuplicateEntry) onDuplicateEntry(path);
          }}
          {onOpenTerminalInFolder}
          onCopyContext={(node) => {
            if (onCopyContext) onCopyContext(node);
          }}
          onOpenAiWithFile={(node) => {
            if (onOpenAiWithFile) onOpenAiWithFile(node);
          }}
        />
      {/if}
  {/if}
{:else}
  <!-- Sumário do Documento Aberto -->
    <div class="outline-container">
      <div class="outline-header">Índice do Documento</div>
      {#if headings.length === 0}
        <div class="empty-state">Nenhum título (H1..H6) encontrado no documento.</div>
      {:else}
        {#each headings as h}
          <div
            class="outline-item"
            style="padding-left: {(h.level - 1) * 14 + 10}px;"
            role="button"
            tabindex="0"
            on:click={() => onJumpToHeading(h.pos)}
            on:keydown={(e) => e.key === 'Enter' && onJumpToHeading(h.pos)}
          >
            <span class="h-badge">H{h.level}</span>
            <span class="h-text">{h.text || 'Sem título'}</span>
          </div>
        {/each}
      {/if}

      <!-- Seção de Tarefas SDD para Active Task Lock (BL-002) -->
      {#if documentTasks.length > 0}
        <div class="outline-header backlinks-section-title">
          <Lock size={12} />
          <span>Tarefas SDD ({documentTasks.length})</span>
        </div>
        <div class="tasks-lock-list">
          {#each documentTasks as task}
            {@const isLockedHere = activeLockedTask?.id === task.id && activeLockedTask?.title === task.title}
            <div class="task-lock-item" class:is-locked={isLockedHere}>
              <div class="task-lock-info">
                <span class="task-lock-id">{task.id}</span>
                <span class="task-lock-title" title={task.title}>{task.title}</span>
              </div>
              <button
                type="button"
                class="task-lock-btn"
                class:locked={isLockedHere}
                title={isLockedHere ? 'Destravar foco da tarefa' : 'Travar foco nesta tarefa (Active Task Lock)'}
                on:click={() => {
                  if (isLockedHere) {
                    taskLockStore.unlockTask();
                  } else {
                    taskLockStore.lockTask(task);
                  }
                }}
              >
                {#if isLockedHere}
                  <Unlock size={11} />
                  <span>Destravar</span>
                {:else}
                  <Lock size={11} />
                  <span>Travar</span>
                {/if}
              </button>
            </div>
          {/each}
        </div>
      {/if}

      <!-- Seção de Conexões Reversas / Backlinks (WIKI-04) -->
      <div class="outline-header backlinks-section-title">
        <Link2 size={12} />
        <span>Backlinks ({backlinks.length})</span>
      </div>
      {#if backlinks.length === 0}
        <div class="empty-state empty-backlinks">Nenhuma outra nota referencia este documento.</div>
      {:else}
        <div class="backlinks-list">
          {#each backlinks as b}
            <button class="backlink-card" on:click={() => onOpenFile(b.filePath, b.fileName)}>
              <div class="backlink-card-header">
                <FileText size={12} class="backlink-file-icon" />
                <span class="backlink-file-name">{b.fileName}</span>
                {#if b.count > 1}
                  <span class="backlink-count-pill">{b.count}</span>
                {/if}
              </div>
              {#if b.snippet}
                <div class="backlink-snippet-text">{b.snippet}</div>
              {/if}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}

  <!-- Alça de Redimensionamento Interativa (180px a 600px) -->
  <button
    type="button"
    class="sidebar-resizer"
    class:resizing={isResizing}
    on:mousedown={startResizing}
    on:dblclick={resetWidth}
    title="Arraste para redimensionar (Duplo clique para redefinir 260px)"
    aria-label="Redimensionar Barra Lateral"
    tabindex="0"
  ></button>
</aside>

<style>
  .sidebar {
    position: relative;
    display: flex;
    flex-direction: column;
    height: 100%;
    background-color: var(--veu-bg-sidebar);
    border-right: 1px solid var(--veu-border-color);
    box-shadow: 2px 0 10px rgba(0, 0, 0, 0.15);
    user-select: none;
    font-size: 13px;
    flex-shrink: 0;
    z-index: 10;
  }

  .sidebar-resizer {
    position: absolute;
    top: 0;
    right: -3px;
    width: 6px;
    height: 100%;
    cursor: col-resize;
    z-index: 25;
    background: transparent;
    border: none;
    outline: none;
    padding: 0;
    transition: background-color 0.15s ease;
  }

  .sidebar-resizer:hover,
  .sidebar-resizer.resizing {
    background: var(--veu-h1-color);
  }

  .sidebar-top-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 44px;
    padding: 0 8px;
    border-bottom: 1px solid var(--veu-border-color);
    background-color: var(--veu-bg-sidebar);
    flex-shrink: 0;
    gap: 4px;
    box-sizing: border-box;
    user-select: none;
  }

  .header-left, .header-right {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .explorer-brand-title {
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.8px;
    color: var(--veu-h1-color, #cba6f7);
    padding-left: 4px;
    opacity: 0.9;
  }

  .header-action-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 28px;
    padding: 0 7px;
    border-radius: 5px;
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    opacity: 0.8;
    transition: all 0.15s ease;
  }

  .header-action-btn:hover:not(:disabled) {
    opacity: 1;
    background-color: var(--veu-active-item-bg);
    color: var(--veu-h1-color);
  }

  .header-action-btn:disabled {
    opacity: 0.35;
    cursor: not-allowed;
  }

  .sidebar-tabs {
    display: flex;
    align-items: center;
    border-bottom: 1px solid var(--veu-border-color);
  }

  .tab-btn {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 34px;
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    opacity: 0.65;
    cursor: pointer;
    font-size: 12px;
    font-weight: 500;
  }

  .tab-btn.active {
    color: var(--veu-h1-color);
    opacity: 1;
    border-bottom: 2px solid var(--veu-h1-color);
    background-color: var(--veu-active-item-bg);
  }

  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
  }

  .folder-title {
    font-weight: 600;
    font-size: 12px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--veu-text-color);
    opacity: 0.85;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 140px;
  }

  .actions {
    display: flex;
    gap: 2px;
  }

  .action-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    border-radius: 3px;
    cursor: pointer;
    opacity: 0.7;
  }

  .action-btn:hover {
    background-color: var(--veu-active-item-bg);
    opacity: 1;
  }

  .refresh-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: transform 0.2s ease;
  }

  .refresh-icon.spin-animation {
    animation: spinRefresh 0.6s cubic-bezier(0.4, 0, 0.2, 1) infinite;
  }

  @keyframes spinRefresh {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }

  .action-btn.is-refreshing {
    opacity: 1;
    color: var(--veu-h1-color, #cba6f7);
    cursor: wait;
  }

  .action-btn.close-folder-btn {
    color: #ef4444;
    opacity: 0.9;
  }

  .action-btn.close-folder-btn:hover {
    color: #ffffff;
    background-color: #ef4444;
    opacity: 1;
  }

  .no-folder-panel {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 36px 16px;
    text-align: center;
    gap: 10px;
    flex: 1;
  }

  .no-folder-icon-wrapper {
    color: var(--veu-text-color);
    opacity: 0.45;
    margin-bottom: 2px;
  }

  .no-folder-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--veu-text-color);
  }

  .no-folder-desc {
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--veu-text-color);
    opacity: 0.75;
    margin: 0;
  }

  .open-folder-cta {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 14px;
    border-radius: 4px;
    background-color: var(--veu-h1-color);
    color: #ffffff;
    border: none;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    margin-top: 6px;
    transition: opacity 0.15s;
  }

  .open-folder-cta:hover {
    opacity: 0.9;
  }

  .search-box {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 4px 10px 8px 10px;
    padding: 4px 8px;
    border-radius: 4px;
    background-color: var(--veu-bg-app);
    border: 1px solid var(--veu-border-color);
  }

  .search-box input {
    width: 100%;
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    font-size: 12px;
    outline: none;
  }

  .tree-container, .outline-container {
    flex: 1;
    overflow-y: auto;
    padding: 4px 0;
    transition: background-color 0.15s ease, outline-color 0.15s ease;
  }

  .tree-container.drop-target {
    outline: 2px dashed var(--veu-h1-color, #cba6f7);
    outline-offset: -4px;
    background-color: var(--veu-active-item-bg, rgba(203, 166, 247, 0.05));
  }

  .empty-state {
    padding: 24px 16px;
    text-align: center;
    color: var(--veu-text-color);
    opacity: 0.5;
    font-size: 12px;
  }

  .outline-header {
    padding: 8px 12px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--veu-text-color);
    opacity: 0.7;
  }

  .outline-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    cursor: pointer;
    font-size: 12px;
    color: var(--veu-text-color);
  }

  .outline-item:hover {
    background-color: var(--veu-active-item-bg);
    color: var(--veu-h1-color);
  }

  .h-badge {
    font-size: 10px;
    font-weight: 700;
    color: var(--veu-h1-color);
    background: var(--veu-active-item-bg);
    padding: 1px 4px;
    border-radius: 3px;
  }

  .h-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .backlinks-section-title {
    margin-top: 14px;
    border-top: 1px solid var(--veu-border-color);
    padding-top: 12px;
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--veu-h2-color);
  }

  .empty-backlinks {
    padding: 12px 14px;
    font-size: 11px;
    text-align: left;
  }

  .backlinks-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 0 8px 12px 8px;
  }

  .backlink-card {
    text-align: left;
    background: transparent;
    border: 1px solid transparent;
    border-radius: 6px;
    padding: 6px 8px;
    cursor: pointer;
    color: inherit;
    display: flex;
    flex-direction: column;
    gap: 2px;
    transition: all 0.12s ease;
  }

  .backlink-card:hover {
    background-color: var(--veu-active-item-bg);
    border-color: rgba(203, 166, 247, 0.2);
  }

  .tasks-lock-list {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 0 8px 10px 8px;
  }

  .task-lock-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 6px 8px;
    border-radius: 5px;
    border: 1px solid var(--veu-border-color);
    background-color: rgba(0, 0, 0, 0.12);
  }

  .task-lock-item.is-locked {
    border-color: var(--veu-h1-color, #cba6f7);
    background-color: rgba(203, 166, 247, 0.1);
  }

  .task-lock-info {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    flex: 1;
  }

  .task-lock-id {
    font-size: 9.5px;
    font-weight: 700;
    padding: 1px 4px;
    border-radius: 3px;
    background-color: var(--veu-active-item-bg);
    color: var(--veu-h1-color, #cba6f7);
    flex-shrink: 0;
  }

  .task-lock-title {
    font-size: 11px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .task-lock-btn {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 20px;
    padding: 0 6px;
    border-radius: 3px;
    border: 1px solid var(--veu-h1-color, #cba6f7);
    background: transparent;
    color: var(--veu-h1-color, #cba6f7);
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
  }

  .task-lock-btn:hover,
  .task-lock-btn.locked {
    background-color: var(--veu-h1-color, #cba6f7);
    color: #11111b;
  }

  .backlink-card-header {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  :global(.backlink-file-icon) {
    color: var(--veu-h2-color);
    flex-shrink: 0;
  }

  .backlink-file-name {
    font-size: 11.5px;
    font-weight: 600;
    color: var(--veu-text-color);
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .backlink-count-pill {
    font-size: 9.5px;
    font-weight: 700;
    background-color: var(--veu-active-item-bg);
    color: var(--veu-h1-color);
    padding: 1px 5px;
    border-radius: 8px;
  }

  .backlink-snippet-text {
    font-size: 10.5px;
    color: var(--veu-text-color);
    opacity: 0.65;
    font-family: 'JetBrains Mono', 'Fira Code', monospace;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>

