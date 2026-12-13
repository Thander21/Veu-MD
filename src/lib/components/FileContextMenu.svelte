<script lang="ts">
  import { onMount } from 'svelte';
  import type { FileNode } from '../types';
  import { fsService } from '../services/fsService';
  import {
    FilePlus,
    FolderPlus,
    Copy,
    Edit3,
    Trash2,
    FileText,
    FolderOpen,
    TerminalSquare,
    Sparkles,
    MessageSquare,
    Files,
    GitBranch
  } from 'lucide-svelte';

  export let x: number;
  export let y: number;
  export let node: FileNode;
  export let currentFolderPath: string = '';
  export let onClose: () => void;
  export let onOpenFile: (path: string, name: string) => void = () => {};
  export let onCreateInFolder: (folderPath: string, isDir: boolean) => void = () => {};
  export let onRenameEntry: (path: string, currentName: string) => void = () => {};
  export let onDeleteEntry: (path: string, name: string, isDir: boolean) => void = () => {};
  export let onDuplicateEntry: (path: string) => void = () => {};
  export let onOpenTerminalInFolder: (path: string) => void = () => {};
  export let onCopyContext: (node: FileNode) => void = () => {};
  export let hasGitChanges: boolean = false;
  export let onOpenFileDiff: (() => void) | undefined = undefined;

  let menuEl: HTMLDivElement;
  let posX = x;
  let posY = y;

  onMount(() => {
    if (menuEl) {
      const rect = menuEl.getBoundingClientRect();
      const winW = window.innerWidth;
      const winH = window.innerHeight;

      if (x + rect.width > winW - 8) {
        posX = winW - rect.width - 8;
      }
      if (y + rect.height > winH - 8) {
        posY = winH - rect.height - 8;
      }
    }
  });

  function handleWindowKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      onClose();
    }
  }

  async function handleCopyPath() {
    try {
      await navigator.clipboard.writeText(node.path);
    } catch {}
    onClose();
  }

  async function handleCopyRelativePath() {
    let rel = node.name;
    if (currentFolderPath && node.path.startsWith(currentFolderPath)) {
      rel = node.path.slice(currentFolderPath.length).replace(/^[/\\]+/, '');
    }
    try {
      await navigator.clipboard.writeText(rel);
    } catch {}
    onClose();
  }

  async function handleRevealInExplorer() {
    try {
      await fsService.revealInExplorer(node.path);
    } catch (err) {
      console.error('Erro ao revelar no Explorer:', err);
    }
    onClose();
  }
  function runActionAndClose(action: () => void) {
    action();
    queueMicrotask(() => onClose());
  }
</script>

<svelte:window on:keydown={handleWindowKeyDown} on:mousedown={(e) => {
  if (menuEl && !menuEl.contains(e.target as Node)) {
    onClose();
  }
}} />

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div
  bind:this={menuEl}
  class="context-menu"
  style="left: {posX}px; top: {posY}px;"
  role="menu"
  tabindex="-1"
  on:mousedown|stopPropagation
  on:contextmenu|preventDefault|stopPropagation
