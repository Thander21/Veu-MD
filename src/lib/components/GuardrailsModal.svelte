<script lang="ts">
  import { ShieldCheck, ShieldAlert, Loader2, Play, Terminal, X } from 'lucide-svelte';
  import type { ProjectGuardrailState } from '../stores/guardrailsStore';

  export let visible: boolean = false;
  export let state: ProjectGuardrailState | null = null;
  export let onClose: () => void = () => {};
  export let onVerifyNow: () => void = () => {};
  export let onInjectFailureToCli: () => void = () => {};

  function handleBackdropClick(e: MouseEvent) {
    if (e.target === e.currentTarget) {
      onClose();
    }
  }

  function handleBackdropKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      onClose();
    }
  }
</script>

{#if visible}
  <div
    class="guardrails-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label="Detalhes de Guardrails e Testes"
    tabindex="-1"
    on:click={handleBackdropClick}
    on:keydown={handleBackdropKeydown}
  >
    <div class="guardrails-modal">
      <header class="modal-header">
        <div class="header-title">
          {#if state?.overallStatus === 'running'}
            <Loader2 size={16} class="spin" color="#cba6f7" />
            <span>Verificando Guardrails & Testes...</span>
          {:else if state?.overallStatus === 'failed'}
            <ShieldAlert size={16} color="#f38ba8" />
            <span>Guardrails: Falha Detectada</span>
          {:else}
            <ShieldCheck size={16} color="#a6e3a1" />
            <span>Guardrails: Verificação Aprovada</span>
          {/if}
        </div>
        <button type="button" class="close-btn" title="Fechar (Esc)" on:click={onClose}>
          <X size={15} />
        </button>
      </header>

      <div class="modal-body">
        <section class="panel-section">
          <div class="section-head">
            <h3>Rastreabilidade SPEC-REF</h3>
            <span class="mode-pill" class:enforced={state?.specRefMode === 'enforced'}>
              {state?.specRefMode === 'enforced' ? 'Obrigatório (Task Lock)' : 'Informativo'}
            </span>
          </div>

          {#if state?.specRefNote}
            <p class="note-text">{state.specRefNote}</p>
          {/if}

          {#if !state || state.specRefViolations.length === 0}
            <p class="ok-text">Nenhuma violação de SPEC-REF encontrada nos arquivos modificados.</p>
          {:else}
            <ul class="violations-list">
              {#each state.specRefViolations as v}
                <li>
                  <code>{v.file_path}:{v.line_number}</code>
                  <span class="symbol-name">{v.symbol}</span>
                </li>
              {/each}
            </ul>
          {/if}
        </section>

        <section class="panel-section">
          <div class="section-head">
            <h3>Runner de Testes Locais</h3>
            <span class="runner-meta">
              {#if state?.testCommand}
                <code>{state.testCommand}</code>
              {:else}
                <span>Não detectado</span>
              {/if}
              {#if state?.testExitCode !== null && state?.testExitCode !== undefined}
                <span>• exit {state.testExitCode}</span>
              {/if}
              {#if state?.durationMs}
                <span>• {(state.durationMs / 1000).toFixed(1)}s</span>
              {/if}
            </span>
          </div>

          {#if state?.testStatus === 'not_detected'}
            <p class="note-text">Nenhum manifesto de testes suportado detectado na raiz do projeto.</p>
          {:else if state?.testStatus === 'running'}
            <p class="note-text">Executando suíte de testes em processo isolado...</p>
          {:else if state?.testOutput}
            <pre class="test-output">{state.testOutput}</pre>
          {:else}
            <p class="ok-text">Aguardando primeira execução de verificação.</p>
          {/if}
        </section>
      </div>

      <footer class="modal-footer">
        <button type="button" class="btn secondary" on:click={onVerifyNow} disabled={state?.overallStatus === 'running'}>
          <Play size={13} />
          <span>Verificar Agora</span>
        </button>

        {#if state?.overallStatus === 'failed'}
          <button type="button" class="btn danger" on:click={onInjectFailureToCli}>
            <Terminal size={13} />
            <span>Injetar Falha na CLI</span>
          </button>
        {/if}
      </footer>
    </div>
  </div>
{/if}

<style>
  .guardrails-backdrop {
    position: fixed;
    inset: 0;
    background: rgba(10, 10, 18, 0.72);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 90;
    padding: 20px;
  }

  .guardrails-modal {
    width: min(680px, 100%);
    max-height: 82vh;
    display: flex;
    flex-direction: column;
    background: var(--veu-bg-sidebar, #181825);
    color: var(--veu-text-primary, #cdd6f4);
    border: 1px solid var(--veu-border, #313244);
    border-radius: 10px;
    box-shadow: 0 18px 44px rgba(0, 0, 0, 0.5);
    overflow: hidden;
  }

  .modal-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border-bottom: 1px solid var(--veu-border, #313244);
    background: var(--veu-bg-elevated, #1e1e2e);
  }

  .header-title {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    font-weight: 600;
  }

  .close-btn {
    background: transparent;
    border: none;
    color: var(--veu-text-muted, #a6adc8);
    cursor: pointer;
    padding: 4px;
    border-radius: 4px;
  }

  .close-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    color: var(--veu-text-primary, #cdd6f4);
  }

  .modal-body {
    padding: 14px 16px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .panel-section {
    background: rgba(17, 17, 27, 0.55);
    border: 1px solid var(--veu-border, #313244);
    border-radius: 8px;
    padding: 10px 12px;
  }

  .section-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }

  .section-head h3 {
    margin: 0;
    font-size: 12px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--veu-text-muted, #a6adc8);
  }

  .mode-pill {
    font-size: 11px;
    padding: 2px 7px;
    border-radius: 999px;
    background: rgba(166, 173, 200, 0.14);
    color: var(--veu-text-muted, #a6adc8);
  }

  .mode-pill.enforced {
    background: rgba(203, 166, 247, 0.16);
    color: #cba6f7;
  }

  .runner-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--veu-text-muted, #a6adc8);
  }

  .ok-text,
  .note-text {
    margin: 0;
    font-size: 12px;
    color: var(--veu-text-muted, #a6adc8);
  }

  .violations-list {
    margin: 0;
    padding-left: 16px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
  }

  .violations-list li {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .symbol-name {
    color: #f38ba8;
    font-family: monospace;
  }

  .test-output {
    margin: 0;
    padding: 10px;
    max-height: 220px;
    overflow: auto;
    background: #11111b;
    border-radius: 6px;
    font-size: 11px;
    line-height: 1.45;
    white-space: pre-wrap;
    word-break: break-word;
    color: #cdd6f4;
  }

  .modal-footer {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    padding: 10px 16px;
    border-top: 1px solid var(--veu-border, #313244);
    background: var(--veu-bg-elevated, #1e1e2e);
  }

  .btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 6px 12px;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    border: 1px solid transparent;
  }

  .btn:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .btn.secondary {
    background: rgba(203, 166, 247, 0.14);
    color: #cba6f7;
    border-color: rgba(203, 166, 247, 0.28);
  }

  .btn.danger {
    background: rgba(243, 139, 168, 0.18);
    color: #f38ba8;
    border-color: rgba(243, 139, 168, 0.4);
  }

  .btn.danger:hover:not(:disabled) {
    background: rgba(243, 139, 168, 0.28);
  }

  :global(.spin) {
    animation: guardrails-spin 1s linear infinite;
  }

  @keyframes guardrails-spin {
    from {
      transform: rotate(0deg);
    }
    to {
      transform: rotate(360deg);
    }
  }
</style>
