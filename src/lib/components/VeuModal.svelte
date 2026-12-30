<script context="module" lang="ts">
  export type ModalType = 'prompt' | 'confirm' | 'alert' | 'choice';
</script>

<script lang="ts">
  import { tick, onMount } from 'svelte';
  import {
    AlertTriangle,
    Info,
    HelpCircle,
    FileText,
    Folder,
    Edit3,
    X,
    Check
  } from 'lucide-svelte';

  export let visible: boolean = false;
  export let type: ModalType = 'confirm';
  export let title: string = '';
  export let message: string = '';
  export let defaultValue: string = '';
  export let placeholder: string = '';
  export let confirmText: string = 'Confirmar';
  export let alternateText: string = '';
  export let cancelText: string = 'Cancelar';
  export let danger: boolean = false;
  export let iconType: 'file' | 'folder' | 'edit' | 'warning' | 'info' | 'question' = 'question';
  export let mode: 'dialog' | 'shell' = 'dialog';
  export let shellLabel: string = '';
  export let shellAlign: 'center' | 'top' = 'center';
  export let topOffset: string = '60px';
  export let zIndex: number = 99999;
  export let onClose: () => void = () => {};

  export let onConfirm: (value?: string) => void = () => {};
  export let onAlternate: () => void = () => {};
  export let onCancel: () => void = () => {};

  let inputValue: string = '';
  let inputEl: HTMLInputElement | null = null;
  let dialogEl: HTMLDivElement | null = null;

  let prevVisible = false;
  $: if (visible && !prevVisible && mode === 'dialog') {
    prevVisible = true;
    inputValue = defaultValue || '';
    tick().then(() => {
      if (type === 'prompt' && inputEl) {
        inputEl.focus();
        // Seleciona o nome sem a extensão para facilitar digitação
        const dotIdx = inputValue.lastIndexOf('.');
        if (dotIdx > 0) {
          inputEl.setSelectionRange(0, dotIdx);
        } else {
          inputEl.select();
        }
      } else if (dialogEl) {
        dialogEl.focus();
      }
    });
  } else if (!visible && prevVisible) {
    prevVisible = false;
  }

  function handleKeydown(e: KeyboardEvent) {
    if (!visible) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      // Capture phase (see svelte:window below): focused xterm and nested
      // stopPropagation shields swallow the bubble phase, so shell Escape
      // must arrive via capture and consume the event like AiLaunch always did.
      if (mode === 'shell') {
        e.stopPropagation();
        onClose();
      } else handleCancel();
    } else if (e.key === 'Enter' && mode === 'dialog' && type !== 'choice') {
      // Em 'choice' o Enter só vale no botão focado: uma tecla em curso no editor não decide
      e.preventDefault();
      handleConfirm();
    }
  }

  function handleConfirm() {
    if (type === 'prompt') {
      const trimmed = inputValue.trim();
      onConfirm(trimmed);
    } else {
      onConfirm();
    }
  }

  function handleCancel() {
    onCancel();
  }

  function handleBackdropClick(e: MouseEvent) {
    if (e.target === e.currentTarget) {
      if (mode === 'shell') onClose();
      else handleCancel();
    }
  }
</script>

<svelte:window on:keydown|capture={handleKeydown} />

