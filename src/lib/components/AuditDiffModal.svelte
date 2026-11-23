<script lang="ts">
  import { onMount } from 'svelte';
  import {
    X,
    FileText,
    RotateCcw,
    RefreshCw,
    ShieldCheck,
    AlertTriangle,
    CheckCircle2,
    SlidersHorizontal
  } from 'lucide-svelte';
  import GhostDiffViewer from './GhostDiffViewer.svelte';
  import { diffAuditStore, selectedDiffItem, type FileDiffItem } from '../stores/diffAuditStore';
  import { taskLockStore, type LockedTask } from '../stores/taskLockStore';

  export let visible: boolean = false;
  export let currentFolderPath: string = '';
  export let onClose: () => void;
  export let onRollbackSuccess: ((filePath: string) => void) | undefined = undefined;
  export let onApproveAndCompleteTask: ((task: LockedTask) => void) | undefined = undefined;

  let activeLockedTask: LockedTask | null = null;
  taskLockStore.subscribe((task) => {
    activeLockedTask = task;
  });

  let pendingRollbackPath: string | null = null;
  let rollbackError: string = '';

  $: if (visible && currentFolderPath) {
    pendingRollbackPath = null;
    rollbackError = '';
    diffAuditStore.refresh(currentFolderPath);
  }

  function handleSelectFile(path: string) {
    pendingRollbackPath = null;
    rollbackError = '';
    diffAuditStore.selectFile(path);
  }

  function requestRollback(file: FileDiffItem) {
    rollbackError = '';
    diffAuditStore.selectFile(file.path);
    pendingRollbackPath = file.path;
  }

  async function confirmRollback() {
    if (!pendingRollbackPath) return;
    const targetPath = pendingRollbackPath;
    pendingRollbackPath = null;
    rollbackError = '';
    try {
      await diffAuditStore.rollback(currentFolderPath, targetPath);
      if (onRollbackSuccess) onRollbackSuccess(targetPath);
    } catch (err) {
      rollbackError = `Erro ao reverter arquivo: ${err}`;
    }
  }

  function cancelRollback() {
    pendingRollbackPath = null;
  }

  function handleRefresh() {
    diffAuditStore.refresh(currentFolderPath);
  }

  function isFileInScope(filePath: string): boolean {
    if (!activeLockedTask || activeLockedTask.allowedScope.length === 0) return true;
    return activeLockedTask.allowedScope.some((pattern) => {
      const cleanPat = pattern.replace(/^[/\\]+/, '').toLowerCase();
      const cleanFile = filePath.replace(/^[/\\]+/, '').toLowerCase();
      return cleanFile.includes(cleanPat) || cleanPat.includes(cleanFile);
    });
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      onClose();
    }
  }
</script>

<svelte:window on:keydown={handleKeyDown} />

