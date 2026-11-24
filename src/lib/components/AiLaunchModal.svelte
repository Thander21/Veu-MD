<script lang="ts">
  import {
    AlertTriangle,
    CheckCircle2,
    Copy,
    ShieldCheck,
    Sparkles,
    Terminal,
    X
  } from 'lucide-svelte';
  import { AI_CLI_LAUNCH_MODES, type AiCliId } from '../utils/terminalContext';
  import type { FileNode } from '../types';
  import {
    buildOrchestratorLaunchPrompt,
    buildOrchestratorPlaybookMarkdown,
    diagnoseWorkspaceForAi,
    writeOrchestratorPlaybook,
    type OrchestratorProviderId
  } from '../services/aiOrchestratorService';

  export let providerId: OrchestratorProviderId | null = null;
  export let currentFolderPath: string = '';
  export let projectFiles: FileNode[] = [];
  export let onSelectMode: (command: string, initialPrompt?: string) => void;
  export let onClose: () => void;

  let orchestrateOnLaunch = false;
  let lastProviderKey: string | null = null;
  let orchestratorError = '';
  let copiedFeedback = false;
  let busy = false;

  $: config =
    providerId && providerId !== 'universal'
      ? AI_CLI_LAUNCH_MODES[providerId as AiCliId]
      : null;

  $: diagnosis =
    providerId && currentFolderPath
      ? diagnoseWorkspaceForAi(providerId, projectFiles)
      : null;

  $: if (providerId && providerId !== lastProviderKey) {
    lastProviderKey = providerId;
    orchestratorError = '';
    copiedFeedback = false;
    orchestrateOnLaunch = diagnosis?.mode === 'bootstrap';
  }

  $: if (!providerId) {
    lastProviderKey = null;
  }

  function getProjectName(): string {
    if (!currentFolderPath) return 'Projeto';
    const parts = currentFolderPath.replace(/[\\/]+$/, '').split(/[\\/]/);
    return parts[parts.length - 1] || 'Projeto';
  }

  async function ensurePlaybookWritten(): Promise<boolean> {
    if (!currentFolderPath || !diagnosis) return false;
    try {
      const md = buildOrchestratorPlaybookMarkdown(diagnosis, getProjectName());
      await writeOrchestratorPlaybook(currentFolderPath, md);
      orchestratorError = '';
      return true;
    } catch (err: any) {
      orchestratorError = `Não foi possível gravar .veu/veu-orchestrator.md: ${err?.message || err}`;
      return false;
    }
  }

  async function handleLaunch(command: string) {
    if (busy) return;
    if (orchestrateOnLaunch && currentFolderPath && diagnosis) {
      busy = true;
      const ok = await ensurePlaybookWritten();
      busy = false;
      if (ok) {
        const prompt = buildOrchestratorLaunchPrompt(diagnosis.providerId, diagnosis.mode);
        onSelectMode(command, prompt);
        return;
      }
      // Mesmo se falhar a escrita, não bloqueia lançamento manual
      onSelectMode(command);
      return;
    }
    onSelectMode(command);
  }

  async function handleCopyForExternalAi() {
    if (!providerId) return;
    if (currentFolderPath && diagnosis) {
      await ensurePlaybookWritten();
    }
    const mode = diagnosis?.mode || 'bootstrap';
    const prompt = buildOrchestratorLaunchPrompt(providerId, mode);
    try {
      await navigator.clipboard.writeText(prompt);
      copiedFeedback = true;
      setTimeout(() => {
        copiedFeedback = false;
      }, 2000);
    } catch {}
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (providerId && e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
  }
</script>

<svelte:window on:keydown|capture={handleWindowKeydown} />

{#if providerId}
  <div
    class="ai-launch-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label={config ? `Iniciar ${config.name}` : 'Orquestrador Veu'}
    tabindex="-1"
    on:click={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
    on:keydown={(e) => e.key === 'Escape' && onClose()}
  >
    <div class="ai-launch-card">
      <div class="ai-launch-header">
        <div class="ai-launch-title">
          {#if config}
            <Terminal size={15} />
            <span>Iniciar {config.name}</span>
          {:else}
            <Sparkles size={15} color="#cba6f7" />
            <span>Orquestrador Veu</span>
          {/if}
        </div>
        <button class="close-btn" title="Cancelar (Esc)" on:click={onClose}>
          <X size={14} />
        </button>
      </div>

      {#if !currentFolderPath}
        <p class="ai-launch-warning-box">
          Abra uma pasta de projeto para o Veu diagnosticar SDD, regras, skills e MCPs.
        </p>
      {:else if diagnosis}
        <div class="orchestrator-box">
          <div class="orch-row">
            <span class="orch-stack">Stack: <strong>{diagnosis.stack.label}</strong></span>
            {#if diagnosis.isReady}
              <span class="orch-badge ready">
                <CheckCircle2 size={11} />
                Projeto Pronto
              </span>
            {:else}
              <span class="orch-badge bootstrap">
                <Sparkles size={11} />
                Setup Recomendado
              </span>
            {/if}
          </div>

          {#if diagnosis.missingItems.length > 0}
            <div class="orch-missing">
              <span>Ausentes:</span>
              {#each diagnosis.missingItems as item}
                <code>{item.path}</code>
              {/each}
            </div>
          {/if}

          <div class="orch-mcps">
            <span>MCPs sugeridos:</span>
            {#each diagnosis.suggestedMcps as mcp}
              <span class="mcp-chip" title={mcp.purpose}>{mcp.name}</span>
            {/each}
          </div>

          {#if config}
            <label class="orch-toggle">
              <input type="checkbox" bind:checked={orchestrateOnLaunch} />
              <span>
                {diagnosis.mode === 'bootstrap'
                  ? 'Iniciar com Orquestração Veu (gera .veu/veu-orchestrator.md e orienta setup)'
                  : 'Anexar guia de recomendações do Veu (@.veu/veu-orchestrator.md)'}
              </span>
            </label>
          {/if}
        </div>
      {/if}

      {#if orchestratorError}
        <p class="orch-error">{orchestratorError}</p>
      {/if}

      {#if config}
        <p class="ai-launch-subtitle">Escolha o modo de permissão para executar no terminal:</p>

        <div class="mode-options">
          <button
            class="mode-btn normal-mode"
            disabled={busy}
            on:click={() => handleLaunch(config.normalCmd)}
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
            disabled={busy}
            on:click={() => handleLaunch(config.fullPermissionCmd)}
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
      {/if}

      <div class="ai-launch-footer">
        <button
          class="copy-orch-btn"
          disabled={!currentFolderPath}
          on:click={handleCopyForExternalAi}
          title="Gera .veu/veu-orchestrator.md e copia a instrução inicial para colar em qualquer IA"
        >
          <Copy size={12} />
          <span>{copiedFeedback ? 'Copiado!' : 'Copiar Instrução para Outra IA'}</span>
        </button>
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
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
  }

  .orchestrator-box {
    background: rgba(203, 166, 247, 0.06);
    border: 1px solid rgba(203, 166, 247, 0.22);
    border-radius: 8px;
    padding: 10px 12px;
    margin-bottom: 12px;
    display: flex;
    flex-direction: column;
    gap: 7px;
    font-size: 12px;
  }

  .orch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .orch-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 10.5px;
    font-weight: 600;
    padding: 2px 8px;
    border-radius: 999px;
  }

  .orch-badge.ready {
    background: rgba(166, 227, 161, 0.16);
    color: #a6e3a1;
  }

  .orch-badge.bootstrap {
    background: rgba(249, 226, 175, 0.16);
    color: #f9e2af;
  }

  .orch-missing,
  .orch-mcps {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
    color: var(--veu-text-muted, #a6adc8);
    font-size: 11.5px;
  }

  .orch-missing code {
    background: rgba(243, 139, 168, 0.12);
    color: #f38ba8;
    padding: 1px 5px;
    border-radius: 4px;
    font-size: 11px;
  }

  .mcp-chip {
    background: rgba(137, 180, 250, 0.14);
    color: #89b4fa;
    padding: 1px 6px;
    border-radius: 4px;
    font-size: 11px;
  }

  .orch-toggle {
    display: flex;
    align-items: flex-start;
    gap: 7px;
    font-size: 11.5px;
    color: var(--veu-text-primary, #cdd6f4);
    cursor: pointer;
    margin-top: 2px;
  }

  .ai-launch-warning-box {
    font-size: 12px;
    color: #f9e2af;
    background: rgba(249, 226, 175, 0.1);
    border-radius: 6px;
    padding: 8px 10px;
    margin: 0 0 10px 0;
  }

  .orch-error {
    font-size: 11.5px;
    color: #f38ba8;
    margin: 0 0 8px 0;
  }

  .copy-orch-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(203, 166, 247, 0.12);
    border: 1px solid rgba(203, 166, 247, 0.35);
    color: #cba6f7;
    padding: 6px 10px;
    border-radius: 6px;
    font-size: 11.5px;
    cursor: pointer;
  }

  .copy-orch-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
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