{#if visible && mode === 'dialog'}
  <div
    class="veu-modal-backdrop"
    on:click={handleBackdropClick}
    role="presentation"
  >
    <div
      class="veu-modal-card"
      class:danger-card={danger}
      bind:this={dialogEl}
      role="dialog"
      aria-modal="true"
      aria-labelledby="veu-modal-title"
      tabindex="-1"
    >
      <!-- Cabeçalho com Ícone e Fechar -->
      <div class="modal-header">
        <div class="header-left">
          <div class="icon-badge" class:danger={danger}>
            {#if iconType === 'file'}
              <FileText size={18} />
            {:else if iconType === 'folder'}
              <Folder size={18} />
            {:else if iconType === 'edit'}
              <Edit3 size={18} />
            {:else if iconType === 'warning' || danger}
              <AlertTriangle size={18} />
            {:else if iconType === 'info'}
              <Info size={18} />
            {:else}
              <HelpCircle size={18} />
            {/if}
          </div>
          <h2 id="veu-modal-title" class="modal-title">{title}</h2>
        </div>
        <button
          type="button"
          class="btn-close"
          title="Fechar (Esc)"
          on:click={handleCancel}
          aria-label="Fechar"
        >
          <X size={16} />
        </button>
      </div>

      <!-- Corpo da Mensagem / Input -->
      <div class="modal-body">
        {#if message}
          <p class="modal-message">{message}</p>
        {/if}

        {#if type === 'prompt'}
          <div class="input-wrapper">
            <input
              type="text"
              class="modal-input"
              bind:this={inputEl}
              bind:value={inputValue}
              {placeholder}
              spellcheck="false"
              autocomplete="off"
            />
          </div>
        {/if}
      </div>

      <!-- Rodapé de Ações -->
      <div class="modal-footer">
        {#if type !== 'alert'}
          <button
            type="button"
            class="modal-btn btn-secondary"
            on:click={handleCancel}
          >
            {cancelText}
          </button>
        {/if}
        {#if type === 'choice' && alternateText}
          <button type="button" class="modal-btn btn-secondary" on:click={onAlternate}>
            {alternateText}
          </button>
        {/if}
        <button
          type="button"
          class="modal-btn btn-primary"
          class:btn-danger={danger}
          on:click={handleConfirm}
        >
          <Check size={14} />
          <span>{confirmText}</span>
        </button>
      </div>
    </div>
  </div>
{/if}

{#if visible && mode === 'shell'}
  <div
    class="veu-modal-backdrop"
    class:top-align={shellAlign === 'top'}
    style="z-index: {zIndex}; {shellAlign === 'top' ? `padding-top: ${topOffset};` : ''}"
    on:click={handleBackdropClick}
    role="presentation"
  >
    <div
      class="veu-modal-shell-card"
      role="dialog"
      aria-modal="true"
      aria-label={shellLabel}
      tabindex="-1"
    >
      <slot />
    </div>
  </div>
{/if}

<style>
  .veu-modal-backdrop.top-align {
    align-items: flex-start;
  }

  .veu-modal-shell-card {
    position: relative;
    display: flex;
    flex-direction: column;
    outline: none;
    min-width: 0;
    max-width: 100%;
  }

  .veu-modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 99999;
    display: flex;
    align-items: center;
    justify-content: center;
    background-color: rgba(10, 8, 16, 0.72);
    backdrop-filter: blur(5px);
    -webkit-backdrop-filter: blur(5px);
    animation: fadeIn 0.15s ease-out;
  }

  @keyframes fadeIn {
    from {
      opacity: 0;
    }
    to {
      opacity: 1;
    }
  }

  .veu-modal-card {
    position: relative;
    width: 90%;
    max-width: 440px;
    background-color: var(--veu-bg-sidebar, #181825);
    border: 1px solid var(--veu-border-color, #313244);
    border-radius: 10px;
    box-shadow:
      0 16px 36px rgba(0, 0, 0, 0.55),
      0 0 0 1px rgba(255, 255, 255, 0.05);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    outline: none;
    animation: scaleUp 0.15s cubic-bezier(0.16, 1, 0.3, 1);
  }

  .veu-modal-card.danger-card {
    border-color: rgba(243, 139, 168, 0.4);
  }

  @keyframes scaleUp {
    from {
      opacity: 0;
      transform: scale(0.96) translateY(-8px);
    }
    to {
      opacity: 1;
      transform: scale(1) translateY(0);
    }
  }

  .modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px;
    border-bottom: 1px solid var(--veu-border-color, #313244);
    background-color: rgba(0, 0, 0, 0.15);
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .icon-badge {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background-color: rgba(203, 166, 247, 0.15);
    color: var(--veu-h1-color, #cba6f7);
    flex-shrink: 0;
  }

  .icon-badge.danger {
    background-color: rgba(243, 139, 168, 0.15);
    color: #f38ba8;
  }

  .modal-title {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--veu-text-color, #cdd6f4);
    line-height: 1.3;
  }

  .btn-close {
    background: transparent;
    border: none;
    color: var(--veu-text-color, #cdd6f4);
    opacity: 0.6;
    padding: 4px;
    border-radius: 4px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.15s ease;
  }

  .btn-close:hover {
    opacity: 1;
    background-color: rgba(255, 255, 255, 0.1);
  }

  .modal-body {
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .modal-message {
    margin: 0;
    font-size: 13.5px;
    line-height: 1.5;
    color: var(--veu-text-color, #cdd6f4);
    opacity: 0.9;
  }

  .input-wrapper {
    position: relative;
    width: 100%;
  }

  .modal-input {
    width: 100%;
    box-sizing: border-box;
    padding: 9px 12px;
    border-radius: 6px;
    border: 1px solid var(--veu-border-color, #313244);
    background-color: var(--veu-bg-editor, #1e1e2e);
    color: var(--veu-text-color, #cdd6f4);
    font-family: inherit;
    font-size: 13.5px;
    outline: none;
    transition:
      border-color 0.15s ease,
      box-shadow 0.15s ease;
  }

  .modal-input:focus {
    border-color: var(--veu-h1-color, #cba6f7);
    box-shadow: 0 0 0 2px rgba(203, 166, 247, 0.2);
  }

  .modal-footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 12px 16px;
    background-color: rgba(0, 0, 0, 0.12);
    border-top: 1px solid var(--veu-border-color, #313244);
  }

  .modal-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 7px 14px;
    border-radius: 6px;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
    border: 1px solid transparent;
  }

  .btn-secondary {
    background-color: transparent;
    border-color: var(--veu-border-color, #313244);
    color: var(--veu-text-color, #cdd6f4);
  }

  .btn-secondary:hover {
    background-color: rgba(255, 255, 255, 0.08);
  }

  .btn-primary {
    background-color: var(--veu-h1-color, #cba6f7);
    color: #11111b;
    font-weight: 600;
  }

  .btn-primary:hover {
    filter: brightness(1.1);
    box-shadow: 0 2px 8px rgba(203, 166, 247, 0.35);
  }

  .btn-danger {
    background-color: #f38ba8 !important;
    color: #11111b !important;
    font-weight: 600 !important;
  }

  .btn-danger:hover {
    filter: brightness(1.1);
    box-shadow: 0 2px 8px rgba(243, 139, 168, 0.4) !important;
  }
</style>