{#if visible}
  <div class="modal-backdrop" role="dialog" aria-modal="true" tabindex="-1">
    <div class="modal-card">
      <!-- Cabeçalho -->
      <header class="modal-header">
        <div class="header-left">
          <span class="brand-icon">⚖️</span>
          <h2>Cockpit de Auditoria SDD</h2>
          <span class="impact-summary">
            <span class="badge-add">+{$diffAuditStore.totalAdditions}</span>
            <span class="badge-del">-{$diffAuditStore.totalDeletions}</span>
            <span class="badge-files">{$diffAuditStore.files.length} {$diffAuditStore.files.length === 1 ? 'arquivo' : 'arquivos'}</span>
          </span>
        </div>

        <div class="header-right">
          {#if activeLockedTask && onApproveAndCompleteTask}
            <button
              type="button"
              class="header-action-btn approve-task-btn"
              title={`Aprovar & Concluir Tarefa ${activeLockedTask.id} (marca [x] em tasks.md)`}
              on:click={() => {
                if (!activeLockedTask || !onApproveAndCompleteTask) return;
                const copy = { ...activeLockedTask };
                taskLockStore.unlockTask();
                onApproveAndCompleteTask(copy);
                onClose();
              }}
            >
              <CheckCircle2 size={13} color="#4ade80" />
              <span>Aprovar &amp; Concluir Tarefa</span>
            </button>
          {/if}
          <button class="header-action-btn" title="Atualizar Diff do Workspace" on:click={handleRefresh}>
            <span class="refresh-icon-wrapper" class:spin={$diffAuditStore.isLoading}>
              <RefreshCw size={13} />
            </span>
            <span>Atualizar</span>
          </button>
          <button class="header-close-btn" title="Fechar (Esc)" on:click={onClose}>
            <X size={15} />
          </button>
        </div>
      </header>

      <!-- Corpo da Auditoria -->
      <div class="modal-body">
        {#if $diffAuditStore.files.length === 0}
          <div class="empty-workspace-diff">
            <CheckCircle2 size={36} color="#4ade80" />
            <h3>Nenhuma alteração pendente no workspace</h3>
            <p>Todos os arquivos estão sincronizados com a árvore de versão original (árvore de trabalho limpa).</p>
          </div>
        {:else}
          <!-- Coluna Esquerda: Arquivos Modificados -->
          <aside class="files-sidebar">
            <div class="files-header">
              <span>Arquivos Alterados</span>
              <span class="files-count">{$diffAuditStore.files.length}</span>
            </div>

            <div class="files-list">
              {#each $diffAuditStore.files as file (file.path)}
                {@const inScope = isFileInScope(file.path)}
                <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
                <div
                  class="file-item"
                  class:selected={$diffAuditStore.selectedFilePath === file.path}
                  class:out-of-scope={!inScope}
                  role="button"
                  tabindex="0"
                  on:click={() => handleSelectFile(file.path)}
                  on:keydown={(e) => e.key === 'Enter' && handleSelectFile(file.path)}
                >
                  <div class="file-item-header">
                    <span class="file-status-badge status-{file.status}">
                      {file.status === 'modified' ? 'M' : file.status === 'added' ? 'A' : file.status === 'deleted' ? 'D' : '?'}
                    </span>
                    <span class="file-path" title={file.path}>{file.path}</span>
                  </div>

                  <div class="file-item-footer">
                    <span class="file-diff-counts">
                      {#if file.additions > 0}<span class="add">+{file.additions}</span>{/if}
                      {#if file.deletions > 0}<span class="del">-{file.deletions}</span>{/if}
                    </span>

                    {#if activeLockedTask}
                      {#if inScope}
                        <span class="scope-tag in-scope" title="Arquivo autorizado pela tarefa ativa">
                          <ShieldCheck size={10} />
                          <span>Escopo</span>
                        </span>
                      {:else}
                        <span class="scope-tag out-scope" title="ATENÇÃO: Arquivo alterado fora do escopo da tarefa ativa!">
                          <AlertTriangle size={10} />
                          <span>Desvio</span>
                        </span>
                      {/if}
                    {/if}

                    <button
                      type="button"
                      class="rollback-mini-btn"
                      title="Reverter alterações deste arquivo (Rollback)"
                      on:click|stopPropagation={() => requestRollback(file)}
                    >
                      <RotateCcw size={10} />
                    </button>
                  </div>
                </div>
              {/each}
            </div>
          </aside>

          <!-- Coluna Direita: Ghost Diff do Arquivo Selecionado -->
          <main class="diff-viewer-pane">
            {#if $selectedDiffItem}
              <div class="pane-toolbar">
                <div class="pane-file-title">
                  <FileText size={13} color="var(--veu-h1-color, #cba6f7)" />
                  <span class="filename">{$selectedDiffItem.path}</span>
                  <span class="status-pill status-{$selectedDiffItem.status}">{$selectedDiffItem.status}</span>
                </div>

                {#if pendingRollbackPath === $selectedDiffItem.path}
                  <div class="inline-rollback-confirm">
                    <span class="confirm-msg">Reverter alterações?</span>
                    <button type="button" class="confirm-yes-btn" on:click={confirmRollback}>Confirmar</button>
                    <button type="button" class="confirm-no-btn" on:click={cancelRollback}>Cancelar</button>
                  </div>
                {:else}
                  <button
                    type="button"
                    class="rollback-btn"
                    title="Reverter este arquivo para a versão original"
                    on:click={() => $selectedDiffItem && requestRollback($selectedDiffItem)}
                  >
                    <RotateCcw size={12} />
                    <span>Reverter Arquivo (Rollback)</span>
                  </button>
                {/if}
              </div>

              {#if rollbackError}
                <div class="rollback-error-banner">{rollbackError}</div>
              {/if}

              <div class="pane-diff-content">
                <GhostDiffViewer diffText={$selectedDiffItem.diff} fileName={$selectedDiffItem.path} />
              </div>
            {:else}
              <div class="empty-selection">
                <p>Selecione um arquivo à esquerda para visualizar o Ghost Diff.</p>
              </div>
            {/if}
          </main>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .modal-backdrop {
    position: fixed;
    inset: 0;
    background-color: rgba(0, 0, 0, 0.65);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
    padding: 24px;
    box-sizing: border-box;
  }

  .modal-card {
    display: flex;
    flex-direction: column;
    width: 90vw;
    max-width: 1150px;
    height: 82vh;
    background-color: var(--veu-bg-editor, #1e1e2e);
    border: 1px solid var(--veu-border-color, #313244);
    border-radius: 8px;
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
    overflow: hidden;
  }

  .modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 48px;
    padding: 0 16px;
    background-color: var(--veu-bg-sidebar, #181825);
    border-bottom: 1px solid var(--veu-border-color, #313244);
    user-select: none;
    flex-shrink: 0;
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .brand-icon {
    font-size: 16px;
  }

  .modal-header h2 {
    margin: 0;
    font-size: 13.5px;
    font-weight: 600;
    color: var(--veu-text-color, #cdd6f4);
  }

  .impact-summary {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 700;
  }

  .badge-add {
    color: #4ade80;
    background-color: rgba(34, 197, 94, 0.15);
    padding: 1px 6px;
    border-radius: 3px;
  }

  .badge-del {
    color: #f87171;
    background-color: rgba(239, 68, 68, 0.15);
    padding: 1px 6px;
    border-radius: 3px;
  }

  .badge-files {
    color: var(--veu-text-color, #cdd6f4);
    background-color: var(--veu-active-item-bg, #313244);
    padding: 1px 6px;
    border-radius: 3px;
    opacity: 0.8;
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .header-action-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 26px;
    padding: 0 10px;
    border-radius: 4px;
    border: 1px solid var(--veu-border-color, #313244);
    background-color: var(--veu-bg-app, #11111b);
    color: var(--veu-text-color, #cdd6f4);
    font-size: 11px;
    cursor: pointer;
    transition: all 0.12s;
  }

  .refresh-icon-wrapper {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }

  .refresh-icon-wrapper.spin {
    animation: refreshSpin 0.6s linear infinite;
  }

  @keyframes refreshSpin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }

  .header-action-btn:hover {
    background-color: var(--veu-active-item-bg, #313244);
    color: #ffffff;
  }

  .header-close-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    background: transparent;
    border: none;
    color: var(--veu-text-color, #cdd6f4);
    border-radius: 4px;
    cursor: pointer;
    opacity: 0.7;
    transition: opacity 0.12s;
  }

  .header-close-btn:hover {
    opacity: 1;
    background-color: rgba(239, 68, 68, 0.2);
    color: #ef4444;
  }

  .modal-body {
    display: flex;
    flex: 1;
    overflow: hidden;
  }

  .files-sidebar {
    width: 320px;
    min-width: 260px;
    border-right: 1px solid var(--veu-border-color, #313244);
    background-color: var(--veu-bg-sidebar, #181825);
    display: flex;
    flex-direction: column;
  }

  .files-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--veu-text-color, #cdd6f4);
    opacity: 0.6;
    border-bottom: 1px solid var(--veu-border-color, #313244);
  }

  .files-list {
    flex: 1;
    overflow-y: auto;
    padding: 4px;
  }

  .file-item {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 8px 10px;
    border-radius: 4px;
    cursor: pointer;
    margin-bottom: 2px;
    border: 1px solid transparent;
    transition: all 0.12s ease;
  }

  .file-item:hover {
    background-color: var(--veu-active-item-bg, #313244);
  }

  .file-item.selected {
    background-color: var(--veu-active-item-bg, #313244);
    border-color: var(--veu-h1-color, #cba6f7);
  }

  .file-item.out-of-scope {
    border-left: 3px solid #f59e0b;
  }

  .file-item-header {
    display: flex;
    align-items: center;
    gap: 6px;
    overflow: hidden;
  }

  .file-status-badge {
    font-size: 9px;
    font-weight: 700;
    width: 14px;
    height: 14px;
    border-radius: 2px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .status-modified { background-color: #3b82f6; color: #ffffff; }
  .status-added { background-color: #10b981; color: #ffffff; }
  .status-deleted { background-color: #ef4444; color: #ffffff; }
  .status-untracked { background-color: #f59e0b; color: #ffffff; }

  .file-path {
    font-size: 11.5px;
    font-family: monospace;
    color: var(--veu-text-color, #cdd6f4);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .file-item-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 10px;
  }

  .file-diff-counts {
    display: flex;
    gap: 6px;
    font-weight: 600;
  }

  .file-diff-counts .add { color: #4ade80; }
  .file-diff-counts .del { color: #f87171; }

  .scope-tag {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    padding: 1px 5px;
    border-radius: 3px;
    font-size: 9px;
    font-weight: 600;
  }

  .scope-tag.in-scope {
    background-color: rgba(34, 197, 94, 0.15);
    color: #4ade80;
  }

  .scope-tag.out-scope {
    background-color: rgba(245, 158, 11, 0.15);
    color: #fbbf24;
  }

  .rollback-mini-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    background: transparent;
    border: none;
    color: var(--veu-text-color, #cdd6f4);
    border-radius: 3px;
    cursor: pointer;
    opacity: 0.5;
  }

  .rollback-mini-btn:hover {
    opacity: 1;
    background-color: rgba(239, 68, 68, 0.2);
    color: #ef4444;
  }

  .diff-viewer-pane {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .pane-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 38px;
    padding: 0 12px;
    background-color: var(--veu-bg-sidebar, #181825);
    border-bottom: 1px solid var(--veu-border-color, #313244);
  }

  .pane-file-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    font-family: monospace;
    color: var(--veu-text-color, #cdd6f4);
  }

  .status-pill {
    font-size: 9.5px;
    text-transform: uppercase;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 3px;
  }

  .rollback-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 24px;
    padding: 0 10px;
    border-radius: 3px;
    border: 1px solid #ef4444;
    background-color: rgba(239, 68, 68, 0.1);
    color: #fca5a5;
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.12s;
  }

  .rollback-btn:hover {
    background-color: #ef4444;
    color: #ffffff;
  }

  .inline-rollback-confirm {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .confirm-msg {
    font-size: 11px;
    color: #fca5a5;
    font-weight: 500;
  }

  .confirm-yes-btn {
    height: 22px;
    padding: 0 8px;
    border-radius: 3px;
    border: none;
    background-color: #ef4444;
    color: #ffffff;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }

  .confirm-no-btn {
    height: 22px;
    padding: 0 8px;
    border-radius: 3px;
    border: 1px solid var(--veu-border-color, #313244);
    background: transparent;
    color: var(--veu-text-color, #cdd6f4);
    font-size: 11px;
    cursor: pointer;
  }

  .rollback-error-banner {
    padding: 6px 12px;
    background-color: rgba(239, 68, 68, 0.18);
    color: #fca5a5;
    font-size: 11px;
    border-bottom: 1px solid #ef4444;
  }

  .pane-diff-content {
    flex: 1;
    overflow: hidden;
  }

  .empty-workspace-diff, .empty-selection {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    height: 100%;
    width: 100%;
    gap: 10px;
    color: var(--veu-text-color, #cdd6f4);
    opacity: 0.65;
    text-align: center;
  }

  .empty-workspace-diff h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    color: #4ade80;
  }

  .empty-workspace-diff p {
    margin: 0;
    font-size: 12px;
    max-width: 420px;
  }
</style>
