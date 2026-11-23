<script lang="ts">
  import { Lock, Unlock, Play, CheckCircle2, FileCode, ShieldCheck, ShieldAlert, Loader2 } from 'lucide-svelte';
  import { taskLockStore, type LockedTask } from '../stores/taskLockStore';

  export let onSendTaskToTerminal: ((prompt: string) => void) | undefined = undefined;
  export let onCompleteTask: ((task: LockedTask) => void) | undefined = undefined;
  export let guardrailStatus: 'idle' | 'running' | 'passed' | 'failed' = 'idle';
  export let onOpenGuardrails: (() => void) | undefined = undefined;

  let activeTask: LockedTask | null = null;
  const unsubscribe = taskLockStore.subscribe((val) => {
    activeTask = val;
  });

  function handleSendToTerminal() {
    if (!activeTask || !onSendTaskToTerminal) return;
    const prompt = taskLockStore.buildScopedPrompt(activeTask);
    onSendTaskToTerminal(prompt);
  }

  function handleComplete() {
    if (!activeTask) return;
    const taskCopy = { ...activeTask };
    taskLockStore.unlockTask();
    if (onCompleteTask) onCompleteTask(taskCopy);
  }

  function handleUnlock() {
    taskLockStore.unlockTask();
  }
</script>

{#if activeTask}
  <aside class="active-task-banner" role="status" aria-label="Tarefa Ativa Travada (SDD Task Lock)">
    <div class="banner-left">
      <span class="lock-indicator" title="Foco travado na tarefa ativa (SDD Active Task Lock)">
        <Lock size={12} color="#cba6f7" />
      </span>
      <span class="task-badge">{activeTask.id}</span>
      <span class="task-title" title={activeTask.title}>{activeTask.title}</span>
      {#if activeTask.allowedScope && activeTask.allowedScope.length > 0}
        <span class="scope-pill" title={`Arquivos autorizados:\n${activeTask.allowedScope.join('\n')}`}>
          <FileCode size={11} />
          <span>{activeTask.allowedScope.length} {activeTask.allowedScope.length === 1 ? 'arquivo' : 'arquivos'}</span>
        </span>
      {/if}
    </div>

    <div class="banner-right">
      {#if guardrailStatus !== 'idle' && onOpenGuardrails}
        <button
          type="button"
          class="banner-btn guardrail-badge"
          class:running={guardrailStatus === 'running'}
          class:passed={guardrailStatus === 'passed'}
          class:failed={guardrailStatus === 'failed'}
          title="Abrir detalhes de Guardrails e Testes"
          on:click={onOpenGuardrails}
        >
          {#if guardrailStatus === 'running'}
            <Loader2 size={11} class="spin" />
            <span>Verificando...</span>
          {:else if guardrailStatus === 'failed'}
            <ShieldAlert size={11} />
            <span>Falha Guardrails</span>
          {:else}
            <ShieldCheck size={11} />
            <span>Guardrails OK</span>
          {/if}
        </button>
      {/if}

      {#if onSendTaskToTerminal}
        <button
          type="button"
          class="banner-btn send-btn"
          title="Injetar prompt cirúrgico da tarefa no terminal ativo"
          on:click={handleSendToTerminal}
        >
          <Play size={11} />
          <span>Enviar p/ Terminal</span>
        </button>
      {/if}

      <button
        type="button"
        class="banner-btn complete-btn"
        title="Aprovar & Concluir Tarefa (marca [x] em tasks.md e prepara a próxima)"
        on:click={handleComplete}
      >
        <CheckCircle2 size={11} />
        <span>Aprovar &amp; Concluir</span>
      </button>

      <button
        type="button"
        class="banner-btn unlock-btn"
        title="Liberar trava de tarefa"
        on:click={handleUnlock}
      >
        <Unlock size={11} />
        <span>Destravar</span>
      </button>
    </div>
  </aside>
{/if}

<style>
  .active-task-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 32px;
    background: linear-gradient(90deg, rgba(203, 166, 247, 0.12) 0%, rgba(24, 24, 37, 0.95) 100%);
    border-bottom: 1px solid var(--veu-h1-color, #cba6f7);
    padding: 0 12px;
    font-size: 11.5px;
    color: var(--veu-text-color, #cdd6f4);
    user-select: none;
    z-index: 15;
    flex-shrink: 0;
    box-sizing: border-box;
    animation: bannerSlideDown 0.18s ease-out;
  }

  @keyframes bannerSlideDown {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  .banner-left {
    display: flex;
    align-items: center;
    gap: 8px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .lock-indicator {
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .task-badge {
    font-size: 10px;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 3px;
    background-color: var(--veu-h1-color, #cba6f7);
    color: #11111b;
    letter-spacing: 0.4px;
    text-transform: uppercase;
  }

  .task-title {
    font-weight: 600;
    color: var(--veu-text-color, #cdd6f4);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 480px;
  }

  .scope-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 10px;
    padding: 1px 6px;
    border-radius: 9999px;
    background-color: var(--veu-active-item-bg, #313244);
    color: var(--veu-h2-color, #f5c2e7);
    border: 1px solid var(--veu-border-color, #45475a);
  }

  .banner-right {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .banner-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 22px;
    padding: 0 8px;
    border-radius: 3px;
    border: 1px solid var(--veu-border-color, #45475a);
    background-color: var(--veu-bg-app, #11111b);
    color: var(--veu-text-color, #cdd6f4);
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.12s ease;
  }

  .banner-btn:hover {
    background-color: var(--veu-active-item-bg, #313244);
    color: #ffffff;
  }

  .banner-btn.send-btn {
    border-color: var(--veu-h1-color, #cba6f7);
    color: var(--veu-h1-color, #cba6f7);
  }

  .banner-btn.send-btn:hover {
    background-color: var(--veu-h1-color, #cba6f7);
    color: #11111b;
  }

  .banner-btn.complete-btn {
    border-color: #10b981;
    color: #34d399;
  }

  .banner-btn.complete-btn:hover {
    background-color: #059669;
    color: #ffffff;
  }

  .banner-btn.unlock-btn {
    opacity: 0.8;
  }

  .guardrail-badge.running {
    background: rgba(203, 166, 247, 0.14);
    border-color: rgba(203, 166, 247, 0.32);
    color: #cba6f7;
  }

  .guardrail-badge.passed {
    background: rgba(166, 227, 161, 0.16);
    border-color: rgba(166, 227, 161, 0.38);
    color: #a6e3a1;
  }

  .guardrail-badge.failed {
    background: rgba(243, 139, 168, 0.18);
    border-color: rgba(243, 139, 168, 0.45);
    color: #f38ba8;
  }
</style>
