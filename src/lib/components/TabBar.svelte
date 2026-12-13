<script lang="ts">
  import { X, FileText, FileQuestion, Image } from 'lucide-svelte';
  import VeuMdIcon from './VeuMdIcon.svelte';
  import { getFileIcon, getFileIconColor, isViewable } from '../fileIcon';
  import type { TabItem } from '../types';

  export let tabs: TabItem[] = [];
  export let activeTabId: string | null = null;
  export let onSelectTab: (id: string) => void;
  export let onCloseTab: (id: string) => void;

  function getTabIcon(tab: TabItem) {
    const ext = (tab.title || '').toLowerCase().split('.').pop() || '';
    if (ext === 'txt' || ext === 'log') return FileText;
    if (tab.isMarkdown || ext === 'md' || ext === 'markdown') return VeuMdIcon;
    if (tab.isImage) return Image;
    if (!isViewable(ext)) return FileQuestion;
    return getFileIcon(ext);
  }

  function getTabIconColor(tab: TabItem): string {
    const ext = (tab.title || '').toLowerCase().split('.').pop() || '';
    if (ext === 'txt' || ext === 'log') return '#94a3b8';
    if (tab.isMarkdown || ext === 'md' || ext === 'markdown') return '#ab47bc';
    if (tab.isImage) return '#a78bfa';
    if (!isViewable(ext)) return 'var(--veu-text-color)';
    return getFileIconColor(ext);
  }
</script>

<div class="tabbar">
  {#each tabs as tab (tab.id)}
    <div
      class="tab"
      class:active={tab.id === activeTabId}
      role="button"
      tabindex="0"
      on:click={() => onSelectTab(tab.id)}
      on:keydown={(e) => e.key === 'Enter' && onSelectTab(tab.id)}
    >
      <span class="icon">
        <svelte:component
          this={getTabIcon(tab)}
          size={14}
          color={getTabIconColor(tab)}
        />
      </span>
      <span class="title" title={tab.path}>{tab.title}</span>

      {#if tab.isDirty}
        <span class="dirty-indicator" title="Não salvo"></span>
      {/if}

      <button
        class="close-btn"
        title="Fechar aba"
        on:click|stopPropagation={() => onCloseTab(tab.id)}
      >
        <X size={13} />
      </button>
    </div>
  {/each}
</div>

<style>
  .tabbar {
    display: flex;
    align-items: center;
    height: 35px;
    background-color: var(--veu-bg-app);
    border-bottom: 1px solid var(--veu-border-color);
    overflow-x: auto;
    user-select: none;
  }

  .tab {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 0 12px;
    height: 100%;
    background-color: transparent;
    color: var(--veu-text-color);
    opacity: 0.7;
    border-right: 1px solid var(--veu-border-color);
    font-size: 13px;
    cursor: pointer;
    transition: background-color 0.15s, color 0.15s, opacity 0.15s;
    white-space: nowrap;
    max-width: 220px;
  }

  .tab:hover {
    background-color: var(--veu-active-item-bg);
    opacity: 1;
    color: var(--veu-text-color);
  }

  .tab.active {
    background-color: var(--veu-bg-editor);
    color: var(--veu-text-color);
    opacity: 1;
    border-top: 2px solid var(--veu-h1-color);
  }

  .icon {
    display: flex;
    align-items: center;
  }

  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .dirty-indicator {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background-color: var(--veu-h1-color);
  }

  .close-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    border-radius: 3px;
    background: transparent;
    border: none;
    color: inherit;
    cursor: pointer;
    margin-left: 2px;
    opacity: 0.6;
  }

  .close-btn:hover {
    background-color: var(--veu-active-item-bg);
    opacity: 1;
  }
</style>

