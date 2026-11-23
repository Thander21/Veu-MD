<script lang="ts">
  import { TerminalSquare, FileText, Sparkles, Cloud, CloudOff, CloudUpload, ShieldCheck, ShieldAlert, Loader2 } from 'lucide-svelte';
  import type { SyncStatus } from '../services/cloudSyncService';
  import { APP_VERSION } from '../../version';

  export let stats: { words: number; chars: number; tokens?: number; readTime: string } = {
    words: 0,
    chars: 0,
    tokens: 0,
    readTime: '1 min de leitura'
  };
  export let terminalOpen: boolean = false;
  export let notification: string = '';
  export let onToggleTerminal: () => void;
  export let syncStatus: SyncStatus = 'disabled';
  export let pendingSyncCount: number = 0;
  export let onOpenCloudSync: () => void = () => {};
  export let diffFileCount: number = 0;
  export let onOpenAuditDiff: (() => void) | undefined = undefined;
  export let guardrailStatus: 'idle' | 'running' | 'passed' | 'failed' = 'idle';
  export let onOpenGuardrails: (() => void) | undefined = undefined;
  export let terminalSessionStatus: {
    hasActiveSession: boolean;
    sessionTitle: string;
    attentionNeeded: boolean;
  } = {
    hasActiveSession: false,
    sessionTitle: '',
    attentionNeeded: false
  };
</script>

