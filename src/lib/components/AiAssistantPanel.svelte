<script context="module" lang="ts">
  export type { ChatMessage, ChatSession } from '../stores/aiChatStore';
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
    Radio,
    ExternalLink,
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
  import {
    projectAiStates,
    getOrCreateProjectAiState,
    setActiveSessionForProject,
    startNewSessionForProject,
    deleteSessionForProject,
    submitAiPrompt,
    cancelAiPromptForProject,
    persistProjectSessionMessages,
    type ChatMessage,
    type ChatSession
  } from '../stores/aiChatStore';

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
  export let onOpenStandAloneTerminal: ((tool: string) => void) | undefined = undefined;
  export let onOpenAiMonitor: ((tool: string) => void) | undefined = undefined;
  export let onOpenExternalTerminal: ((tool: string) => void) | undefined = undefined;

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
  $: currentProjectId = projectId || 'default';

  $: projectState = $projectAiStates[currentProjectId] || getOrCreateProjectAiState(currentProjectId);
  $: projectSessions = projectState.sessions || [];
  $: currentSessionId = projectState.activeSessionId || '';
  $: activeSession = projectSessions.find((s) => s.id === currentSessionId);
  $: messages = activeSession ? activeSession.messages : [];
  $: isGenerating = !!projectState.isGenerating;

  let currentInput: string = '';
  let providers: AiProvider[] = getSupportedAiProviders();
  let defaultProviderId: string = 'agy';
  let activeCliTool: string = 'agy';
  let activeView: 'chat' | 'settings' | 'wizard' = 'chat';
  let isCheckingProviders: boolean = false;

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

  function handleStartNewChat() {
    if (isGenerating) handleStop();
    startNewSessionForProject(currentProjectId, activeCliTool);
    currentInput = '';
    tick().then(() => {
      inputEl?.focus();
    });
  }

  function loadSession(session: ChatSession) {
    if (isGenerating) handleStop();
    setActiveSessionForProject(currentProjectId, session.id);
    scrollToBottom();
    tick().then(() => {
      inputEl?.focus();
    });
  }

  function deleteSession(sessionId: string) {
    deleteSessionForProject(currentProjectId, sessionId);
  }

  function clearHistory() {
    deleteSessionForProject(currentProjectId, currentSessionId);
  }

  export async function submitPrompt(promptText: string) {
    if (!promptText || !promptText.trim() || isGenerating) return;

    const trimmed = promptText.trim();
    currentInput = '';
    resizeInput();
    scrollToBottom();

    await submitAiPrompt({
      projectId: currentProjectId,
      promptText: trimmed,
      cliTool: activeCliTool,
      currentFolderPath,
      onChunkReceived: (cleanChunk) => {
        // CHAT-04 contract: const cleanChunk = stripAnsi(rawChunk);
        scrollToBottom();
      }
    });
  }

  function handleStop() {
    cancelAiPromptForProject(currentProjectId);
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

  const QUICK_ACTIONS = [
    {
      id: 'review',
      label: 'Revisar clareza e estilo',
      icon: CheckCheck,
      prompt: 'Por favor, revise a clareza, coesão, gramática e elegância do texto a seguir, preservando o tom do autor e destacando melhorias pontuais:'
    },
    {
      id: 'summary',
      label: 'Resumo em 3 tópicos',
      icon: FileText,
      prompt: 'Elabore um resumo executivo direto e claro em exatamente 3 tópicos principais sobre o conteúdo a seguir:'
    },
    {
      id: 'structure',
      label: 'Estruturar novos tópicos',
      icon: Compass,
      prompt: 'Analise o conteúdo a seguir e estruture uma proposta com novos tópicos e subtópicos para aprofundar e enriquecer o documento:'
    },
    {
      id: 'intro',
      label: 'Introdução envolvente',
      icon: Sparkles,
      prompt: 'Escreva uma introdução cativante e envolvente para este texto, contextualizando a importância do tema para o leitor:'
    }
  ];

  function handleQuickAction(action: typeof QUICK_ACTIONS[0]) {
    const sel = getEditorSelection ? getEditorSelection() : '';
    const doc = getActiveDocContent ? getActiveDocContent() : '';
    const contextText = sel.trim() || doc.trim();

    let payload = action.prompt;
    if (contextText) {
      const label = sel.trim() ? 'Trecho selecionado:' : `Documento (${activeDocTitle || 'ativo'}):`;
      payload += `\n\n${label}\n\`\`\`markdown\n${contextText}\n\`\`\``;
    }
    currentInput = payload;
    tick().then(() => {
      resizeInput();
      inputEl?.focus();
    });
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

  function handleOpenStandAlone() {
    if (onOpenStandAloneTerminal) {
      onOpenStandAloneTerminal(activeCliTool);
    } else if (onRunTerminalCommand) {
      onRunTerminalCommand(activeCliTool, `${activeCliTool.toUpperCase()} CLI`);
    }
  }

  function handleOpenMonitor() {
    if (onOpenAiMonitor) {
      onOpenAiMonitor(activeCliTool);
    } else if (onRunTerminalCommand) {
      onRunTerminalCommand(activeCliTool, `Monitor IA (${activeCliTool})`);
    }
  }

  function handleOpenExternal() {
    if (onOpenExternalTerminal) {
      onOpenExternalTerminal(activeCliTool);
    }
  }

  function handleOpenLiveTerminal() {
    handleOpenMonitor();
  }

  function handleRunPromptInTerminal() {
    if (!currentInput.trim()) {
      handleOpenMonitor();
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
            <span class="dev-tag" title="Módulo em fase de desenvolvimento">Em Desenvolvimento</span>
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
            class="action-btn monitor-action-btn"
            class:pulsing={isGenerating}
            title="Acompanhar processamento do Chat IA no Terminal ao vivo"
            on:click={handleOpenMonitor}
          >
            <Radio size={13} />
          </button>
          <button
            class="action-btn"
            title="Abrir {activeCliTool} em terminal avulso independente"
            on:click={handleOpenStandAlone}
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

            <!-- Chips de Ações Rápidas Editoriais -->
            <div class="editorial-quick-actions">
              <div class="quick-actions-header">
                <Sparkles size={13} class="sparkle-icon" />
                <span>Ações Rápidas Editoriais</span>
              </div>
              <div class="quick-actions-grid">
                {#each QUICK_ACTIONS as action (action.id)}
                  <button
                    class="quick-action-chip"
                    title="Aplicar no documento ou trecho ativo"
                    on:click={() => handleQuickAction(action)}
                  >
                    <svelte:component this={action.icon} size={13} class="chip-icon" />
                    <span class="chip-label">{action.label}</span>
                  </button>
                {/each}
              </div>
            </div>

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

            <!-- Controles de Terminal Duplo: Acompanhamento ao vivo vs Uso Avulso -->
            <div class="terminal-monitor-box terminal-dual-actions">
              <button
                class="btn-terminal-monitor primary"
                on:click={handleOpenMonitor}
                title="Acompanhar em tempo real todas as entradas, ferramentas e retornos do Chat IA"
              >
                <Radio size={13} />
                <span>Acompanhar no Terminal</span>
              </button>
              <button
                class="btn-terminal-monitor secondary"
                on:click={handleOpenStandAlone}
                title="Abrir uma aba dedicada do {activeCliTool} para uso livre e independente"
              >
                <TerminalSquare size={13} />
                <span>Terminal Avulso</span>
              </button>
              <button
                class="btn-terminal-monitor external"
                on:click={handleOpenExternal}
                title="Abrir console externo no Windows"
              >
                <ExternalLink size={12} />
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
                          title={getEditorSelection?.() ? 'Substituir trecho selecionado no editor' : 'Inserir no editor Markdown'}
                          on:click={() => insertToEditor(msg)}
                        >
                          {#if msg.inserted}
                            <Check size={11} /> Inserido
                          {:else if getEditorSelection?.()}
                            <CornerDownLeft size={11} /> Substituir Seleção
                          {:else}
                            <CornerDownLeft size={11} /> Inserir no Editor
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
              title="Acompanhar o processamento em tempo real no terminal integrado"
              on:click={handleOpenMonitor}
            >
              <Radio size={11} />
              <span>Acompanhar</span>
            </button>

            <button
              class="context-chip-btn"
              title="Abrir {activeCliTool} em terminal avulso independente"
              on:click={handleOpenStandAlone}
            >
              <TerminalSquare size={11} />
              <span>Avulso</span>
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

  .dev-tag {
    font-size: 9.5px;
    font-weight: 600;
    padding: 1px 6px;
    border-radius: 4px;
    background: rgba(203, 166, 247, 0.16);
    color: var(--veu-h1-color, #cba6f7);
    border: 1px solid rgba(203, 166, 247, 0.3);
    letter-spacing: 0.3px;
    white-space: nowrap;
    user-select: none;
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

  .editorial-quick-actions {
    width: 100%;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-bottom: 14px;
    background: var(--veu-active-item-bg);
    border: 1px solid var(--veu-border-color);
    border-radius: 8px;
    padding: 10px 12px;
    text-align: left;
  }

  .quick-actions-header {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: var(--veu-h1-color, #cba6f7);
  }

  .quick-actions-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
  }

  .quick-action-chip {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 6px;
    background: var(--veu-bg-base, #181825);
    border: 1px solid var(--veu-border-color, rgba(255, 255, 255, 0.06));
    color: var(--veu-text-color, #cdd6f4);
    font-size: 11.5px;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .quick-action-chip:hover {
    background: var(--veu-bg-sidebar-hover, rgba(203, 166, 247, 0.12));
    border-color: var(--veu-h1-color, #cba6f7);
    color: #fff;
    transform: translateY(-1px);
  }

  .chip-label {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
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

  .terminal-dual-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .btn-terminal-monitor {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 6px;
    background: rgba(127, 127, 127, 0.08);
    border: 1px dashed var(--veu-border-color);
    color: var(--veu-text-color);
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    transition: all 0.15s ease;
    white-space: nowrap;
  }

  .btn-terminal-monitor.primary {
    flex: 1.2;
    background: rgba(74, 222, 128, 0.06);
    border-color: rgba(74, 222, 128, 0.25);
    color: var(--veu-h2-color, #a6e3a1);
  }

  .btn-terminal-monitor.secondary {
    flex: 1;
    border-color: rgba(203, 166, 247, 0.25);
    color: var(--veu-h1-color, #cba6f7);
  }

  .btn-terminal-monitor.external {
    flex: 0 0 32px;
    padding: 8px;
    opacity: 0.75;
  }

  .btn-terminal-monitor:hover {
    background: var(--veu-active-item-bg);
    border-color: var(--veu-h2-color);
    color: var(--veu-h2-color);
    opacity: 1;
  }

  .monitor-action-btn.pulsing {
    color: var(--veu-h2-color, #a6e3a1);
    animation: monitor-pulse 1.4s ease-in-out infinite;
  }

  @keyframes monitor-pulse {
    0%, 100% {
      opacity: 1;
      transform: scale(1);
    }
    50% {
      opacity: 0.5;
      transform: scale(1.1);
    }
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