>
  {#if node.is_dir}
    <!-- Opções de Pasta -->
    <button
      type="button"
      class="menu-item"
      role="menuitem"
      on:click={() => {
        const targetPath = node.path;
        runActionAndClose(() => onCreateInFolder(targetPath, false));
      }}
    >
      <FilePlus size={14} class="menu-icon" />
      <span>Novo Arquivo</span>
    </button>

    <button
      type="button"
      class="menu-item"
      role="menuitem"
      on:click={() => {
        const targetPath = node.path;
        runActionAndClose(() => onCreateInFolder(targetPath, true));
      }}
    >
      <FolderPlus size={14} class="menu-icon" />
      <span>Nova Pasta</span>
    </button>

    <div class="menu-separator"></div>

    <button
      type="button"
      class="menu-item"
      role="menuitem"
      on:click={() => {
        const targetPath = node.path;
        runActionAndClose(() => onOpenTerminalInFolder(targetPath));
      }}
    >
      <TerminalSquare size={14} class="menu-icon" />
      <span>Abrir no Terminal Integrado</span>
    </button>
  {:else}
    <!-- Opções de Arquivo -->
    <button
      type="button"
      class="menu-item"
      role="menuitem"
      on:click={() => {
        const targetPath = node.path;
        const targetName = node.name;
        runActionAndClose(() => onOpenFile(targetPath, targetName));
      }}
    >
      <FileText size={14} class="menu-icon" />
      <span>Abrir no Editor</span>
    </button>

    <button
      type="button"
      class="menu-item"
      role="menuitem"
      on:click={() => {
        const targetPath = node.path;
        runActionAndClose(() => onDuplicateEntry(targetPath));
      }}
    >
      <Files size={14} class="menu-icon" />
      <span>Duplicar Arquivo</span>
    </button>

    {#if hasGitChanges && onOpenFileDiff}
      <button
        type="button"
        class="menu-item"
        role="menuitem"
        on:click={() => {
          runActionAndClose(() => onOpenFileDiff?.());
        }}
      >
        <GitBranch size={14} class="menu-icon" />
        <span>Ver alterações Git</span>
      </button>
    {/if}
  {/if}

  <div class="menu-separator"></div>

  <!-- Ações Comuns de Arquivo/Pasta -->
  <button
    type="button"
    class="menu-item"
    role="menuitem"
    on:click={() => {
      const targetPath = node.path;
      const targetName = node.name;
      runActionAndClose(() => onRenameEntry(targetPath, targetName));
    }}
  >
    <Edit3 size={14} class="menu-icon" />
    <span class="flex-grow">Renomear</span>
    <span class="menu-shortcut">F2</span>
  </button>

  <button
    type="button"
    class="menu-item danger"
    role="menuitem"
    on:click={() => {
      const targetPath = node.path;
      const targetName = node.name;
      const isDir = node.is_dir;
      runActionAndClose(() => onDeleteEntry(targetPath, targetName, isDir));
    }}
  >
    <Trash2 size={14} class="menu-icon" />
    <span class="flex-grow">Excluir</span>
    <span class="menu-shortcut">Del</span>
  </button>

  <div class="menu-separator"></div>

  <button type="button" class="menu-item" role="menuitem" on:click={handleCopyPath}>
    <Copy size={14} class="menu-icon" />
    <span>Copiar Caminho</span>
  </button>

  <button type="button" class="menu-item" role="menuitem" on:click={handleCopyRelativePath}>
    <Copy size={14} class="menu-icon" />
    <span>Copiar Caminho Relativo</span>
  </button>

  <button type="button" class="menu-item" role="menuitem" on:click={handleRevealInExplorer}>
    <FolderOpen size={14} class="menu-icon" />
    <span>Revelar no Explorador de Arquivos</span>
  </button>

  <div class="menu-separator"></div>

  <!-- Ações de IA -->
  <button
    type="button"
    class="menu-item ai-action"
    role="menuitem"
    on:click={() => {
      const targetNode = node;
      runActionAndClose(() => onCopyContext(targetNode));
    }}
  >
    <Sparkles size={14} class="menu-icon sparkle-color" />
    <span>Copiar como Contexto de IA</span>
  </button>
</div>

<style>
  .context-menu {
    position: fixed;
    z-index: 10000;
    min-width: 220px;
    background-color: var(--veu-bg-secondary, #181825);
    border: 1px solid var(--veu-border-color, #313244);
    border-radius: 8px;
    box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.5), 0 8px 10px -6px rgba(0, 0, 0, 0.4);
    padding: 4px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    backdrop-filter: blur(8px);
    font-size: 12.5px;
    color: var(--veu-text-normal, #cdd6f4);
    user-select: none;
    animation: menu-appear 0.1s ease-out;
  }

  @keyframes menu-appear {
    from {
      opacity: 0;
      transform: scale(0.96);
    }
    to {
      opacity: 1;
      transform: scale(1);
    }
  }

  .menu-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 6px 10px;
    border-radius: 5px;
    background: transparent;
    border: none;
    color: inherit;
    font-size: inherit;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.12s ease, color 0.12s ease;
  }

  .menu-item:hover {
    background-color: rgba(203, 166, 247, 0.12);
    color: var(--veu-h1-color, #cba6f7);
  }

  .menu-item.danger:hover {
    background-color: rgba(239, 68, 68, 0.15);
    color: #ef4444;
  }

  .menu-item.ai-action:hover {
    background-color: rgba(203, 166, 247, 0.18);
  }

  :global(.sparkle-color) {
    color: #cba6f7 !important;
  }

  .menu-separator {
    height: 1px;
    background-color: var(--veu-border-color, #313244);
    margin: 4px 6px;
    opacity: 0.6;
  }

  .flex-grow {
    flex-grow: 1;
  }

  .menu-shortcut {
    font-size: 10.5px;
    opacity: 0.5;
    font-family: monospace;
    margin-left: auto;
  }
</style>
