<script context="module" lang="ts">
  export interface ChatMessage {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    timestamp: string;
    isStreaming?: boolean;
    copied?: boolean;
    inserted?: boolean;
  }

  export interface ChatSession {
    id: string;
    title: string;
    createdAt: number;
    updatedAt: number;
    cliTool: string;
    messages: ChatMessage[];
  }
</script>

<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import {
    BotMessageSquare,
    Wand2,
    X,
    Send,
    Square,
    Copy,
    Check,
    CornerDownLeft,
    Trash2,
    Sparkles,
    FileText,
    CheckCheck,
    Code2,
    Compass,
    Settings,
    ArrowLeft,
    Paperclip,
    TerminalSquare,
    Plus,
    History,
    MessageSquare
  } from 'lucide-svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { listen } from '@tauri-apps/api/event';
  import {
    AI_PROVIDERS,
    type AiProvider,
    getSupportedAiProviders,
    DEFAULT_AI_PROVIDER_ID
  } from '../ai/aiProviders';
  import AiWizardView from './AiWizardView.svelte';
  import AiSettingsView from './AiSettingsView.svelte';
  import AiMessageRenderer from './AiMessageRenderer.svelte';
  import { stripAnsi, stripAnsiStream } from '../utils/ansiParser';

  export let visible: boolean = false;
  export let projectId: string = 'default';
  export let currentFolderPath: string = '';
  export let activeDocTitle: string = '';
  export let activeDocStats: { words: number; chars: number; tokens: number } | undefined = undefined;
  export let getActiveDocContent: (() => string) | undefined = undefined;
  export let onClose: () => void;
  export let onInsertText: ((text: string) => void) | undefined = undefined;
  export let getEditorSelection: (() => string) | undefined = undefined;
  export let onRunTerminalCommand: ((command: string, customTitle?: string) => void) | undefined = undefined;

  function getStorageKey(id: string): string {
    return `veu_ai_messages_${id || 'default'}`;
  }

  function getSessionsKey(id: string): string {
    return `veu_ai_sessions_${id || 'default'}`;
  }

  function loadSessionsForProject(id: string): ChatSession[] {
    try {
      const raw = localStorage.getItem(getSessionsKey(id));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
      // Migração automática se houver histórico anterior no formato direto
      const legacyRaw = localStorage.getItem(getStorageKey(id));
      if (legacyRaw) {
        const legacyMsgs = JSON.parse(legacyRaw);
        if (Array.isArray(legacyMsgs) && legacyMsgs.length > 0) {
          const firstUser = legacyMsgs.find((m: any) => m.role === 'user');
          const title = firstUser
            ? (firstUser.content.slice(0, 48).replace(/[\r\n]+/g, ' ') + (firstUser.content.length > 48 ? '...' : ''))
            : 'Conversa anterior';
          const initialSession: ChatSession = {
            id: `session-${Date.now()}`,
            title,
            createdAt: Date.now(),
            updatedAt: Date.now(),
            cliTool: 'agy',
            messages: legacyMsgs
          };
          saveSessionsForProject(id, [initialSession]);
          return [initialSession];
        }
      }
    } catch (e) {
      console.warn('Erro ao carregar sessões de IA:', e);
    }
    return [];
  }

  function saveSessionsForProject(id: string, sessions: ChatSession[]) {
    try {
      localStorage.setItem(getSessionsKey(id), JSON.stringify(sessions));
    } catch (e) {
      console.warn('Erro ao salvar sessões de IA:', e);
    }
  }

  function formatRelativeTime(timestamp: number): string {
    if (!timestamp) return '';
    const diffMs = Date.now() - timestamp;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'agora';
    if (diffMins < 60) return `há ${diffMins} min`;
    if (diffHours < 24) return `há ${diffHours}h`;
    if (diffDays === 1) return 'ontem';
    return `há ${diffDays} dias`;
  }

  let currentProjectId = projectId || 'default';
  let projectSessions: ChatSession[] = loadSessionsForProject(currentProjectId);
  let currentSessionId: string = `session-${Date.now()}`;
  let messages: ChatMessage[] = [];

  function persistCurrentSession() {
    if (!currentProjectId) return;
    const cleanMsgs = messages.map((m) => ({ ...m, isStreaming: false }));
    localStorage.setItem(getStorageKey(currentProjectId), JSON.stringify(cleanMsgs));

    if (cleanMsgs.length === 0) return;

    let sessions = loadSessionsForProject(currentProjectId);
    let session = sessions.find((s) => s.id === currentSessionId);

    const firstUserMsg = cleanMsgs.find((m) => m.role === 'user');
    const title = firstUserMsg
      ? (firstUserMsg.content.slice(0, 48).replace(/[\r\n]+/g, ' ') + (firstUserMsg.content.length > 48 ? '...' : ''))
      : 'Conversa sem título';

    if (session) {
      session.messages = cleanMsgs;
      session.updatedAt = Date.now();
      session.title = title;
      session.cliTool = activeCliTool;
    } else {
      session = {
        id: currentSessionId,
        title,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        cliTool: activeCliTool,
        messages: cleanMsgs
      };
      sessions.unshift(session);
    }

    sessions.sort((a, b) => b.updatedAt - a.updatedAt);
    saveSessionsForProject(currentProjectId, sessions);
    projectSessions = sessions;
  }

  function handleStartNewChat() {
    if (isGenerating) handleStop();
    if (messages.length > 0) {
      persistCurrentSession();
    }
    currentSessionId = `session-${Date.now()}`;
    messages = [];
    currentInput = '';
    tick().then(() => {
      inputEl?.focus();
    });
  }

  function loadSession(session: ChatSession) {
    if (isGenerating) handleStop();
    if (messages.length > 0 && currentSessionId !== session.id) {
      persistCurrentSession();
    }
    currentSessionId = session.id;
    messages = [...session.messages];
    scrollToBottom();
    tick().then(() => {
      inputEl?.focus();
    });
  }

  function deleteSession(sessionId: string) {
    projectSessions = projectSessions.filter((s) => s.id !== sessionId);
    saveSessionsForProject(currentProjectId, projectSessions);
    if (currentSessionId === sessionId) {
      messages = [];
      currentSessionId = `session-${Date.now()}`;
    }
  }

  $: if (projectId && projectId !== currentProjectId) {
    if (messages.length > 0) {
      persistCurrentSession();
    }
    currentProjectId = projectId;
    projectSessions = loadSessionsForProject(currentProjectId);
    currentSessionId = `session-${Date.now()}`;
    messages = [];
  }
  let currentInput: string = '';
  let isGenerating: boolean = false;
  let providers: AiProvider[] = getSupportedAiProviders();
  let defaultProviderId: string = 'agy';
  let activeCliTool: string = 'agy';
  let activeView: 'chat' | 'settings' | 'wizard' = 'chat';
  let isCheckingProviders: boolean = false;
  let activeReqId: string = '';
  let unlistenStream: (() => void) | null = null;
  let unlistenDone: (() => void) | null = null;

  let messagesContainerEl: HTMLDivElement | null = null;
  let inputEl: HTMLTextAreaElement | null = null;

  function scrollToBottom() {
    tick().then(() => {
      if (messagesContainerEl) {
        messagesContainerEl.scrollTop = messagesContainerEl.scrollHeight;
      }
    });
  }

  function resizeInput() {
    if (inputEl) {
      inputEl.style.height = 'auto';
      inputEl.style.height = `${Math.min(160, Math.max(38, inputEl.scrollHeight))}px`;
    }
  }

  export function submitPrompt(promptText: string) {
    if (!promptText || !promptText.trim() || isGenerating) return;

    const trimmed = promptText.trim();
    const userMsg: ChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const assistantMsgId = `ast-${Date.now()}`;
    const assistantMsg: ChatMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isStreaming: true
    };

    messages = [...messages, userMsg, assistantMsg];
    persistCurrentSession();
    currentInput = '';
    isGenerating = true;
    resizeInput();
    scrollToBottom();

    const reqId = `ai-req-${Date.now()}`;
    activeReqId = reqId;

    // Escuta eventos de streaming e conclusão do processo Rust
    cleanupListeners();

    Promise.all([
      listen(`ai-stream-${reqId}`, (event: any) => {
        const rawChunk = event.payload as string;
        if (!rawChunk) return;
        const cleanChunk = stripAnsi(rawChunk);
        if (!cleanChunk) return;

        const target = messages.find((m) => m.id === assistantMsgId);
        if (target) {
          target.content += cleanChunk;
          messages = [...messages];
          scrollToBottom();
        }
      }),
      listen(`ai-done-${reqId}`, (event: any) => {
        const exitCode = typeof event?.payload === 'number' ? event.payload : 0;
        const target = messages.find((m) => m.id === assistantMsgId);
        if (target) {
          target.isStreaming = false;
          if (!target.content.trim()) {
            if (exitCode !== 0) {
              target.content = `O processo de ${activeCliTool} finalizou com código ${exitCode}. Verifique a configuração do CLI no terminal.`;
            } else {
              target.content = 'Concluído com sucesso.';
            }
          }
          messages = [...messages];
          persistCurrentSession();
        }
        isGenerating = false;
        cleanupListeners();
        scrollToBottom();
      })
    ]).then(([unStream, unDone]) => {
      unlistenStream = unStream;
      unlistenDone = unDone;

      const hasHistory = messages.filter((m) => m.role === 'user').length > 1;

      invoke('run_ai_prompt', {
        reqId,
        cwd: currentFolderPath || null,
        cliTool: activeCliTool,
        prompt: trimmed,
        continueSession: hasHistory
      }).catch((err) => {
        const target = messages.find((m) => m.id === assistantMsgId);
        if (target) {
          target.content = `Erro ao invocar ${activeCliTool}: ${err}`;
          target.isStreaming = false;
          messages = [...messages];
          persistCurrentSession();
        }
        isGenerating = false;
        cleanupListeners();
        scrollToBottom();
      });
    });
  }

  function cleanupListeners() {
    if (unlistenStream) {
      unlistenStream();
      unlistenStream = null;
    }
    if (unlistenDone) {
      unlistenDone();
      unlistenDone = null;
    }
  }

  function handleStop() {
    if (activeReqId) {
      invoke('cancel_ai_prompt', { reqId: activeReqId }).catch(() => {});
    }
    isGenerating = false;
    const target = messages.find((m) => m.isStreaming);
    if (target) {
      target.isStreaming = false;
      target.content += '\n\n*(Interrompido pelo usuário)*';
      messages = [...messages];
      persistCurrentSession();
    }
    cleanupListeners();
  }

  function clearHistory() {
    if (isGenerating) handleStop();
    deleteSession(currentSessionId);
    messages = [];
  }

  function copyText(msg: ChatMessage) {
    if (!msg.content) return;
    navigator.clipboard.writeText(msg.content);
    msg.copied = true;
    messages = [...messages];
    setTimeout(() => {
      msg.copied = false;
      messages = [...messages];
    }, 1500);
  }

  function insertToEditor(msg: ChatMessage) {
    if (!msg.content || !onInsertText) return;
    onInsertText(msg.content);
    msg.inserted = true;
    messages = [...messages];
    setTimeout(() => {
      msg.inserted = false;
      messages = [...messages];
    }, 1500);
  }

  function handleKeydown(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      if (e.shiftKey) {
        tick().then(resizeInput);
        return;
      }
      e.preventDefault();
      submitPrompt(currentInput);
    }
  }

  function attachSelection() {
    if (getEditorSelection) {
      const sel = getEditorSelection();
      if (sel) {
        currentInput = currentInput
          ? `${currentInput}\n\nTrecho selecionado:\n\`\`\`\n${sel}\n\`\`\``
          : `Sobre este trecho do texto:\n\`\`\`\n${sel}\n\`\`\``;
        tick().then(() => {
          resizeInput();
          inputEl?.focus();
        });
      }
    }
  }

  function attachFullDocument() {
    if (getActiveDocContent) {
      const content = getActiveDocContent();
      if (content) {
        const title = activeDocTitle || 'documento';
        currentInput = currentInput
          ? `${currentInput}\n\nConteúdo completo de "${title}":\n\`\`\`markdown\n${content}\n\`\`\``
          : `Analise o conteúdo completo de "${title}":\n\`\`\`markdown\n${content}\n\`\`\``;
        tick().then(() => {
          resizeInput();
          inputEl?.focus();
        });
      }
    }
  }

  let previewText: string = '';
  let previewType: 'selection' | 'document' | 'none' = 'none';

  function updatePreview() {
    if (getEditorSelection) {
      const sel = getEditorSelection();
      if (sel && sel.trim()) {
        previewText = sel.trim();
        previewType = 'selection';
        return;
      }
    }
    if (getActiveDocContent) {
      const doc = getActiveDocContent();
      if (doc && doc.trim()) {
        previewText = doc.trim();
        previewType = 'document';
        return;
      }
    }
    previewText = '';
    previewType = 'none';
  }

  $: if (visible || activeDocTitle) {
    updatePreview();
  }

  let prevVisible = false;
  $: if (visible && !prevVisible) {
    prevVisible = true;
    setTimeout(() => {
      inputEl?.focus();
    }, 60);
  } else if (!visible && prevVisible) {
    prevVisible = false;
  }

  let panelWidth = 360;
  let isResizing = false;

  onMount(() => {
    const saved = localStorage.getItem('veu_ai_sidebar_width');
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 260 && parsed <= 800) {
        panelWidth = parsed;
      }
    }
    const savedDefault = localStorage.getItem('veu_ai_default_provider');
    if (savedDefault && AI_PROVIDERS[savedDefault]) {
      defaultProviderId = savedDefault;
      activeCliTool = savedDefault;
    }
    checkInstalledTools();
  });

  async function checkInstalledTools() {
    isCheckingProviders = true;
    try {
      const res: Record<string, boolean> = await invoke('check_ai_tools', {
        tools: ['agy', 'claude', 'muse']
      });
      providers = providers.map((p) => ({
        ...p,
        isInstalled: !!res[p.cli] || !!res[p.id]
      }));
    } catch (err) {
      console.error('Erro ao checar ferramentas de IA:', err);
    } finally {
      isCheckingProviders = false;
    }
  }

  function setDefaultProvider(id: string) {
    defaultProviderId = id;
    activeCliTool = id;
    localStorage.setItem('veu_ai_default_provider', id);
  }

  function handleInstallProvider(provider: AiProvider) {
    if (onRunTerminalCommand) {
      onRunTerminalCommand(provider.installCmd, `Instalar ${provider.name}`);
    }
  }

  function handleOpenTerminalSession(provider: AiProvider) {
    if (onRunTerminalCommand) {
      onRunTerminalCommand(provider.cli, provider.name);
    }
  }

  function handleOpenLiveTerminal() {
    if (onRunTerminalCommand) {
      onRunTerminalCommand(activeCliTool, `Chat IA (${activeCliTool})`);
    }
  }

  function handleRunPromptInTerminal() {
    if (!currentInput.trim()) {
      handleOpenLiveTerminal();
      return;
    }
    const promptEscaped = currentInput.replace(/"/g, '\\"');
    const cmdToRun =
      activeCliTool === 'agy'
        ? `agy --dangerously-skip-permissions -p "${promptEscaped}"`
        : activeCliTool === 'muse'
          ? `muse exec "${promptEscaped}"`
          : `${activeCliTool} -p "${promptEscaped}"`;
    if (onRunTerminalCommand) {
      onRunTerminalCommand(cmdToRun, `Chat IA (${activeCliTool})`);
    }
  }

  function handleFinishWizard() {
    localStorage.setItem('veu_ai_wizard_seen', 'true');
    activeView = 'chat';
  }

  let onMouseMoveRef: ((e: MouseEvent) => void) | null = null;
  let onMouseUpRef: (() => void) | null = null;

  function startResizing(e: MouseEvent) {
    e.preventDefault();
    isResizing = true;
    document.body.style.userSelect = 'none';
    const startX = e.clientX;
    const startW = panelWidth;

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (!isResizing) return;
      const delta = startX - moveEvent.clientX;
      panelWidth = Math.min(800, Math.max(260, startW + delta));
    };

    const onMouseUp = () => {
      if (isResizing) {
        isResizing = false;
        document.body.style.userSelect = '';
        localStorage.setItem('veu_ai_sidebar_width', String(panelWidth));
      }
      if (onMouseMoveRef) window.removeEventListener('mousemove', onMouseMoveRef);
      if (onMouseUpRef) window.removeEventListener('mouseup', onMouseUpRef);
      onMouseMoveRef = null;
      onMouseUpRef = null;
    };

    onMouseMoveRef = onMouseMove;
    onMouseUpRef = onMouseUp;
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  function handleWindowKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape' && visible) {
      e.preventDefault();
      onClose();
    }
  }

  onDestroy(() => {
    if (isResizing) {
      document.body.style.userSelect = '';
      if (onMouseMoveRef) window.removeEventListener('mousemove', onMouseMoveRef);
      if (onMouseUpRef) window.removeEventListener('mouseup', onMouseUpRef);
    }
    if (isGenerating && activeReqId) {
      invoke('cancel_ai_prompt', { reqId: activeReqId }).catch(() => {});
    }
    if (messages.length > 0) {
      persistCurrentSession();
    }
    cleanupListeners();
  });
