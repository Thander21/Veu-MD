<script lang="ts">
  import { HelpCircle, Send, X } from 'lucide-svelte';
  import type { ParsedDecisionPrompt } from '../utils/adrAndChecklist';

  export let decision: ParsedDecisionPrompt | null = null;
  export let onSubmit: (payload: {
    choice: string;
    rationale: string;
    question: string;
  }) => void = () => {};
  export let onDismiss: () => void = () => {};

  let customChoice = '';
  let rationale = '';

  function submitOption(value: string) {
    if (!decision) return;
    onSubmit({
      choice: value,
      rationale: rationale.trim(),
      question: decision.question
    });
    customChoice = '';
    rationale = '';
  }

  function handleCustomSubmit() {
    if (!decision) return;
    const trimmed = customChoice.trim();
    if (!trimmed) return;
    submitOption(trimmed);
  }
</script>

{#if decision}
  <div class="decision-card" role="region" aria-label="Decisão Pendente da CLI (ADR)">
    <div class="card-header">
      <div class="card-title">
        <HelpCircle size={13} color="#cba6f7" />
        <span>Decisão da CLI</span>
      </div>
      <button
        type="button"
        class="dismiss-btn"
        title="Dispensar cartão (sem enviar ao PTY)"
        on:click={onDismiss}
      >
        <X size={13} />
      </button>
    </div>

    <p class="question-text">{decision.question}</p>

    {#if decision.options.length > 0}
      <div class="options-row">
        {#each decision.options as opt}
          <button
            type="button"
            class="option-btn"
            on:click={() => submitOption(opt.value)}
          >
            {opt.label}
          </button>
        {/each}
      </div>
    {/if}

    <div class="inputs-row">
      {#if decision.options.length === 0}
        <input
          type="text"
          class="card-input"
          placeholder="Resposta para a CLI..."
          bind:value={customChoice}
          on:keydown={(e) => e.key === 'Enter' && handleCustomSubmit()}
        />
      {/if}
      <input
        type="text"
        class="card-input rationale-input"
        placeholder="Justificativa ADR (opcional)..."
        bind:value={rationale}
        on:keydown={(e) => e.key === 'Enter' && decision.options.length === 0 && handleCustomSubmit()}
      />
      {#if decision.options.length === 0}
        <button
          type="button"
          class="send-btn"
          disabled={!customChoice.trim()}
          on:click={handleCustomSubmit}
        >
          <Send size={12} />
          <span>Enviar &amp; ADR</span>
        </button>
      {/if}
    </div>
  </div>
{/if}

<style>
  .decision-card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 12px;
    background: var(--veu-bg-elevated, #1e1e2e);
    border-top: 1px solid rgba(203, 166, 247, 0.38);
    border-bottom: 1px solid var(--veu-border, #313244);
    color: var(--veu-text-primary, #cdd6f4);
    font-size: 12px;
  }

  .card-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .card-title {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: #cba6f7;
  }

  .dismiss-btn {
    background: transparent;
    border: none;
    color: var(--veu-text-muted, #a6adc8);
    cursor: pointer;
    padding: 2px;
    border-radius: 4px;
  }

  .dismiss-btn:hover {
    background: rgba(255, 255, 255, 0.08);
    color: var(--veu-text-primary, #cdd6f4);
  }

  .question-text {
    margin: 0;
    font-size: 12px;
    line-height: 1.4;
    color: var(--veu-text-primary, #cdd6f4);
  }

  .options-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .option-btn {
    background: rgba(203, 166, 247, 0.14);
    border: 1px solid rgba(203, 166, 247, 0.35);
    color: #cba6f7;
    border-radius: 5px;
    padding: 4px 10px;
    font-size: 11.5px;
    cursor: pointer;
    transition: background 0.12s ease;
  }

  .option-btn:hover {
    background: rgba(203, 166, 247, 0.28);
  }

  .inputs-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .card-input {
    flex: 1;
    min-width: 0;
    padding: 5px 8px;
    border-radius: 5px;
    border: 1px solid var(--veu-border, #313244);
    background: #11111b;
    color: var(--veu-text-primary, #cdd6f4);
    font-size: 11.5px;
  }

  .send-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    border-radius: 5px;
    border: 1px solid rgba(166, 227, 161, 0.4);
    background: rgba(166, 227, 161, 0.16);
    color: #a6e3a1;
    font-size: 11.5px;
    cursor: pointer;
  }

  .send-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
</style>
