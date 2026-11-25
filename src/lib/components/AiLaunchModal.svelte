<script lang="ts">
  import {
    AlertTriangle,
    ShieldCheck,
    Terminal,
    X
  } from 'lucide-svelte';
  import { AI_CLI_LAUNCH_MODES, type AiCliId } from '../utils/terminalContext';

  export let providerId: AiCliId | null = null;
  export let onSelectMode: (command: string) => void;
  export let onClose: () => void;

  $: config = providerId ? AI_CLI_LAUNCH_MODES[providerId] : null;

  function handleWindowKeydown(e: KeyboardEvent) {
    if (providerId && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  }
</script>

<svelte:window on:keydown|capture={handleWindowKeydown} />

{#if providerId && config}
  <div
    class="ai-launch-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label={`Iniciar ${config.name}`}
    tabindex="-1"
    on:click={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
    on:keydown={(e) => e.key === 'Escape' && onClose()}
  >
    <div class="ai-launch-card">
      <div class="ai-launch-header">
        <div class="ai-launch-title">
          <Terminal size={15} />
          <span>Iniciar {config.name}</span>
        </div>
        <button class="close-btn" title="Cancelar (Esc)" on:click={onClose}>
          <X size={14} />
        </button>
      </div>

      <p class="ai-launch-subtitle">Escolha o modo de permissão para executar no terminal:</p>

      <div class="mode-options">
        <button
          class="mode-btn normal-mode"
          on:click={() => onSelectMode(config.normalCmd)}
        >
          <div class="mode-head">
            <ShieldCheck size={15} />
            <strong>Modo Normal</strong>
            <span class="mode-badge safe">Padrão</span>
          </div>
          <code class="mode-cmd">{config.normalCmd}</code>
          <span class="mode-desc">Solicita aprovação antes de editar arquivos ou executar comandos.</span>
        </button>

        <button
          class="mode-btn full-mode"
          on:click={() => onSelectMode(config.fullPermissionCmd)}
        >
          <div class="mode-head">
            <AlertTriangle size={15} />
            <strong>Modo Full Permission</strong>
            <span class="mode-badge danger">Atenção</span>
          </div>
          <code class="mode-cmd">{config.fullPermissionCmd}</code>
          <span class="mode-warning">{config.warningNote}</span>
        </button>
      </div>

      <div class="ai-launch-footer">
        <button class="cancel-btn" on:click={onClose}>Fechar</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .ai-launch-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.55);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 60;
    backdrop-filter: blur(2px);
  }

  .ai-launch-card {
    width: min(460px, 92vw);
    background: var(--veu-bg-secondary, #181825);
    border: 1px solid var(--veu-border-color, #313244);
    border-radius: 10px;
    padding: 16px;
    box-shadow: 0 18px 48px rgba(0, 0, 0, 0.45);
    color: var(--veu-text-primary, #cdd6f4);
  }

  .ai-launch-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
  }

  .ai-launch-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    font-size: 14px;
  }

  .close-btn {
    background: transparent;
    border: none;
    color: var(--veu-text-muted, #a6adc8);
    cursor: pointer;
    padding: 4px;
    border-radius: 6px;
  }

  .close-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    color: var(--veu-text-primary, #cdd6f4);
  }

  .ai-launch-subtitle {
    margin: 0 0 12px 0;
    font-size: 12.5px;
    color: var(--veu-text-muted, #a6adc8);
  }

  .mode-options {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .mode-btn {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    width: 100%;
    text-align: left;
    padding: 12px;
    border-radius: 8px;
    border: 1px solid var(--veu-border-color, #313244);
    background: var(--veu-bg-primary, #11111b);
    color: inherit;
    cursor: pointer;
    transition: border-color 0.15s ease, background 0.15s ease;
  }

  .mode-btn.normal-mode:hover {
    border-color: var(--veu-h2-color, #a6e3a1);
    background: rgba(166, 227, 161, 0.06);
  }

  .mode-btn.full-mode {
    border-color: rgba(243, 139, 168, 0.35);
  }

  .mode-btn.full-mode:hover {
    border-color: #f38ba8;
    background: rgba(243, 139, 168, 0.08);
  }

  .mode-head {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    font-size: 13px;
  }

  .mode-badge {
    margin-left: auto;
    font-size: 10px;
    font-weight: 600;
    padding: 2px 7px;
    border-radius: 999px;
    text-transform: uppercase;
  }

  .mode-badge.safe {
    background: rgba(166, 227, 161, 0.15);
    color: #a6e3a1;
  }

  .mode-badge.danger {
    background: rgba(243, 139, 168, 0.16);
    color: #f38ba8;
  }

  .mode-cmd {
    font-family: 'JetBrains Mono', monospace;
    font-size: 11.5px;
    padding: 4px 8px;
    border-radius: 5px;
    background: rgba(255, 255, 255, 0.05);
    color: var(--veu-h1-color, #cba6f7);
    word-break: break-all;
  }

  .mode-desc {
    font-size: 11.5px;
    color: var(--veu-text-muted, #a6adc8);
  }

  .mode-warning {
    font-size: 11.5px;
    color: #f9e2af;
    line-height: 1.4;
  }

  .ai-launch-footer {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
  }

  .cancel-btn {
    background: transparent;
    border: 1px solid var(--veu-border-color, #313244);
    color: var(--veu-text-muted, #a6adc8);
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 12px;
    cursor: pointer;
  }

  .cancel-btn:hover {
    color: var(--veu-text-primary, #cdd6f4);
    border-color: var(--veu-text-muted, #a6adc8);
  }
</style>