</script>

<svelte:window on:keydown={handleWindowKeydown} />

{#if visible}
  <aside class="ai-drawer" style="width: {panelWidth}px;" aria-label="Chat IA Veu">
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div
      class="sidebar-resize-handle"
      on:mousedown={startResizing}
      role="separator"
      aria-label="Redimensionar Chat IA"
    ></div>

    <!-- Cabeçalho do Assistente -->
    <div class="drawer-header">
      {#if activeView === 'chat'}
        <div class="drawer-title">
          <button
            type="button"
            class="wand-icon-wrap retract-action-btn"
            title="Recolher Chat IA (Ctrl+L)"
            aria-label="Recolher Chat IA"
            on:click={onClose}
          >
            <BotMessageSquare size={16} class="icon-accent" />
          </button>
          <div class="title-meta">
            <span class="main-title">Chat IA</span>
            <div class="provider-select-wrap">
              <select
                class="provider-select"
                bind:value={activeCliTool}
                title="Alternar ferramenta de IA ativa"
              >
                {#each providers as p}
                  <option value={p.id}>
                    {p.name} {p.isInstalled ? '●' : '○'}
                  </option>
                {/each}
              </select>
            </div>
          </div>
        </div>

        <div class="header-actions">
          <button
            class="action-btn new-chat-btn"
            title="Iniciar Novo Chat (+)"
            on:click={handleStartNewChat}
          >
            <Plus size={14} />
          </button>
          {#if projectSessions.length > 0}
            <button
              class="action-btn history-toggle-btn"
              title="Últimas Conversas deste Projeto"
              on:click={handleStartNewChat}
            >
              <History size={13} />
            </button>
          {/if}
          <button
            class="action-btn"
            title="Acompanhar Chat IA no Terminal ao vivo"
            on:click={handleOpenLiveTerminal}
          >
            <TerminalSquare size={13} />
          </button>
          <button
            class="action-btn"
            title="Assistente de Boas-Vindas (Wizard)"
            on:click={() => (activeView = 'wizard')}
          >
            <Wand2 size={13} />
          </button>
          <button
            class="action-btn"
            title="Configurações do Assistente de IA"
            on:click={() => (activeView = 'settings')}
          >
            <Settings size={13} />
          </button>
          {#if messages.length > 0}
            <button class="action-btn" title="Limpar conversa" on:click={clearHistory}>
              <Trash2 size={13} />
            </button>
          {/if}
          <button class="action-btn close-btn" title="Fechar Assistente (Esc)" on:click={onClose}>
            <X size={15} />
          </button>
        </div>
      {:else}
        <div class="drawer-title">
          <button class="btn-back-header" on:click={() => (activeView = 'chat')}>
            <ArrowLeft size={14} />
            <span>Voltar ao Chat</span>
          </button>
        </div>
        <div class="header-actions">
          <button class="action-btn close-btn" title="Fechar Assistente (Esc)" on:click={onClose}>
            <X size={15} />
          </button>
        </div>
      {/if}
    </div>

    {#if activeView === 'wizard'}
      <AiWizardView
        {providers}
        selectedProviderId={defaultProviderId}
        isChecking={isCheckingProviders}
        onSelectDefault={setDefaultProvider}
        onInstallProvider={handleInstallProvider}
        onOpenTerminalSession={handleOpenTerminalSession}
        onRefreshStatus={checkInstalledTools}
        onFinishWizard={handleFinishWizard}
      />
    {:else if activeView === 'settings'}
      <AiSettingsView
        {providers}
        {defaultProviderId}
        {isCheckingProviders}
        onSelectDefault={setDefaultProvider}
        onRefreshStatus={checkInstalledTools}
        onOpenTerminalSession={handleOpenTerminalSession}
        onInstallProvider={handleInstallProvider}
        onOpenWizard={() => (activeView = 'wizard')}
      />
    {:else}
      <!-- Corpo das Mensagens -->
      <div class="drawer-body" bind:this={messagesContainerEl}>
        {#if messages.length === 0}
          <div class="empty-state">
            <!-- Botão de Ação Primária: Iniciar Novo Chat -->
            <button class="new-chat-hero-btn" on:click={() => inputEl?.focus()}>
              <Plus size={15} />
              <span>Iniciar Novo Chat</span>
            </button>

            <!-- Seção de Últimas Conversas Salvas do Projeto -->
            {#if projectSessions.length > 0}
              <div class="recent-sessions-box">
                <div class="recent-sessions-header">
                  <div class="header-title">
                    <History size={13} />
                    <span>Últimas Conversas deste Projeto</span>
                  </div>
                  <span class="sessions-count">{projectSessions.length} {projectSessions.length === 1 ? 'conversa' : 'conversas'}</span>
                </div>

                <div class="recent-sessions-list">
                  {#each projectSessions as session (session.id)}
                    <div
                      class="session-card"
                      class:active={session.id === currentSessionId}
                      role="button"
                      tabindex="0"
                      on:click={() => loadSession(session)}
                      on:keydown={(e) => e.key === 'Enter' && loadSession(session)}
                    >
                      <div class="session-card-left">
                        <MessageSquare size={14} class="session-icon" />
                        <div class="session-text-info">
                          <span class="session-title" title={session.title}>{session.title}</span>
                          <span class="session-meta">
                            {session.messages.length} {session.messages.length === 1 ? 'msg' : 'msgs'} · {formatRelativeTime(session.updatedAt)} · {session.cliTool}
                          </span>
                        </div>
                      </div>

                      <button
                        class="session-delete-btn"
                        title="Excluir conversa do histórico"
                        on:click|stopPropagation={() => deleteSession(session.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  {/each}
                </div>
              </div>
            {/if}

            <!-- Hero Card com Metadados e Status do Chat Ativo -->
            <div class="ai-hero-card">
              <div class="hero-header-row">
                <div class="hero-provider-info">
                  <span class="status-indicator-dot" class:online={providers.find((p) => p.id === activeCliTool)?.isInstalled}></span>
                  <span class="hero-provider-name">{AI_PROVIDERS[activeCliTool]?.name || 'Agente Local'}</span>
                  <span class="hero-cli-tag">{activeCliTool}</span>
                </div>
                <span class="hero-status-pill" class:ready={providers.find((p) => p.id === activeCliTool)?.isInstalled}>
                  {providers.find((p) => p.id === activeCliTool)?.isInstalled ? '● Pronto' : '○ CLI não detectado'}
                </span>
              </div>

              <div class="hero-meta-grid">
                <div class="meta-item">
                  <span class="meta-label">Pasta:</span>
                  <span class="meta-val folder" title={currentFolderPath || 'Nenhuma pasta aberta'}>
                    {currentFolderPath ? currentFolderPath.split(/[/\\]/).filter(Boolean).pop() || currentFolderPath : 'Nenhuma'}
                  </span>
                </div>
                <div class="meta-item">
                  <span class="meta-label">Arquivo:</span>
                  <span class="meta-val doc" title={activeDocTitle || 'Sem arquivo aberto'}>
                    {activeDocTitle || 'Nenhum'}
                  </span>
                </div>
                {#if activeDocStats}
                  <div class="meta-item">
                    <span class="meta-label">Métricas:</span>
                    <span class="meta-val stats">
                      {activeDocStats.words.toLocaleString()} palavras · ~{activeDocStats.tokens.toLocaleString()} tokens
                    </span>
                  </div>
                {/if}
              </div>

              {#if activeDocTitle && getActiveDocContent}
                <div class="hero-actions-bar">
                  <button class="hero-attach-btn" on:click={attachFullDocument} title="Anexar documento ativo ao prompt">
                    <FileText size={12} />
                    <span>Anexar Documento</span>
                  </button>
                  {#if getEditorSelection}
                    <button class="hero-attach-btn secondary" on:click={attachSelection} title="Anexar seleção atual">
                      <Paperclip size={12} />
                      <span>Anexar Seleção</span>
                    </button>
                  {/if}
                </div>
              {/if}

              <!-- Visualização Direta do Texto Lido pelo Chat Ativo -->
              <div class="hero-preview-box">
                <div class="preview-box-header">
                  <span class="preview-tag">
                    {#if previewType === 'selection'}
                      Trecho Selecionado no Editor
                    {:else if previewType === 'document'}
                      Conteúdo Lido ({activeDocTitle || 'documento'})
                    {:else}
                      Texto do Documento Ativo
                    {/if}
                  </span>
                  {#if previewText}
                    <span class="preview-char-count">{previewText.length} caracteres</span>
                  {/if}
                </div>

                {#if previewText}
                  <div class="preview-text-scroll">
                    {previewText}
                  </div>
                {:else}
                  <div class="preview-text-empty">
                    Abra um arquivo ou selecione um trecho no editor para validar a leitura da IA.
                  </div>
                {/if}
              </div>
            </div>

            <!-- Monitor de Terminal em Tempo Real para testes e identificação de saídas -->
            <div class="terminal-monitor-box">
              <button
                class="btn-terminal-monitor"
                on:click={handleOpenLiveTerminal}
                title="Abrir terminal dedicado para acompanhar execução ao vivo na tela"
              >
                <TerminalSquare size={13} />
                <span>Acompanhar tela no Terminal ({activeCliTool})</span>
              </button>
            </div>
          </div>
        {:else}
          <div class="messages-list">
            {#each messages as msg (msg.id)}
              <div class="message-row {msg.role}">
                <div class="message-bubble">
                  <div class="message-header">
                    <span class="message-sender">
                      {msg.role === 'user' ? 'Você' : activeCliTool.toUpperCase()}
                    </span>
                    <span class="message-time">{msg.timestamp}</span>
                  </div>

                  <div class="message-content">
                    {#if msg.role === 'assistant' && !msg.content && msg.isStreaming}
                      <div class="typing-indicator">
                        <span></span><span></span><span></span>
                      </div>
                    {:else if msg.role === 'assistant'}
                      <AiMessageRenderer
                        content={msg.content}
                        isStreaming={msg.isStreaming}
                        {onInsertText}
                      />
                    {:else}
                      <div class="content-text">{msg.content}</div>
                    {/if}
                  </div>

                  {#if msg.role === 'user'}
                    <div class="message-actions user-actions">
                      <button
                        class="msg-btn"
                        class:btn-active={msg.copied}
                        title="Copiar texto digitado"
                        on:click={() => copyText(msg)}
                      >
                        {#if msg.copied}
                          <Check size={11} /> Copiado
                        {:else}
                          <Copy size={11} /> Copiar
                        {/if}
                      </button>
                    </div>
                  {:else if msg.role === 'assistant' && msg.content && !msg.isStreaming}
                    <div class="message-actions">
                      <button
                        class="msg-btn"
                        class:btn-active={msg.copied}
                        title="Copiar resposta"
                        on:click={() => copyText(msg)}
                      >
                        {#if msg.copied}
                          <Check size={11} /> Copiado
                        {:else}
                          <Copy size={11} /> Copiar
                        {/if}
                      </button>

                      {#if onInsertText}
                        <button
                          class="msg-btn"
                          class:btn-active={msg.inserted}
                          title="Inserir no editor Markdown"
                          on:click={() => insertToEditor(msg)}
                        >
                          {#if msg.inserted}
                            <Check size={11} /> Inserido
                          {:else}
                            <CornerDownLeft size={11} /> No Editor
                          {/if}
                        </button>
                      {/if}
                    </div>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        {/if}
      </div>

      <!-- Rodapé: Entrada do Chat -->
      <div class="drawer-footer">
        <div class="input-container">
          <textarea
            bind:this={inputEl}
            bind:value={currentInput}
            rows="1"
            placeholder="Peça à IA para escrever, resumir ou revisar... (Enter envia)"
            on:keydown={handleKeydown}
            on:input={resizeInput}
            spellcheck="false"
          ></textarea>

          <div class="input-actions-bar">
            <button
              class="context-chip-btn"
              title="Anexar trecho selecionado no editor"
              on:click={attachSelection}
            >
              <FileText size={11} />
              <span>+ Seleção</span>
            </button>

            <button
              class="context-chip-btn terminal-chip-btn"
              title="Testar prompt abrindo no terminal para acompanhar saída na tela"
              on:click={handleRunPromptInTerminal}
            >
              <TerminalSquare size={11} />
              <span>Ver no Terminal</span>
            </button>

            <div class="action-submit-wrap">
              {#if isGenerating}
                <button class="stop-btn" title="Interromper geração" on:click={handleStop}>
                  <Square size={11} fill="currentColor" /> Parar
                </button>
              {:else}
                <button
                  class="send-btn"
                  class:can-send={!!currentInput.trim()}
                  title="Enviar mensagem (Enter)"
                  on:click={() => submitPrompt(currentInput)}
                  disabled={!currentInput.trim()}
                >
                  <Send size={12} />
                </button>
              {/if}
            </div>
          </div>
        </div>
      </div>
    {/if}
  </aside>
{/if}

<style>
  .sidebar-resize-handle {
    position: absolute;
    left: -3px;
    top: 0;
    bottom: 0;
    width: 6px;
    cursor: col-resize;
    background-color: transparent;
    transition: background-color 0.2s;
    z-index: 25;
  }

  .sidebar-resize-handle:hover,
  .sidebar-resize-handle:active {
    background-color: var(--veu-h1-color);
  }

  .ai-drawer {
    position: relative;
    height: 100%;
    flex-shrink: 0;
    max-width: 90vw;
    background-color: var(--veu-bg-sidebar);
    border-left: 1px solid var(--veu-border-color);
    box-shadow: -2px 0 10px rgba(0, 0, 0, 0.15);
    display: flex;
    flex-direction: column;
    z-index: 10;
    box-sizing: border-box;
    overflow: hidden;
  }

  .drawer-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 44px;
    padding: 0 12px;
    border-bottom: 1px solid var(--veu-border-color);
    background-color: var(--veu-bg-sidebar);
    box-sizing: border-box;
    flex-shrink: 0;
    user-select: none;
  }

  .drawer-title {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .wand-icon-wrap {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 26px;
    border-radius: 6px;
    background: rgba(244, 114, 182, 0.12);
    color: var(--veu-h1-color);
    border: 1px solid rgba(244, 114, 182, 0.2);
    cursor: pointer;
    padding: 0;
    transition: all 0.15s ease;
  }

  .wand-icon-wrap:hover {
    background: rgba(244, 114, 182, 0.25);
    border-color: rgba(244, 114, 182, 0.45);
    transform: scale(1.06);
  }

  .wand-icon-wrap:active {
    transform: scale(0.95);
  }

  .title-meta {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .provider-select-wrap {
    display: inline-flex;
    align-items: center;
  }

  .provider-select {
    background-color: var(--veu-active-item-bg);
    border: 1px solid var(--veu-border-color);
    color: var(--veu-text-color);
    font-size: 11px;
    font-weight: 500;
    border-radius: 4px;
    padding: 2px 6px;
    cursor: pointer;
    outline: none;
  }

  .btn-back-header {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    font-size: 12px;
    cursor: pointer;
    opacity: 0.8;
    padding: 4px 6px;
    border-radius: 4px;
    transition: all 0.15s ease;
  }

  .btn-back-header:hover {
    opacity: 1;
    color: var(--veu-h1-color);
    background-color: var(--veu-active-item-bg);
  }

  .main-title {
    font-size: 13px;
    font-weight: 600;
    color: var(--veu-text-color);
  }

  .agent-badge {
    font-size: 9px;
    font-weight: 700;
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(192, 132, 252, 0.2);
    color: var(--veu-h2-color);
    letter-spacing: 0.5px;
  }

  .header-actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .action-btn {
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    cursor: pointer;
    padding: 5px;
    border-radius: 4px;
    opacity: 0.7;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: opacity 0.15s, background-color 0.15s, color 0.15s;
  }

  .action-btn:hover {
    opacity: 1;
    background-color: var(--veu-active-item-bg);
  }

  .action-btn.close-btn:hover {
    color: #ef4444;
  }

  .drawer-body {
    flex: 1;
    overflow-y: auto;
    padding: 14px;
    display: flex;
    flex-direction: column;
    user-select: text;
    -webkit-user-select: text;
  }

  /* Estado Inicial (Vazio) */
  .empty-state {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    margin: auto 0;
    padding: 16px 8px;
    user-select: text;
  }

  .new-chat-hero-btn {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 14px;
    border-radius: 8px;
    background: linear-gradient(135deg, var(--veu-h1-color, #cba6f7), var(--veu-h2-color, #f5c2e7));
    color: #11111b;
    font-size: 13px;
    font-weight: 600;
    border: none;
    cursor: pointer;
    margin-bottom: 14px;
    box-shadow: 0 2px 8px rgba(203, 166, 247, 0.25);
    transition: all 0.15s ease;
  }

  .new-chat-hero-btn:hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgba(203, 166, 247, 0.35);
    filter: brightness(1.05);
  }

  .new-chat-hero-btn:active {
    transform: translateY(0);
  }

  .recent-sessions-box {
    width: 100%;
    box-sizing: border-box;
    background: var(--veu-active-item-bg);
    border: 1px solid var(--veu-border-color);
    border-radius: 8px;
    padding: 10px 12px;
    margin-bottom: 14px;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .recent-sessions-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 11.5px;
    color: var(--veu-text-color);
    font-weight: 600;
    padding-bottom: 4px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
  }

  .recent-sessions-header .header-title {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--veu-h1-color, #cba6f7);
  }

  .recent-sessions-header .sessions-count {
    font-size: 10.5px;
    color: var(--veu-text-muted, #a6adc8);
    font-weight: normal;
  }

  .recent-sessions-list {
    display: flex;
    flex-direction: column;
    gap: 5px;
    max-height: 180px;
    overflow-y: auto;
  }

  .session-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 7px 9px;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.03);
    border: 1px solid transparent;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .session-card:hover {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(203, 166, 247, 0.25);
  }

  .session-card.active {
    background: rgba(203, 166, 247, 0.12);
    border-color: var(--veu-h1-color, #cba6f7);
  }

  .session-card-left {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    flex: 1;
  }

  :global(.session-icon) {
    color: var(--veu-h1-color, #cba6f7);
    flex-shrink: 0;
  }

  .session-text-info {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .session-title {
    font-size: 12px;
    font-weight: 500;
    color: var(--veu-text-color);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .session-meta {
    font-size: 10.5px;
    color: var(--veu-text-muted, #a6adc8);
  }

  .session-delete-btn {
    background: transparent;
    border: none;
    color: var(--veu-text-muted, #a6adc8);
    cursor: pointer;
    padding: 3px;
    border-radius: 4px;
    opacity: 0.5;
    transition: all 0.15s ease;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .session-delete-btn:hover {
    opacity: 1;
    color: #ef4444;
    background: rgba(239, 68, 68, 0.12);
  }

  .terminal-monitor-box {
    width: 100%;
    margin-top: 6px;
  }

  .btn-terminal-monitor {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    padding: 9px 12px;
    border-radius: 6px;
    background: rgba(127, 127, 127, 0.08);
    border: 1px dashed var(--veu-border-color);
    color: var(--veu-text-color);
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .btn-terminal-monitor:hover {
    background: var(--veu-active-item-bg);
    border-color: var(--veu-h2-color);
    color: var(--veu-h2-color);
  }

  /* Hero Card de Metadados do Chat Ativo */
  .ai-hero-card {
    width: 100%;
    box-sizing: border-box;
    background: var(--veu-active-item-bg);
    border: 1px solid var(--veu-border-color);
    border-radius: 8px;
    padding: 10px 12px;
    margin-bottom: 14px;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .hero-header-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .hero-provider-info {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .status-indicator-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background-color: #94a3b8;
  }

  .status-indicator-dot.online {
    background-color: #22c55e;
    box-shadow: 0 0 6px rgba(34, 197, 94, 0.4);
  }

  .hero-provider-name {
    font-size: 12px;
    font-weight: 600;
    color: var(--veu-text-color);
  }

  .hero-cli-tag {
    font-size: 10px;
    font-family: monospace;
    background: rgba(255, 255, 255, 0.06);
    padding: 1px 4px;
    border-radius: 3px;
    color: var(--veu-h2-color);
  }

  .hero-status-pill {
    font-size: 10.5px;
    font-weight: 500;
    padding: 2px 7px;
    border-radius: 12px;
    background: rgba(148, 163, 184, 0.12);
    color: #94a3b8;
  }

  .hero-status-pill.ready {
    background: rgba(34, 197, 94, 0.12);
    color: #22c55e;
  }

  .hero-meta-grid {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 11px;
    border-top: 1px solid rgba(255, 255, 255, 0.05);
    padding-top: 6px;
  }

  .meta-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    overflow: hidden;
  }

  .meta-label {
    opacity: 0.65;
    flex-shrink: 0;
  }

  .meta-val {
    font-weight: 500;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    text-align: right;
  }

  .meta-val.folder {
    color: var(--veu-h3-color);
  }

  .meta-val.doc {
    color: var(--veu-h1-color);
  }

  .meta-val.stats {
    font-family: monospace;
    font-size: 10.5px;
    opacity: 0.85;
  }

  .hero-actions-bar {
    display: flex;
    gap: 6px;
    padding-top: 4px;
  }

  .hero-attach-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    background: rgba(203, 166, 247, 0.12);
    border: 1px solid rgba(203, 166, 247, 0.25);
    color: var(--veu-h1-color);
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 10.5px;
    cursor: pointer;
    transition: all 0.15s ease;
    flex: 1;
    justify-content: center;
  }

  .hero-attach-btn:hover {
    background: rgba(203, 166, 247, 0.22);
    border-color: rgba(203, 166, 247, 0.4);
  }

  .hero-attach-btn.secondary {
    background: transparent;
    border-color: var(--veu-border-color);
    color: var(--veu-text-color);
    opacity: 0.8;
  }

  .hero-attach-btn.secondary:hover {
    opacity: 1;
    background: var(--veu-active-item-bg);
  }

  /* Bloco de Visualização Direta do Texto Lido */
  .hero-preview-box {
    margin-top: 4px;
    background: rgba(0, 0, 0, 0.22);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 6px;
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: left;
  }

  .preview-box-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 10px;
    opacity: 0.75;
    font-weight: 500;
  }

  .preview-tag {
    color: var(--veu-h3-color);
    letter-spacing: 0.2px;
  }

  .preview-char-count {
    font-family: monospace;
    font-size: 9.5px;
    opacity: 0.7;
  }

  .preview-text-scroll {
    max-height: 120px;
    overflow-y: auto;
    font-family: var(--veu-font-mono, monospace);
    font-size: 11px;
    line-height: 1.45;
    white-space: pre-wrap;
    word-break: break-word;
    color: var(--veu-text-color);
    opacity: 0.9;
    padding-right: 4px;
    background: transparent;
  }

  .preview-text-empty {
    font-size: 11px;
    font-style: italic;
    opacity: 0.55;
    color: var(--veu-text-color);
  }

  /* Lista de Mensagens */
  .messages-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    user-select: text;
  }

  .message-row {
    display: flex;
    flex-direction: column;
    width: 100%;
    user-select: text;
  }

  .message-row.user {
    align-items: flex-end;
  }

  .message-row.assistant {
    align-items: flex-start;
  }

  .message-bubble {
    max-width: 92%;
    padding: 10px 12px;
    border-radius: 8px;
    font-size: 12.5px;
    line-height: 1.5;
    word-break: break-word;
    box-sizing: border-box;
    user-select: text !important;
    -webkit-user-select: text !important;
  }

  .message-row.user .message-bubble {
    background: linear-gradient(135deg, rgba(244, 114, 182, 0.15), rgba(192, 132, 252, 0.18));
    border: 1px solid rgba(244, 114, 182, 0.35);
    color: var(--veu-text-color);
  }

  .message-row.assistant .message-bubble {
    background-color: rgba(127, 127, 127, 0.08);
    border: 1px solid var(--veu-border-color);
    color: var(--veu-text-color);
  }

  .message-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
    font-size: 10px;
    opacity: 0.65;
    user-select: none;
  }

  .message-sender {
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }

  .content-text {
    white-space: pre-wrap;
    font-family: inherit;
    user-select: text !important;
    -webkit-user-select: text !important;
  }

  .message-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-top: 8px;
    padding-top: 6px;
    border-top: 1px dashed var(--veu-border-color);
    user-select: none;
  }

  .message-actions.user-actions {
    justify-content: flex-end;
  }

  .msg-btn {
    display: flex;
    align-items: center;
    gap: 4px;
    background: transparent;
    border: 1px solid var(--veu-border-color);
    color: var(--veu-text-color);
    padding: 2px 6px;
    border-radius: 4px;
    font-size: 10px;
    cursor: pointer;
    opacity: 0.75;
    transition: opacity 0.15s, background-color 0.15s, color 0.15s;
  }

  .msg-btn:hover {
    opacity: 1;
    background-color: var(--veu-active-item-bg);
    color: var(--veu-h2-color);
  }

  .msg-btn.btn-active {
    background-color: rgba(74, 222, 128, 0.15);
    border-color: rgba(74, 222, 128, 0.4);
    color: #4ade80;
    opacity: 1;
  }

  .typing-indicator {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 0;
  }

  .typing-indicator span {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background-color: var(--veu-h1-color);
    animation: typingBounce 1.2s infinite ease-in-out;
  }

  .typing-indicator span:nth-child(2) {
    animation-delay: 0.2s;
  }
  .typing-indicator span:nth-child(3) {
    animation-delay: 0.4s;
  }

  @keyframes typingBounce {
    0%,
    80%,
    100% {
      transform: scale(0.6);
      opacity: 0.4;
    }
    40% {
      transform: scale(1);
      opacity: 1;
    }
  }

  /* Rodapé / Input */
  .drawer-footer {
    padding: 10px 12px;
    border-top: 1px solid var(--veu-border-color);
    background-color: rgba(0, 0, 0, 0.08);
  }

  .input-container {
    display: flex;
    flex-direction: column;
    background-color: var(--veu-bg-app);
    border: 1px solid var(--veu-border-color);
    border-radius: 8px;
    padding: 8px 10px 6px 10px;
    transition: border-color 0.15s;
  }

  .input-container:focus-within {
    border-color: var(--veu-h1-color);
  }

  textarea {
    width: 100%;
    min-height: 38px;
    background: transparent;
    border: none;
    outline: none;
    color: var(--veu-text-color);
    font-family: inherit;
    font-size: 12px;
    line-height: 1.45;
    resize: none;
    max-height: 160px;
    padding: 0;
    margin: 0;
    box-sizing: border-box;
    user-select: text !important;
    -webkit-user-select: text !important;
  }

  textarea::placeholder {
    color: var(--veu-text-color);
    opacity: 0.4;
    font-size: 11px;
  }

  .input-actions-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-top: 6px;
    padding-top: 4px;
    border-top: 1px dashed rgba(127, 127, 127, 0.15);
  }

  .context-chip-btn {
    display: flex;
    align-items: center;
    gap: 4px;
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    font-size: 10px;
    opacity: 0.65;
    cursor: pointer;
    padding: 2px 4px;
    border-radius: 3px;
    transition: opacity 0.15s, color 0.15s;
  }

  .context-chip-btn:hover {
    opacity: 1;
    color: var(--veu-h1-color);
  }

  .context-chip-btn.terminal-chip-btn {
    color: var(--veu-h2-color);
    opacity: 0.85;
    border: 1px dashed rgba(74, 222, 128, 0.3);
    padding: 2px 6px;
  }

  .context-chip-btn.terminal-chip-btn:hover {
    opacity: 1;
    background: rgba(74, 222, 128, 0.1);
    border-color: var(--veu-h2-color);
  }

  .action-submit-wrap {
    display: flex;
    align-items: center;
  }

  .send-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: 4px;
    border: none;
    background: var(--veu-active-item-bg);
    color: var(--veu-text-color);
    opacity: 0.4;
    cursor: not-allowed;
    transition: background 0.15s, color 0.15s, opacity 0.15s;
  }

  .send-btn.can-send {
    background: linear-gradient(135deg, var(--veu-h1-color), var(--veu-h2-color));
    color: #ffffff;
    opacity: 1;
    cursor: pointer;
  }

  .stop-btn {
    display: flex;
    align-items: center;
    gap: 4px;
    background: rgba(239, 68, 68, 0.2);
    color: #ef4444;
    border: 1px solid rgba(239, 68, 68, 0.35);
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 10.5px;
    font-weight: 600;
    cursor: pointer;
  }

  .stop-btn:hover {
    background: rgba(239, 68, 68, 0.3);
  }
</style>