<footer class="statusbar">
  <div class="stats-group">
    <span class="stat-item">
      <FileText size={12} />
      <span>{stats.words} palavras</span>
    </span>
    <span class="dot">•</span>
    <span class="stat-item">{stats.chars} caracteres</span>
    <span class="dot">•</span>
    <span class="stat-item token-item" title="Estimativa de tokens para IA (~4 caracteres por token)">
      <Sparkles size={11} style="opacity: 0.8;" />
      <span>~{stats.tokens ?? 0} tokens</span>
    </span>
    <span class="dot">•</span>
    <span class="stat-item">{stats.readTime}</span>
    {#if notification}
      <span class="dot">•</span>
      <span class="stat-item notification">{notification}</span>
    {/if}
  </div>

  <!-- Identidade Central Oficial: V.E.U MD V {APP_VERSION} by Rahman Brussolo -->
  <div class="center-brand" title="V.E.U MD v{APP_VERSION} — Desenvolvido por Rahman Brussolo">
    <span class="brand-name">V.E.U MD</span>
    <span class="brand-version">v{APP_VERSION}</span>
    <span class="brand-author">by Rahman Brussolo</span>
  </div>

  <div class="right-group">
    <button
      type="button"
      class="sync-btn"
      class:active={syncStatus !== 'disabled'}
      title="Sincronização em Nuvem (WebDAV)"
      on:click={onOpenCloudSync}
    >
      {#if syncStatus === 'syncing'}
        <CloudUpload size={13} color="#cba6f7" />
        <span>Sync ({pendingSyncCount})</span>
      {:else if syncStatus === 'offline'}
        <CloudOff size={13} color="#fab387" />
        <span>Offline {#if pendingSyncCount > 0}({pendingSyncCount}){/if}</span>
      {:else if syncStatus === 'idle'}
        <Cloud size={13} color="#a6e3a1" />
        <span>Nuvem</span>
      {:else if syncStatus === 'error'}
        <CloudOff size={13} color="#f38ba8" />
        <span>Erro Sync</span>
      {:else}
        <CloudOff size={13} style="opacity: 0.5;" />
        <span>Nuvem</span>
      {/if}
    </button>
    <span class="stat-item">UTF-8</span>
    {#if onOpenGuardrails}
      <button
        type="button"
        class="guardrail-status-chip"
        class:running={guardrailStatus === 'running'}
        class:passed={guardrailStatus === 'passed'}
        class:failed={guardrailStatus === 'failed'}
        title="Guardrails SPEC-REF & Runner de Testes"
        on:click={onOpenGuardrails}
      >
        {#if guardrailStatus === 'running'}
          <Loader2 size={11} class="spin" />
          <span>Verificando</span>
        {:else if guardrailStatus === 'failed'}
          <ShieldAlert size={11} />
          <span>Falha</span>
        {:else if guardrailStatus === 'passed'}
          <ShieldCheck size={11} />
          <span>OK</span>
        {:else}
          <ShieldCheck size={11} style="opacity: 0.7;" />
          <span>Guardrails</span>
        {/if}
      </button>
    {/if}
    {#if diffFileCount > 0 && onOpenAuditDiff}
      <button
        type="button"
        class="audit-peek-chip"
        title={`Auditar ${diffFileCount} arquivo(s) modificado(s) (Ghost Diff)`}
        on:click={onOpenAuditDiff}
      >
        <span class="scale-icon">⚖️</span>
        <span>Diff ({diffFileCount})</span>
      </button>
    {/if}
    {#if !terminalOpen && terminalSessionStatus.hasActiveSession}
      <button
        type="button"
        class="terminal-peek-chip"
        class:attention={terminalSessionStatus.attentionNeeded}
        title={terminalSessionStatus.attentionNeeded
          ? 'Atenção necessária no terminal! Clique para abrir.'
          : 'Terminal em execução em segundo plano. Clique para abrir.'}
        on:click={onToggleTerminal}
      >
        <span class="peek-dot" class:pulsing={terminalSessionStatus.attentionNeeded}></span>
        <span class="peek-title">{terminalSessionStatus.sessionTitle || 'Terminal'}</span>
        {#if terminalSessionStatus.attentionNeeded}
          <span class="peek-badge">Atenção</span>
        {/if}
      </button>
    {/if}
    <button
      class="term-btn"
      class:active={terminalOpen}
      title="Alternar Terminal (Ctrl+')"
      on:click={onToggleTerminal}
    >
      <TerminalSquare size={13} />
      <span>Terminal</span>
    </button>
  </div>
</footer>

<style>
  .statusbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 24px;
    background-color: var(--veu-bg-app);
    border-top: 1px solid var(--veu-border-color);
    padding: 0 12px;
    font-size: 11px;
    color: var(--veu-text-color);
    opacity: 0.8;
    user-select: none;
    z-index: 10;
  }

  .stat-item.notification {
    color: var(--veu-h1-color);
    font-weight: 500;
    opacity: 1;
  }

  .center-brand {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--veu-text-color);
    opacity: 0.85;
    pointer-events: none;
    white-space: nowrap;
  }

  .brand-name {
    font-weight: 600;
    color: var(--veu-h1-color, #cba6f7);
    letter-spacing: 0.5px;
  }

  .brand-version {
    font-weight: 600;
    font-size: 10px;
    padding: 0.5px 5px;
    border-radius: 3px;
    background: rgba(203, 166, 247, 0.15);
    color: var(--veu-h2-color, #a6e3a1);
  }

  .brand-author {
    font-size: 10.5px;
    opacity: 0.7;
    font-style: italic;
  }

  .stats-group, .right-group {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .stat-item {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .dot {
    opacity: 0.4;
  }

  .audit-peek-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 18px;
    padding: 0 6px;
    border-radius: 9999px;
    border: 1px solid var(--veu-h1-color, #cba6f7);
    background-color: rgba(203, 166, 247, 0.12);
    color: var(--veu-h1-color, #cba6f7);
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.12s;
  }

  .audit-peek-chip:hover {
    background-color: var(--veu-h1-color, #cba6f7);
    color: #11111b;
  }

  .terminal-peek-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 18px;
    padding: 0 7px;
    border-radius: 9999px;
    border: 1px solid var(--veu-border-color);
    background-color: var(--veu-active-item-bg, rgba(203, 166, 247, 0.1));
    color: var(--veu-text-color);
    font-size: 10px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .terminal-peek-chip:hover {
    border-color: var(--veu-h1-color, #cba6f7);
    color: #ffffff;
  }

  .terminal-peek-chip.attention {
    border-color: #ef4444;
    background-color: rgba(239, 68, 68, 0.15);
    color: #fca5a5;
  }

  .peek-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background-color: #10b981;
  }

  .peek-dot.pulsing {
    background-color: #ef4444;
    animation: peekPulse 1s infinite alternate;
  }

  @keyframes peekPulse {
    from {
      opacity: 0.4;
      transform: scale(0.85);
    }
    to {
      opacity: 1;
      transform: scale(1.2);
    }
  }

  .peek-badge {
    font-size: 9px;
    font-weight: 700;
    text-transform: uppercase;
    background-color: #ef4444;
    color: #ffffff;
    padding: 1px 4px;
    border-radius: 3px;
    letter-spacing: 0.4px;
  }

  .term-btn,
  .sync-btn {
    display: flex;
    align-items: center;
    gap: 5px;
    background: transparent;
    border: none;
    color: inherit;
    font-size: 11px;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 3px;
    transition: all 0.15s ease;
  }

  .term-btn:hover,
  .sync-btn:hover {
    background-color: var(--veu-active-item-bg);
    color: var(--veu-text-color);
  }

  .term-btn.active,
  .sync-btn.active {
    color: var(--veu-h1-color);
  }

  .guardrail-status-chip {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 1px 7px;
    border-radius: 4px;
    border: 1px solid rgba(166, 173, 200, 0.25);
    background: transparent;
    color: var(--veu-text-color);
    font-size: 10.5px;
    cursor: pointer;
  }

  .guardrail-status-chip.running {
    border-color: rgba(203, 166, 247, 0.4);
    color: #cba6f7;
    background: rgba(203, 166, 247, 0.12);
  }

  .guardrail-status-chip.passed {
    border-color: rgba(166, 227, 161, 0.4);
    color: #a6e3a1;
    background: rgba(166, 227, 161, 0.14);
  }

  .guardrail-status-chip.failed {
    border-color: rgba(243, 139, 168, 0.45);
    color: #f38ba8;
    background: rgba(243, 139, 168, 0.18);
  }
</style>

