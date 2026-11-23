<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { listen, type UnlistenFn } from '@tauri-apps/api/event';
  import { getCurrentWindow } from '@tauri-apps/api/window';
  import { open } from '@tauri-apps/plugin-dialog';
  import { Columns, Rows, X, Minimize2 } from 'lucide-svelte';
  import TopBar from './lib/components/TopBar.svelte';
  import Sidebar from './lib/components/Sidebar.svelte';
  import ProjectSidebar from './lib/components/ProjectSidebar.svelte';
  import TabBar from './lib/components/TabBar.svelte';
  import Editor from './lib/components/Editor.svelte';
  import ImageViewer from './lib/components/ImageViewer.svelte';
  import CodeViewer from './lib/components/CodeViewer.svelte';
  import FrontmatterBanner from './lib/components/FrontmatterBanner.svelte';
  import ThemeSettings from './lib/components/ThemeSettings.svelte';
  import AiAssistantPanel from './lib/components/AiAssistantPanel.svelte';
  import TerminalPanel from './lib/components/TerminalPanel.svelte';
  import StatusBar from './lib/components/StatusBar.svelte';
  import FindReplaceBar from './lib/components/FindReplaceBar.svelte';
  import QuickOpenModal from './lib/components/QuickOpenModal.svelte';
  import GlobalSearchModal from './lib/components/GlobalSearchModal.svelte';
  import TemplateModal from './lib/components/TemplateModal.svelte';
  import CloudSyncModal from './lib/components/CloudSyncModal.svelte';
  import VeuModal, { type ModalType } from './lib/components/VeuModal.svelte';
  import ActiveTaskBanner from './lib/components/ActiveTaskBanner.svelte';
  import AuditDiffModal from './lib/components/AuditDiffModal.svelte';
  import GuardrailsModal from './lib/components/GuardrailsModal.svelte';
  import { findConstitutionFile } from './lib/services/constitutionService';
  import { taskLockStore, extractTasksFromMarkdown, type LockedTask } from './lib/stores/taskLockStore';
  import { diffAuditStore } from './lib/stores/diffAuditStore';
  import { guardrailsStore, formatFailureForCli } from './lib/stores/guardrailsStore';
  import {
    appendAdrToSpecMarkdown,
    markTaskCompletedInMarkdown,
    resolveSiblingSpecPath
  } from './lib/utils/adrAndChecklist';
  import { formatDocument } from './lib/utils/codeFormatter';
  import type { DocumentTemplate } from './lib/utils/templateRegistry';
  import { scanBacklinksForFile, type BacklinkItem } from './lib/utils/backlinkScanner';
  import { extractFrontmatter, attachFrontmatter } from './lib/utils/frontmatter';
  import { estimateTokens, collectTextFilePaths, buildContextPayload } from './lib/utils/aiContext';
  import { serializeDocToHtml, copyFormattedHtml, setActiveDocumentDir, veuMarkdownParser } from './lib/editor/proseMirrorSetup';
  import { Slice } from 'prosemirror-model';
  import { initTheme, setTheme, getTheme, subscribeTheme } from './lib/theme/themeStore';
  import { fsService } from './lib/services/fsService';
  import { cloudSyncService, type SyncStatus } from './lib/services/cloudSyncService';
  import {
    loadProjectsFromStorage,
    saveProjectsToStorage as storeSaveProjects,
    loadRecentProjectsFromStorage,
    addOrUpdateRecent as storeAddRecent,
    removeRecentProject as storeRemoveRecent,
    clearRecentProjects as storeClearRecents
  } from './lib/stores/projectStore';
  import type { FileNode, TabItem, HeadingItem, ProjectWorkspace, RecentProject } from './lib/types';
  import type { EditorView } from 'prosemirror-view';

  // Estados de múltiplos projetos inicializados síncronos da persistência local
  const initialProjectsData = loadProjectsFromStorage();
  let openProjects: ProjectWorkspace[] = initialProjectsData.projects;
  let activeProjectId: string | null = initialProjectsData.activeId;
  const initialActiveProject = openProjects.find((p) => p.id === activeProjectId) || openProjects[0] || null;
  let recentProjects: RecentProject[] = loadRecentProjectsFromStorage();

  // Estados principais do projeto ativo inicial
  let currentFolderPath: string = initialActiveProject?.folderPath || '';
  let fileTree: FileNode[] = [];
  const projectFileTrees = new Map<string, FileNode[]>();
  let tabs: TabItem[] = [];
  let activeTabId: string | null = null;
  let headings: HeadingItem[] = [];
  let activeBacklinks: BacklinkItem[] = [];
  let backlinkScanTimer: any = null;
  let stats = { words: 0, chars: 0, tokens: 0, readTime: '1 min de leitura' };
  let statusNotification = '';

  function getInitialTerminalState() {
    return {
      open: initialActiveProject ? !!initialActiveProject.terminalOpen : false,
      orientation: (initialActiveProject?.terminalOrientation || 'horizontal') as 'horizontal' | 'vertical',
      maximized: initialActiveProject ? !!initialActiveProject.terminalMaximized : false
    };
  }
  const initialTerminalState = getInitialTerminalState();

  // Painéis visíveis
  let sidebarOpen = true;
  let themeSettingsOpen = false;
  let aiAssistantOpen = false;
  let terminalOpen = initialTerminalState.open;
  let terminalOrientation: 'horizontal' | 'vertical' = initialTerminalState.orientation;
  let terminalMaximized: boolean = initialTerminalState.maximized;
  let terminalSessionStatus = { hasActiveSession: false, sessionTitle: '', attentionNeeded: false };
  let findReplaceOpen = false;
  let findReplaceShowReplace = false;
  let smartPasteSanitizeAi = true;
  let quickOpenVisible = false;
  let globalSearchVisible = false;
  let templateModalOpen = false;
  let cloudSyncModalOpen = false;
  let auditModalOpen = false;

  $: if (currentFolderPath) {
    diffAuditStore.refresh(currentFolderPath);
  }

  // Estados de Split View (Edição Lado a Lado)
  let splitActive = false;
  let splitOrientation: 'vertical' | 'horizontal' = 'vertical';
  let secondaryTabId: string | null = null;
  let splitRatio = 50;
  let isResizingSplit = false;

  // Estado do Modo Zen (Imersão Total / Foco Sem Distrações - ZEN-01..ZEN-04)
  let zenMode = false;

  function toggleZenMode() {
    zenMode = !zenMode;
    if (zenMode) {
      statusNotification = 'Modo Zen ativado. Pressione Esc ou F11 para sair.';
      setTimeout(() => (statusNotification = ''), 3000);
    }
  }

  // Estados de Ergonomia: Modo Máquina de Escrever e Modo de Foco (TYPE-01..TYPE-04)
  let typewriterMode = false;
  let focusMode = false;

  function toggleTypewriterMode() {
    typewriterMode = !typewriterMode;
    try {
      localStorage.setItem('veu_typewriter_mode', String(typewriterMode));
    } catch {}
    statusNotification = typewriterMode
      ? 'Modo Máquina de Escrever ativado (Alt+T)'
      : 'Modo Máquina de Escrever desativado';
    setTimeout(() => (statusNotification = ''), 2000);
  }

  function toggleFocusMode() {
    focusMode = !focusMode;
    try {
      localStorage.setItem('veu_focus_mode', String(focusMode));
    } catch {}
    statusNotification = focusMode
      ? 'Modo de Foco por Parágrafo ativado (Alt+F)'
      : 'Modo de Foco desativado';
    setTimeout(() => (statusNotification = ''), 2000);
  }
  let cloudSyncStatus: SyncStatus = 'disabled';
  let pendingSyncCount: number = 0;
  let unsubSync: (() => void) | null = null;

  let activeEditorView: EditorView | null = null;
  let editorRef: any = null;
  let terminalPanelRef: TerminalPanel | null = null;
  let aiPanelRef: any = null;

  // Estados do Modal Universal (substitui prompt, confirm e alert nativos do browser)
  let modalVisible: boolean = false;
  let modalType: ModalType = 'confirm';
  let modalTitle: string = '';
  let modalMessage: string = '';
  let modalDefaultValue: string = '';
  let modalPlaceholder: string = '';
  let modalConfirmText: string = 'Confirmar';
  let modalCancelText: string = 'Cancelar';
  let modalDanger: boolean = false;
  let modalIconType: 'file' | 'folder' | 'edit' | 'warning' | 'info' | 'question' = 'question';
  let modalResolve: ((val: any) => void) | null = null;

  function openPromptModal(options: {
    title: string;
    message?: string;
    defaultValue?: string;
    placeholder?: string;
    confirmText?: string;
    cancelText?: string;
    iconType?: 'file' | 'folder' | 'edit' | 'question';
  }): Promise<string | null> {
    return new Promise((resolve) => {
      modalType = 'prompt';
      modalTitle = options.title;
      modalMessage = options.message || '';
      modalDefaultValue = options.defaultValue || '';
      modalPlaceholder = options.placeholder || '';
      modalConfirmText = options.confirmText || 'Confirmar';
      modalCancelText = options.cancelText || 'Cancelar';
      modalDanger = false;
      modalIconType = options.iconType || 'edit';
      modalResolve = resolve;
      modalVisible = true;
    });
  }

  function openConfirmModal(options: {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    danger?: boolean;
    iconType?: 'warning' | 'question' | 'file' | 'folder';
  }): Promise<boolean> {
    return new Promise((resolve) => {
      modalType = 'confirm';
      modalTitle = options.title;
      modalMessage = options.message;
      modalConfirmText = options.confirmText || 'Confirmar';
      modalCancelText = options.cancelText || 'Cancelar';
      modalDanger = !!options.danger;
      modalIconType = options.iconType || (options.danger ? 'warning' : 'question');
      modalResolve = resolve;
      modalVisible = true;
    });
  }

  function openAlertModal(options: {
    title?: string;
    message: string;
    confirmText?: string;
    iconType?: 'warning' | 'info';
  }): Promise<void> {
    return new Promise((resolve) => {
      modalType = 'alert';
      modalTitle = options.title || 'Aviso';
      modalMessage = options.message;
      modalConfirmText = options.confirmText || 'OK';
      modalDanger = options.iconType === 'warning';
      modalIconType = options.iconType || 'info';
      modalResolve = resolve;
      modalVisible = true;
    });
  }

  function handleModalConfirm(val?: string) {
    modalVisible = false;
    if (modalResolve) {
      if (modalType === 'prompt') {
        modalResolve(val !== undefined ? val : null);
      } else if (modalType === 'confirm') {
        modalResolve(true);
      } else {
        modalResolve(undefined);
      }
      modalResolve = null;
    }
  }

  function handleModalCancel() {
    modalVisible = false;
    if (modalResolve) {
      if (modalType === 'prompt') {
        modalResolve(null);
      } else if (modalType === 'confirm') {
        modalResolve(false);
      } else {
        modalResolve(undefined);
      }
      modalResolve = null;
    }
  }

  async function confirmCloseProject(projectId: string) {
    const p = openProjects.find((x) => x.id === projectId);
    const name = p ? p.name : 'este projeto';
    const confirmed = await openConfirmModal({
      title: 'Fechar Projeto',
      message: `Tem certeza que deseja fechar o projeto "${name}"?`,
      confirmText: 'Fechar Projeto',
      cancelText: 'Cancelar',
      danger: true,
      iconType: 'warning'
    });
    if (confirmed) {
      await closeProject(projectId);
    }
  }

  async function handleCloseFolder() {
    if (!activeProjectId) return;
    await confirmCloseProject(activeProjectId);
  }

  // Documento inicial padrão (Boas-vindas ao Veu MD)
  const defaultWelcomeDoc = `# Bem-vindo ao Veu MD

O **Veu MD** é um editor desktop de alta performance projetado para **leitura e escrita fluida** de arquivos Markdown e texto puro.

## Principais Recursos em Ação:

1. **Edição 100% Estilo Word:** Você edita já no visual final sem que as tags \`#\` ou \`**\` fiquem aparecendo na tela. Ao salvar, ele grava como **Markdown puro (.md)** no seu disco.
2. **Cores por Tag & Temas:** Abra o botão **"Temas & Cores"** no canto superior direito para trocar as cores de cada nível de título, negrito, citações e fontes em tempo real.
3. **Árvore Lateral de Pastas:** Clique em **"Abrir Pasta"** no topo para explorar seus arquivos locais com ícones dedicados para Markdown, texto puro e imagens.
4. **Terminal Integrado:** Pressione o botão **"Terminal"** ou use o atalho \`Ctrl + '\` para abrir o PowerShell/CMD direto na sua pasta atual.

> [!NOTE]
> Esta é uma citação de destaque estilizada com borda colorida e fundo suave.

### Tabela de Exemplo:

| Recurso | Status | Descrição |
| :--- | :--- | :--- |
| Live Preview Word-Style | Ativo | Zero tags visíveis na digitação |
| Árvore de Arquivos | Ativo | Ícones e organização de pastas |
| Terminal PTY | Ativo | PowerShell integrado no diretório |

Experimente digitar \`#\` ou \`/\` no início de uma nova linha para abrir o menu rápido de blocos!
`;

  let unsubscribeTheme: (() => void) | null = null;
  let unlistenWatcher: UnlistenFn | null = null;
  let isSwitchingProject: boolean = false;
  let storageSaveTimeout: any = null;

  // Persistência no LocalStorage com debounce
  function saveProjectsToStorage() {
    if (storageSaveTimeout) {
      clearTimeout(storageSaveTimeout);
      storageSaveTimeout = null;
    }
    storeSaveProjects(openProjects, activeProjectId);
  }

  function debouncedSaveProjects() {
    if (storageSaveTimeout) clearTimeout(storageSaveTimeout);
    storageSaveTimeout = setTimeout(() => {
      saveProjectsToStorage();
    }, 500);
  }

  function addOrUpdateRecent(folderPath: string, name: string) {
    storeAddRecent(folderPath, name);
    recentProjects = loadRecentProjectsFromStorage();
  }

  function removeRecent(folderPath: string) {
    storeRemoveRecent(folderPath);
    recentProjects = loadRecentProjectsFromStorage();
  }

  function clearRecent() {
    storeClearRecents();
    recentProjects = [];
  }

  // Alterna o foco para outro projeto aberto
  async function switchToProject(targetId: string, saveCurrent = true) {
    if (isSwitchingProject || (targetId === activeProjectId && openProjects.some((p) => p.id === targetId))) {
      return;
    }

    if (saveCurrent && activeProjectId) {
      if (activeTab?.isDirty) {
        await saveCurrentFile();
      }
      const currentProj = openProjects.find((p) => p.id === activeProjectId);
      if (currentProj) {
        currentProj.tabs = tabs;
        currentProj.activeTabId = activeTabId;
        currentProj.terminalOpen = terminalOpen;
        currentProj.terminalOrientation = terminalOrientation;
        currentProj.terminalMaximized = terminalMaximized;
        currentProj.theme = getTheme();
      }
      // Preserva em cache a árvore do projeto anterior
      if (fileTree && fileTree.length > 0) {
        projectFileTrees.set(activeProjectId, fileTree);
      }
    }

    const target = openProjects.find((p) => p.id === targetId);
    if (!target) return;

    isSwitchingProject = true;
    try {
      target.lastOpenedAt = Date.now();
      activeProjectId = target.id;
      sidebarOpen = true;
      currentFolderPath = target.folderPath;
      addOrUpdateRecent(target.folderPath, target.name);

      // Restaura imediatamente a árvore em cache deste projeto ou limpa para não exibir resíduo do projeto anterior
      fileTree = projectFileTrees.get(target.id) || [];

      // 1. Aplica o último tema escolhido deste projeto
      if (target.theme) {
        setTheme(target.theme);
      }

      // 2. Aplica orientação e estado do terminal do projeto
      terminalOrientation = target.terminalOrientation || 'horizontal';
      terminalOpen = target.terminalOpen || false;
      terminalMaximized = target.terminalMaximized || false;

      // 3. Dispara a leitura da árvore de arquivos do novo projeto imediatamente em paralelo
      const treeRefreshPromise = refreshFileTree(target.folderPath, target.id);

      // 4. Restaura as abas de arquivos do projeto
      if (target.tabs && target.tabs.length > 0) {
        const loadedTabs: TabItem[] = [];
        for (const item of target.tabs) {
          // Se a aba já existe na memória da sessão, preserva seu conteúdo e estado dirty
          if (item.content !== undefined && item.content !== null && item.content !== '') {
            loadedTabs.push(item);
          } else if (item.path) {
            try {
              const lower = (item.title || '').toLowerCase();
              const ext = lower.split('.').pop() || '';
              const isImg = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico'].includes(ext);
              let content = '';
              if (isImg) {
                content = await fsService.readFileBase64(item.path);
              } else {
                content = await fsService.readTextFile(item.path);
              }
              let frontmatter: string | null = null;
              if (item.isMarkdown && !isImg) {
                const parsed = extractFrontmatter(content);
                frontmatter = parsed.frontmatter;
                content = parsed.body;
              }
              const isMd = item.isMarkdown ?? (item.title.endsWith('.md') || item.title.endsWith('.markdown') || item.title.endsWith('.txt'));
              const isCode = item.isCode ?? (!isMd && !isImg);
              loadedTabs.push({
                id: item.id || `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                title: item.title,
                path: item.path,
                content,
                isDirty: false,
                isMarkdown: isMd && !item.title.endsWith('.txt') && !item.title.endsWith('.log'),
                isImage: isImg,
                isCode,
                frontmatter
              });
            } catch {
              // Arquivo movido ou inacessível, ignora
            }
          }
        }
        tabs = loadedTabs;
        activeTabId = target.activeTabId && tabs.some((t) => t.id === target.activeTabId)
          ? target.activeTabId
          : (tabs[0]?.id || null);
      } else {
        tabs = [];
        activeTabId = null;
      }

      await treeRefreshPromise;
      saveProjectsToStorage();

      statusNotification = `Projeto ativo: ${target.name}`;
      setTimeout(() => (statusNotification = ''), 3000);
    } finally {
      isSwitchingProject = false;
    }
  }

  // Abre uma pasta como nova aba de projeto na barra ultra-slim
  async function openProjectByPath(folderPath: string) {
    const normPath = folderPath.replace(/[/\\]+$/, '');
    const existing = openProjects.find(
      (p) => p.folderPath.toLowerCase() === normPath.toLowerCase()
    );
    if (existing) {
      await switchToProject(existing.id);
      return;
    }

    const name = normPath.split(/[\\/]/).filter(Boolean).pop() || normPath;

    // Snapshot do projeto atual antes de criar novo
    if (activeProjectId) {
      const currentProj = openProjects.find((p) => p.id === activeProjectId);
      if (currentProj) {
        currentProj.tabs = tabs;
        currentProj.activeTabId = activeTabId;
        currentProj.terminalOpen = terminalOpen;
        currentProj.terminalOrientation = terminalOrientation;
        currentProj.terminalMaximized = terminalMaximized;
        currentProj.theme = getTheme();
      }
    }

    const newProject: ProjectWorkspace = {
      id: `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      folderPath: normPath,
      theme: getTheme(),
      terminalOrientation: 'horizontal',
      terminalOpen: false,
      terminalMaximized: false,
      activeTabId: null,
      tabs: [],
      lastOpenedAt: Date.now()
    };

    openProjects = [...openProjects, newProject];
    addOrUpdateRecent(newProject.folderPath, newProject.name);
    await switchToProject(newProject.id, false);
  }

  // Fecha uma aba de projeto
  async function closeProject(projectId: string) {
    const idx = openProjects.findIndex((p) => p.id === projectId);
    if (idx === -1) return;

    // Encerra imediatamente as sessões PTY associadas a este projeto no backend Rust (Decision 2 / AC-ADV-003)
    if (terminalPanelRef) {
      terminalPanelRef.closeProjectTerminals(projectId);
    }

    // Cancela verificações de guardrails em background do projeto fechado (RUNNER-05)
    guardrailsStore.cancelProject(projectId);
    const unlistenGr = guardrailsUnlisteners.get(projectId);
    if (unlistenGr) {
      unlistenGr();
      guardrailsUnlisteners.delete(projectId);
    }

    const closingActive = projectId === activeProjectId;
    openProjects = openProjects.filter((p) => p.id !== projectId);
    projectFileTrees.delete(projectId);

    if (closingActive) {
      if (openProjects.length > 0) {
        const nextIdx = Math.min(idx, openProjects.length - 1);
        await switchToProject(openProjects[nextIdx].id, false);
      } else {
        activeProjectId = null;
        currentFolderPath = '';
        fileTree = [];
        const welcomeTab: TabItem = {
          id: 'tab-welcome',
          title: 'Boas-vindas.md',
          path: '',
          content: defaultWelcomeDoc,
          isDirty: false,
          isMarkdown: true
        };
        tabs = [welcomeTab];
        activeTabId = welcomeTab.id;
        saveProjectsToStorage();
        statusNotification = 'Todos os projetos foram fechados.';
        setTimeout(() => (statusNotification = ''), 3000);
      }
    } else {
      saveProjectsToStorage();
    }
  }

  function cycleProject(direction: 'next' | 'prev') {
    if (openProjects.length <= 1) return;
    const currentIndex = openProjects.findIndex((p) => p.id === activeProjectId);
    if (currentIndex === -1) return;
    const nextIndex =
      direction === 'next'
        ? (currentIndex + 1) % openProjects.length
        : (currentIndex - 1 + openProjects.length) % openProjects.length;
    switchToProject(openProjects[nextIndex].id);
  }

  function handleSelectRecent(recent: RecentProject) {
    openProjectByPath(recent.folderPath);
  }

  function handleReorderProjects(reordered: ProjectWorkspace[]) {
    openProjects = reordered;
    saveProjectsToStorage();
  }

  onMount(async () => {
    initTheme();

    try {
      typewriterMode = localStorage.getItem('veu_typewriter_mode') === 'true';
      focusMode = localStorage.getItem('veu_focus_mode') === 'true';
    } catch {}

    // 1. Carrega projetos recentes
    recentProjects = loadRecentProjectsFromStorage();

    // 2. Restaura o projeto ativo aberto
    let projectsLoaded = openProjects.length > 0;
    if (projectsLoaded && activeProjectId) {
      await switchToProject(activeProjectId, false);
    }

    // 3. Fallback de migração para versão anterior
    if (!projectsLoaded) {
      const legacyFolder = localStorage.getItem('veu_last_opened_folder');
      if (legacyFolder) {
        try {
          await openProjectByPath(legacyFolder);
          projectsLoaded = true;
        } catch (err) {
          console.warn('Erro ao migrar pasta legada:', err);
        }
      }
    }

    if (!projectsLoaded) {
      // Cria a aba inicial de boas-vindas
      const welcomeTab: TabItem = {
        id: 'tab-welcome',
        title: 'Boas-vindas.md',
        path: '',
        content: defaultWelcomeDoc,
        isDirty: false,
        isMarkdown: true
      };
      tabs = [welcomeTab];
      activeTabId = welcomeTab.id;
    }

    // Descarte suave do splash screen após carregamento dos componentes
    setTimeout(() => {
      const splash = document.getElementById('splash-screen');
      if (splash) {
        splash.classList.add('fade-out');
        setTimeout(() => splash.remove(), 400);
      }
    }, 150);

    // Escuta alterações de status da sincronização em nuvem
    unsubSync = cloudSyncService.subscribe((status, pending) => {
      cloudSyncStatus = status;
      pendingSyncCount = pending;
    });

    // Escuta alterações de temas em tempo real e associa ao projeto ativo
    unsubscribeTheme = subscribeTheme((newTheme) => {
      if (activeProjectId) {
        const p = openProjects.find((x) => x.id === activeProjectId);
        if (p) {
          p.theme = newTheme;
          saveProjectsToStorage();
        }
      }
    });

    // Escuta notificações de alterações externas de arquivo (File Watcher nativo)
    unlistenWatcher = await listen('file-changed-externally', async (event: any) => {
      if (activeProjectId && currentFolderPath) {
        guardrailsStore.scheduleVerification(activeProjectId, currentFolderPath);
      }
      const changedPath = event.payload as string;
      const targetTab = tabs.find((t) => t.path === changedPath);
      if (!targetTab) return;

      try {
        const newRawContent: string = await fsService.readTextFile(changedPath);
        let updatedContent = newRawContent;
        let updatedFrontmatter: string | null = targetTab.frontmatter || null;
        if (targetTab.isMarkdown && !targetTab.isImage) {
          const parsed = extractFrontmatter(newRawContent);
          updatedFrontmatter = parsed.frontmatter;
          updatedContent = parsed.body;
        }
        if (updatedContent !== targetTab.content || updatedFrontmatter !== targetTab.frontmatter) {
          if (!targetTab.isDirty) {
            targetTab.content = updatedContent;
            targetTab.frontmatter = updatedFrontmatter;
            tabs = [...tabs];
            statusNotification = `Arquivo "${targetTab.title}" sincronizado com alteração externa.`;
            setTimeout(() => (statusNotification = ''), 4000);
          } else {
            statusNotification = `Alteração externa detectada em "${targetTab.title}". Suas edições locais foram preservadas.`;
            setTimeout(() => (statusNotification = ''), 5000);
          }
        }
      } catch (err) {
        console.warn('Erro ao ler arquivo sincronizado externamente:', err);
      }
    });
  });

  // Atalhos globais do teclado
  function handleGlobalKeydown(e: KeyboardEvent) {
    // Ctrl + S (Salvar)
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (!currentFolderPath) {
        statusNotification = 'Selecione uma pasta para salvar arquivos.';
        setTimeout(() => (statusNotification = ''), 4000);
        return;
      }
      saveCurrentFile();
    }
    // Shift + Alt + F (Formatar Documento)
    if (e.shiftKey && e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      handleFormatDocument();
    }
    // Ctrl + ' ou Ctrl + ` (Terminal)
    if ((e.ctrlKey || e.metaKey) && (e.key === "'" || e.key === '`')) {
      e.preventDefault();
      terminalOpen = !terminalOpen;
    }
    // Ctrl + L ou Ctrl + Shift + I / Ctrl + Alt + I (Assistente IA / agy)
    if (
      ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') ||
      ((e.ctrlKey || e.metaKey) && (e.shiftKey || e.altKey) && e.key.toLowerCase() === 'i')
    ) {
      e.preventDefault();
      aiAssistantOpen = !aiAssistantOpen;
      if (aiAssistantOpen) themeSettingsOpen = false;
    }
    // Ctrl + Shift + F (Busca Global no Workspace) vs Ctrl + F (Localizar no Documento)
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      globalSearchVisible = !globalSearchVisible;
    } else if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      findReplaceOpen = true;
      findReplaceShowReplace = false;
    }
    // Ctrl + H (Substituir)
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      findReplaceOpen = true;
      findReplaceShowReplace = true;
    }
    // Ctrl + P (Localizador Rápido de Arquivos - Quick Open AC-ADV-012)
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      quickOpenVisible = !quickOpenVisible;
    }
    // Ctrl + Shift + P (Exportar PDF / Imprimir)
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      window.print();
    }
    // Ctrl + \ (Alternar Split View - Dividir Editor)
    if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
      e.preventDefault();
      toggleSplitView();
    }
    // F11 ou Ctrl + Shift + Enter (Modo Zen / Foco Sem Distrações - ZEN-01)
    if (e.key === 'F11' || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'Enter')) {
      e.preventDefault();
      toggleZenMode();
    }
    // Escape para restaurar layout do Modo Zen (ZEN-04)
    if (e.key === 'Escape' && zenMode) {
      e.preventDefault();
      zenMode = false;
    }
    // Alt + T (Alternar Modo Máquina de Escrever - TYPE-02)
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 't' || e.key === 'T')) {
      e.preventDefault();
      toggleTypewriterMode();
    }
    // Alt + F (Alternar Modo de Foco por Parágrafo - TYPE-04)
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      toggleFocusMode();
    }
    // Ctrl + Alt + ] ou Ctrl + Alt + Seta Direita (Próximo Projeto)
    if ((e.ctrlKey || e.metaKey) && e.altKey && (e.key === ']' || e.key === 'ArrowRight')) {
      e.preventDefault();
      cycleProject('next');
    }
    // Ctrl + Alt + [ ou Ctrl + Alt + Seta Esquerda (Projeto Anterior)
    if ((e.ctrlKey || e.metaKey) && e.altKey && (e.key === '[' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      cycleProject('prev');
    }
  }

  onDestroy(() => {
    if (unsubSync) unsubSync();
    if (unsubscribeTheme) unsubscribeTheme();
    if (unlistenWatcher) unlistenWatcher();
    guardrailsUnlisteners.forEach((unlisten) => unlisten());
    guardrailsUnlisteners.clear();
    fsService.unwatchFile().catch(() => {});
    autoSaveTimeouts.forEach((t) => clearTimeout(t));
    autoSaveTimeouts.clear();
  });

  $: activeTab = tabs.find((t) => t.id === activeTabId) || null;
  $: secondaryTab = tabs.find((t) => t.id === secondaryTabId) || null;
  $: if (splitActive && !secondaryTabId && tabs.length > 0) {
    const candidate = tabs.find((t) => t.id !== activeTabId);
    secondaryTabId = candidate ? candidate.id : (tabs[0]?.id || null);
  }

  $: if (activeTab?.path) {
    const p = activeTab.path;
    const lastSlash = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
    const dir = lastSlash > 0 ? p.substring(0, lastSlash) : currentFolderPath;
    setActiveDocumentDir(dir);
  }

  // Gerencia o arquivo sendo monitorado pelo File Watcher nativo
  let watchedPath: string = '';
  $: if (activeTab?.path && activeTab.path !== watchedPath) {
    watchedPath = activeTab.path;
    fsService.watchFile(watchedPath).catch(() => {});
  } else if (!activeTab?.path && watchedPath) {
    watchedPath = '';
    fsService.unwatchFile().catch(() => {});
  }

  // Sincroniza estado de abas e terminal no projeto ativo
  $: if (activeProjectId && !isSwitchingProject) {
    const p = openProjects.find((x) => x.id === activeProjectId);
    if (p) {
      p.terminalOrientation = terminalOrientation;
      p.terminalOpen = terminalOpen;
      p.terminalMaximized = terminalMaximized;
      p.activeTabId = activeTabId;
      p.tabs = tabs;
      debouncedSaveProjects();
    }
  }

  // Atualização dinâmica do título da janela nativa (Arquivo ativo, Projeto e Indicador de Modificação)
  async function updateWindowTitle(title?: string, isDirty?: boolean, projectName?: string) {
    const dirtyMark = isDirty ? '● ' : '';
    let finalTitle = 'Veu MD';
    if (title) {
      finalTitle = `${dirtyMark}${title}`;
      if (projectName) {
        finalTitle += ` — ${projectName}`;
      }
      finalTitle += ' — Veu MD';
    } else if (projectName) {
      finalTitle = `${projectName} — Veu MD`;
    }
    try {
      await getCurrentWindow().setTitle(finalTitle);
    } catch {
      if (typeof document !== 'undefined') {
        document.title = finalTitle;
      }
    }
  }

  $: if (typeof window !== 'undefined') {
    const docTitle = activeTab?.title || '';
    const isDirty = !!activeTab?.isDirty;
    const currentProj = openProjects.find((p) => p.id === activeProjectId);
    const projName = currentProj?.name || (currentFolderPath ? currentFolderPath.split(/[/\\]/).filter(Boolean).pop() : '');
    updateWindowTitle(docTitle, isDirty, projName);
  }

  // ================= Ações de Arquivo & Pastas =================

  async function openFolderDialog() {
    try {
      const selected = await open({
        directory: true,
        multiple: false
      });
      if (selected && typeof selected === 'string') {
        await openProjectByPath(selected);
      }
    } catch (err) {
      console.error('Erro ao selecionar pasta:', err);
    }
  }

  function closeFolder() {
    if (activeProjectId) {
      closeProject(activeProjectId);
    }
  }

  async function refreshFileTree(folderToScan?: string, targetProjId?: string) {
    const targetFolder = folderToScan || currentFolderPath;
    if (!targetFolder) return;
    const projId = targetProjId || activeProjectId;

    try {
      const tree: FileNode[] = await fsService.readDirTree(targetFolder);
      if (projId) {
        projectFileTrees.set(projId, tree);
      }
      if (!projId || projId === activeProjectId) {
        fileTree = tree;
      }
    } catch (err) {
      console.error('Erro ao ler árvore de diretórios:', err);
      // Tentativa de recuperação após breve delay (caso unidade de disco estivesse acordando de repouso)
      setTimeout(async () => {
        try {
          if (!projId || projId === activeProjectId) {
            const retryTree: FileNode[] = await fsService.readDirTree(targetFolder);
            if (projId) {
              projectFileTrees.set(projId, retryTree);
            }
            if (!projId || projId === activeProjectId) {
              fileTree = retryTree;
            }
          }
        } catch (retryErr) {
          console.warn('Falha na tentativa secundária de leitura da árvore:', retryErr);
        }
      }, 150);
    }
  }

  async function openFile(filePath: string, fileName: string) {
    // Verifica se já está aberto em uma aba
    const existing = tabs.find((t) => t.path === filePath);
    if (existing) {
      await handleSelectTab(existing.id);
      return;
    }

    try {
      const lower = fileName.toLowerCase();
      const ext = lower.split('.').pop() || '';
      const isImg = ['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico'].includes(ext);

      let content = '';
      if (isImg) {
        content = await fsService.readFileBase64(filePath);
      } else {
        content = await fsService.readTextFile(filePath);
      }

      if (activeTab && activeTab.isDirty && currentFolderPath) {
        await saveTab(activeTab);
      }

      const isMarkdown = fileName.endsWith('.md') || fileName.endsWith('.markdown') || fileName.endsWith('.txt');
      const isCode = !isMarkdown && !isImg;
      let frontmatter: string | null = null;
      if (isMarkdown && !isImg) {
        const parsed = extractFrontmatter(content);
        frontmatter = parsed.frontmatter;
        content = parsed.body;
      }

      const newTab: TabItem = {
        id: `tab-${Date.now()}`,
        title: fileName,
        path: filePath,
        content,
        isDirty: false,
        isMarkdown: isMarkdown && !fileName.endsWith('.txt') && !fileName.endsWith('.log'),
        isImage: isImg,
        isCode,
        frontmatter
      };

      tabs = [...tabs, newTab];
      activeTabId = newTab.id;
    } catch (err) {
      console.error('Erro ao abrir arquivo:', err);
    }
  }

  async function handleSelectSearchResult(filePath: string, fileName: string, line: number) {
    await openFile(filePath, fileName);
    statusNotification = `Arquivo aberto: ${fileName} (linha ${line})`;
    setTimeout(() => (statusNotification = ''), 3500);
  }

  // Resolução dinâmica de arquivo de constituição do projeto (AGENTS.md, etc.)
  $: constitutionFilePath = findConstitutionFile(fileTree, currentFolderPath);

  let guardrailsModalOpen = false;
  const guardrailsUnlisteners = new Map<string, () => void>();

  async function ensureGuardrailsListener(projectId: string) {
    if (!projectId || guardrailsUnlisteners.has(projectId)) return;
    try {
      const unlisten = await listen(`guardrails-result-${projectId}`, (event: any) => {
        if (event?.payload) {
          guardrailsStore.applyResult(event.payload);
        }
      });
      guardrailsUnlisteners.set(projectId, unlisten);
    } catch {
      // Ambiente sem Tauri runtime (ex: preview browser)
    }
  }

  $: if (activeProjectId) {
    void ensureGuardrailsListener(activeProjectId);
  }

  $: activeGuardrailState = activeProjectId ? $guardrailsStore[activeProjectId] ?? null : null;
  $: activeGuardrailStatus = activeGuardrailState?.overallStatus ?? 'idle';

  function handleVerifyGuardrailsNow() {
    if (!activeProjectId || !currentFolderPath) return;
    void ensureGuardrailsListener(activeProjectId);
    void guardrailsStore.runNow(activeProjectId, currentFolderPath);
  }

  function handleInjectFailureToCli() {
    if (!activeGuardrailState) return;
    if (
      !terminalPanelRef ||
      typeof terminalPanelRef.injectToActiveTerminal !== 'function' ||
      !terminalSessionStatus.hasActiveSession
    ) {
      statusNotification = 'Nenhuma sessão de terminal ativa para injetar a falha. Abra o terminal primeiro.';
      setTimeout(() => (statusNotification = ''), 4000);
      return;
    }

    const prompt = formatFailureForCli(activeGuardrailState, $taskLockStore?.id);
    terminalOpen = true;
    guardrailsModalOpen = false;
    setTimeout(() => {
      terminalPanelRef?.injectToActiveTerminal(prompt);
    }, 120);
  }

  async function handleTerminalDecisionSubmit(payload: {
    choice: string;
    rationale: string;
    question: string;
  }) {
    const specPath = resolveSiblingSpecPath(
      $taskLockStore?.sourceFilePath,
      tabs.map((t) => t.path)
    );
    if (!specPath) {
      statusNotification = 'Resposta enviada ao PTY (nenhuma spec.md vinculada para ADR).';
      setTimeout(() => (statusNotification = ''), 4000);
      return;
    }

    const openTab = tabs.find((t) => t.path === specPath);
    if (openTab && openTab.isDirty) {
      statusNotification =
        'spec.md possui edições não salvas; ADR não gravado automaticamente para evitar sobrescrita.';
      setTimeout(() => (statusNotification = ''), 5000);
      return;
    }

    try {
      const currentRaw = await fsService.readTextFile(specPath);
      const updatedRaw = appendAdrToSpecMarkdown(currentRaw, {
        question: payload.question,
        choice: payload.choice,
        rationale: payload.rationale
      });
      await fsService.writeTextFile(specPath, updatedRaw);

      if (openTab && !openTab.isDirty) {
        const parsed = extractFrontmatter(updatedRaw);
        openTab.frontmatter = parsed.frontmatter;
        openTab.content = parsed.body;
        tabs = [...tabs];
      }

      statusNotification = 'Decisão ADR gravada em spec.md.';
      setTimeout(() => (statusNotification = ''), 4000);
    } catch (err) {
      console.error('Erro ao persistir ADR em spec.md:', err);
      statusNotification = 'Erro ao gravar ADR em spec.md.';
      setTimeout(() => (statusNotification = ''), 4000);
    }
  }

  async function handleCompleteLockedTask(task: LockedTask) {
    if (!task.sourceFilePath) {
      statusNotification = `Tarefa ${task.id} concluída.`;
      setTimeout(() => (statusNotification = ''), 3500);
      return;
    }

    const tasksPath = task.sourceFilePath;
    const openTab = tabs.find((t) => t.path === tasksPath);
    if (openTab && openTab.isDirty) {
      statusNotification =
        'tasks.md possui edições não salvas; salve o arquivo antes de sincronizar [x].';
      setTimeout(() => (statusNotification = ''), 5000);
      return;
    }

    try {
      const currentRaw = await fsService.readTextFile(tasksPath);
      const { updated, changed } = markTaskCompletedInMarkdown(
        currentRaw,
        task.id,
        task.title
      );

      if (changed) {
        await fsService.writeTextFile(tasksPath, updated);
        if (openTab && !openTab.isDirty) {
          const parsed = extractFrontmatter(updated);
          openTab.frontmatter = parsed.frontmatter;
          openTab.content = parsed.body;
          tabs = [...tabs];
        }
      }

      const pendingTasks = extractTasksFromMarkdown(changed ? updated : currentRaw, tasksPath);
      if (pendingTasks.length > 0) {
        const nextTask = pendingTasks[0];
        taskLockStore.lockTask(nextTask);
        statusNotification = `${task.id} concluída [x]. Próxima tarefa preparada: ${nextTask.id} — ${nextTask.title}`;
      } else {
        statusNotification = `${task.id} concluída [x] em tasks.md. Nenhuma tarefa pendente restante.`;
      }
      setTimeout(() => (statusNotification = ''), 5500);
    } catch (err) {
      console.error('Erro ao sincronizar checklist em tasks.md:', err);
      statusNotification = 'Erro ao atualizar checklist em tasks.md.';
      setTimeout(() => (statusNotification = ''), 4000);
    }
  }

  function handleSendTaskToTerminal(prompt: string) {
    terminalOpen = true;
    setTimeout(() => {
      if (terminalPanelRef && typeof terminalPanelRef.injectToActiveTerminal === 'function') {
        terminalPanelRef.injectToActiveTerminal(prompt);
      }
    }, 120);
  }

  async function createNewFile() {
    if (!currentFolderPath) {
      statusNotification = 'Selecione uma pasta para criar novos arquivos.';
      setTimeout(() => (statusNotification = ''), 4000);
      return;
    }

    const inputName = await openPromptModal({
      title: 'Novo Arquivo Markdown',
      message: 'Digite o nome do arquivo a ser criado no projeto:',
      defaultValue: 'novo_arquivo.md',
      placeholder: 'ex: notas.md',
      iconType: 'file',
      confirmText: 'Criar Arquivo'
    });
    if (inputName === null) return;
    let fileName = inputName.trim();
    if (!fileName) {
      fileName = 'novo_arquivo.md';
    } else if (!fileName.includes('.')) {
      fileName = `${fileName}.md`;
    }

    const separator = currentFolderPath.includes('/') ? '/' : '\\';
    const fullPath = `${currentFolderPath}${separator}${fileName}`;
    try {
      await fsService.createEntry(fullPath, false);
      await refreshFileTree();
      await openFile(fullPath, fileName);
      setTimeout(() => {
        if (editorRef && typeof editorRef.focus === 'function') {
          editorRef.focus();
        } else if (activeEditorView) {
          try { activeEditorView.focus(); } catch {}
        }
      }, 60);
    } catch (err) {
      await openAlertModal({ title: 'Erro ao Criar Arquivo', message: String(err), iconType: 'warning' });
    }
  }

  async function handleCreateFromTemplate(template: DocumentTemplate, fileName: string, content: string) {
    if (!currentFolderPath) {
      statusNotification = 'Selecione uma pasta para criar novos documentos a partir de modelo.';
      setTimeout(() => (statusNotification = ''), 4000);
      return;
    }

    const separator = currentFolderPath.includes('/') ? '/' : '\\';
    const fullPath = `${currentFolderPath}${separator}${fileName}`;

    try {
      await fsService.writeTextFile(fullPath, content);
      await refreshFileTree();
      await openFile(fullPath, fileName);
      statusNotification = `Documento criado a partir do modelo "${template.name}".`;
      setTimeout(() => (statusNotification = ''), 4000);
    } catch (err) {
      await openAlertModal({ title: 'Erro ao Criar a partir de Modelo', message: String(err), iconType: 'warning' });
    }
  }

  // Navegação e resolução de Wiki-Links com Ctrl+Clique (WIKI-02, WIKI-03)
  async function handleOpenWikiLink(targetName: string) {
    if (!currentFolderPath) return;

    const cleanTarget = targetName.trim().replace(/\.md$/i, '');
    const targetWithExt = `${cleanTarget}.md`.toLowerCase();

    function findNodeInTree(nodes: FileNode[]): FileNode | null {
      const queue = [...nodes];
      while (queue.length > 0) {
        const n = queue.shift()!;
        if (!n.is_dir && (n.name.toLowerCase() === targetWithExt || n.name.toLowerCase() === cleanTarget.toLowerCase())) {
          return n;
        }
        if (n.children && n.children.length > 0) {
          queue.push(...n.children);
        }
      }
      return null;
    }

    const foundNode = findNodeInTree(fileTree);
    if (foundNode) {
      await openFile(foundNode.path, foundNode.name);
      statusNotification = `Navegado para "${foundNode.name}".`;
      setTimeout(() => (statusNotification = ''), 3000);
    } else {
      const shouldCreate = await openConfirmModal({
        title: 'Criar Nota Vinculada',
        message: `A nota "${cleanTarget}.md" não existe no projeto. Deseja criá-la agora?`,
        confirmText: 'Criar Nota',
        iconType: 'file'
      });
      if (!shouldCreate) return;

      const sep = currentFolderPath.includes('/') ? '/' : '\\';
      const newPath = `${currentFolderPath}${sep}${cleanTarget}.md`;
      const initialContent = `# ${cleanTarget}\n\nNota criada automaticamente a partir de wiki-link.\n`;

      try {
        await fsService.writeTextFile(newPath, initialContent);
        await refreshFileTree();
        await openFile(newPath, `${cleanTarget}.md`);
        statusNotification = `Nota "${cleanTarget}.md" criada e aberta.`;
        setTimeout(() => (statusNotification = ''), 4000);
      } catch (err) {
        await openAlertModal({ title: 'Erro ao Criar Nota Vinculada', message: String(err), iconType: 'warning' });
      }
    }
  }

  function refreshBacklinksForCurrentTab() {
    if (backlinkScanTimer) clearTimeout(backlinkScanTimer);
    backlinkScanTimer = setTimeout(async () => {
      if (!activeTab || !activeTab.path || !currentFolderPath) {
        activeBacklinks = [];
        return;
      }
      try {
        activeBacklinks = await scanBacklinksForFile(activeTab.path, currentFolderPath);
      } catch {
        activeBacklinks = [];
      }
    }, 300);
  }

  $: if (activeTab?.path && currentFolderPath) {
    refreshBacklinksForCurrentTab();
  } else {
    activeBacklinks = [];
  }

  async function createNewFolder() {
    if (!currentFolderPath) {
      statusNotification = 'Selecione uma pasta para criar pastas.';
      setTimeout(() => (statusNotification = ''), 4000);
      return;
    }
    const folderName = await openPromptModal({
      title: 'Nova Pasta',
      message: 'Digite o nome da pasta a ser criada no diretório atual:',
      defaultValue: '',
      placeholder: 'ex: documentos',
      iconType: 'folder',
      confirmText: 'Criar Pasta'
    });
    if (!folderName) return;

    const separator = currentFolderPath.includes('/') ? '/' : '\\';
    const fullPath = `${currentFolderPath}${separator}${folderName}`;
    try {
      await fsService.createEntry(fullPath, true);
      await refreshFileTree();
    } catch (err) {
      await openAlertModal({ title: 'Erro ao Criar Pasta', message: String(err), iconType: 'warning' });
    }
  }

  async function handleDeleteEntry(path: string, name: string, isDir: boolean) {
    const itemType = isDir ? 'a pasta' : 'o arquivo';
    const confirmed = await openConfirmModal({
      title: `Excluir ${isDir ? 'Pasta' : 'Arquivo'}`,
      message: `Tem certeza que deseja excluir permanentemente ${itemType} "${name}" do disco?`,
      confirmText: 'Excluir',
      cancelText: 'Cancelar',
      danger: true,
      iconType: 'warning'
    });
    if (!confirmed) return;

    try {
      await fsService.deleteEntry(path);
      const openTab = tabs.find((t) => t.path === path);
      if (openTab) {
        closeTab(openTab.id);
      }
      await refreshFileTree();
      statusNotification = `${isDir ? 'Pasta' : 'Arquivo'} "${name}" excluído.`;
      setTimeout(() => (statusNotification = ''), 3000);
    } catch (err) {
      await openAlertModal({ title: 'Erro ao Excluir', message: String(err), iconType: 'warning' });
    }
  }

  async function handleRenameEntry(oldPath: string, currentName: string) {
    const newName = await openPromptModal({
      title: 'Renomear',
      message: `Digite o novo nome para "${currentName}":`,
      defaultValue: currentName,
      iconType: 'edit',
      confirmText: 'Renomear'
    });
    if (!newName || newName.trim() === '' || newName.trim() === currentName) return;

    const trimmedName = newName.trim();
    const parentDir = oldPath.substring(0, Math.max(oldPath.lastIndexOf('/'), oldPath.lastIndexOf('\\')));
    const sep = oldPath.includes('/') ? '/' : '\\';
    const newPath = `${parentDir}${sep}${trimmedName}`;

    try {
      await fsService.renameEntry(oldPath, newPath);
      const openTab = tabs.find((t) => t.path === oldPath);
      if (openTab) {
        openTab.path = newPath;
        openTab.title = trimmedName;
        tabs = [...tabs];
      }
      await refreshFileTree();
      statusNotification = `Renomeado para "${trimmedName}".`;
      setTimeout(() => (statusNotification = ''), 3000);
    } catch (err) {
      await openAlertModal({ title: 'Erro ao Renomear', message: String(err), iconType: 'warning' });
    }
  }

  async function handleCreateInFolder(folderPath: string, isDir: boolean) {
    const itemType = isDir ? 'pasta' : 'arquivo';
    const inputName = await openPromptModal({
      title: `Nova ${isDir ? 'Pasta' : 'Arquivo'} em Subpasta`,
      message: `Digite o nome do novo ${itemType}:`,
      defaultValue: isDir ? 'nova_pasta' : 'novo_arquivo.md',
      placeholder: isDir ? 'nome_da_pasta' : 'nome_do_arquivo.md',
      iconType: isDir ? 'folder' : 'file',
      confirmText: `Criar ${isDir ? 'Pasta' : 'Arquivo'}`
    });
    if (inputName === null) return;
    let name = inputName.trim();
    if (!name) {
      name = isDir ? 'nova_pasta' : 'novo_arquivo.md';
    } else if (!isDir && !name.includes('.')) {
      name = `${name}.md`;
    }

    const sep = folderPath.includes('/') ? '/' : '\\';
    const fullPath = `${folderPath}${sep}${name}`;
    try {
      await fsService.createEntry(fullPath, isDir);
      await refreshFileTree();
      if (!isDir) {
        await openFile(fullPath, name);
        setTimeout(() => {
          if (editorRef && typeof editorRef.focus === 'function') {
            editorRef.focus();
          } else if (activeEditorView) {
            try { activeEditorView.focus(); } catch {}
          }
        }, 60);
      }
    } catch (err) {
      await openAlertModal({ title: `Erro ao Criar ${itemType}`, message: String(err), iconType: 'warning' });
    }
  }

  async function handleCopyContext(node: FileNode) {
    try {
      if (!node.is_dir) {
        const rawContent = await fsService.readTextFile(node.path);
        let relPath = node.name;
        if (currentFolderPath && node.path.startsWith(currentFolderPath)) {
          relPath = node.path.slice(currentFolderPath.length).replace(/^[\\/]+/, '');
        }
        const xml = buildContextPayload([{ path: relPath, content: rawContent }]);
        await navigator.clipboard.writeText(xml);
        const tokens = estimateTokens(rawContent);
        statusNotification = `Contexto copiado: "${node.name}" (~${tokens} tokens)`;
        setTimeout(() => (statusNotification = ''), 4000);
      } else {
        const filePaths = collectTextFilePaths(node);
        if (filePaths.length === 0) {
          statusNotification = `Nenhum arquivo de texto encontrado na pasta "${node.name}".`;
          setTimeout(() => (statusNotification = ''), 4000);
          return;
        }
        const files: Array<{ path: string; content: string }> = [];
        let totalChars = 0;
        for (const fp of filePaths) {
          try {
            const content = await fsService.readTextFile(fp);
            files.push({ path: fp, content });
            totalChars += content.length;
          } catch {
            // Ignora arquivos inacessíveis
          }
        }
        const xml = buildContextPayload(files, currentFolderPath || node.path);
        await navigator.clipboard.writeText(xml);
        const tokens = estimateTokens('a'.repeat(totalChars));
        statusNotification = `Contexto copiado: ${files.length} arquivo(s) de "${node.name}" (~${tokens} tokens)`;
        setTimeout(() => (statusNotification = ''), 4000);
      }
    } catch (err) {
      console.error('Erro ao copiar contexto de IA:', err);
      statusNotification = 'Erro ao copiar contexto de IA para a área de transferência.';
      setTimeout(() => (statusNotification = ''), 4000);
    }
  }

  let autoSaveTimeouts: Map<string, any> = new Map();

  async function saveTab(targetTab: TabItem | null | undefined) {
    if (!targetTab || targetTab.isImage) return;
    if (!currentFolderPath) {
      statusNotification = 'Selecione uma pasta para salvar arquivos.';
      setTimeout(() => (statusNotification = ''), 4000);
      return;
    }
    if (!targetTab.path && currentFolderPath) {
      const sep = currentFolderPath.includes('/') ? '/' : '\\';
      targetTab.path = `${currentFolderPath}${sep}${targetTab.title}`;
    }
    if (!targetTab.path) return;

    // Cancela timeout pendente dessa aba se existir
    if (autoSaveTimeouts.has(targetTab.id)) {
      clearTimeout(autoSaveTimeouts.get(targetTab.id));
      autoSaveTimeouts.delete(targetTab.id);
    }

    try {
      let contentToSave = targetTab.content;
      if (targetTab.isMarkdown && targetTab.frontmatter) {
        contentToSave = attachFrontmatter(targetTab.content, targetTab.frontmatter);
      }
      await fsService.writeTextFile(targetTab.path, contentToSave);
      targetTab.isDirty = false;
      tabs = [...tabs];

      // Sincronização em segundo plano não-bloqueante (Zero-Server Cloud Sync)
      if (targetTab.isMarkdown) {
        let relPath = targetTab.title;
        if (currentFolderPath && targetTab.path.startsWith(currentFolderPath)) {
          relPath = targetTab.path.slice(currentFolderPath.length).replace(/^[\\/]+/, '');
        }
        cloudSyncService.enqueueUpload(targetTab.path, relPath, contentToSave);
      }
      if (currentFolderPath) {
        diffAuditStore.refresh(currentFolderPath);
      }
    } catch (err) {
      console.error('Erro ao salvar aba:', err);
    }
  }

  async function saveCurrentFile() {
    await saveTab(activeTab);
  }

  function handleEditorContentChange(newMarkdown: string) {
    if (!activeTab) return;
    if (activeTab.content !== newMarkdown) {
      activeTab.content = newMarkdown;

      // Auto-save inteligente isolado por aba quando há uma pasta aberta
      if (currentFolderPath) {
        activeTab.isDirty = true;
        tabs = [...tabs];

        const tabId = activeTab.id;
        if (autoSaveTimeouts.has(tabId)) {
          clearTimeout(autoSaveTimeouts.get(tabId));
        }
        const timeout = setTimeout(() => {
          autoSaveTimeouts.delete(tabId);
          const t = tabs.find((x) => x.id === tabId);
          if (t && t.isDirty) {
            saveTab(t);
          }
        }, 1000);
        autoSaveTimeouts.set(tabId, timeout);
      } else {
        tabs = [...tabs];
      }
    }
  }

  function handleSecondaryEditorContentChange(newMarkdown: string) {
    if (!secondaryTab) return;
    if (secondaryTab.content !== newMarkdown) {
      secondaryTab.content = newMarkdown;

      if (currentFolderPath) {
        secondaryTab.isDirty = true;
        tabs = [...tabs];

        const tabId = secondaryTab.id;
        if (autoSaveTimeouts.has(tabId)) {
          clearTimeout(autoSaveTimeouts.get(tabId));
        }
        const timeout = setTimeout(() => {
          autoSaveTimeouts.delete(tabId);
          const t = tabs.find((x) => x.id === tabId);
          if (t && t.isDirty) {
            saveTab(t);
          }
        }, 1000);
        autoSaveTimeouts.set(tabId, timeout);
      } else {
        tabs = [...tabs];
      }
    }
  }

  function toggleSplitView() {
    splitActive = !splitActive;
    if (splitActive) {
      if (!secondaryTabId) {
        const candidate = tabs.find((t) => t.id !== activeTabId);
        secondaryTabId = candidate ? candidate.id : activeTabId;
      }
    }
  }

  function startResizeSplit(e: MouseEvent) {
    isResizingSplit = true;
    document.body.style.userSelect = 'none';
    const startX = e.clientX;
    const startY = e.clientY;
    const startRatio = splitRatio;

    function onMouseMove(ev: MouseEvent) {
      if (!isResizingSplit) return;
      const editorPaneEl = document.querySelector('.editor-pane') as HTMLElement;
      if (!editorPaneEl) return;
      const rect = editorPaneEl.getBoundingClientRect();

      if (splitOrientation === 'vertical') {
        const deltaX = ev.clientX - startX;
        const percentDelta = (deltaX / rect.width) * 100;
        splitRatio = Math.max(20, Math.min(80, startRatio + percentDelta));
      } else {
        const deltaY = ev.clientY - startY;
        const percentDelta = (deltaY / rect.height) * 100;
        splitRatio = Math.max(20, Math.min(80, startRatio + percentDelta));
      }
    }

    function onMouseUp() {
      isResizingSplit = false;
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    }

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  async function closeTab(tabId: string) {
    const tabToClose = tabs.find((t) => t.id === tabId);
    if (tabToClose) {
      if (autoSaveTimeouts.has(tabId)) {
        clearTimeout(autoSaveTimeouts.get(tabId));
        autoSaveTimeouts.delete(tabId);
      }
      // Flush imediato de alterações não salvas antes de fechar a aba
      if (tabToClose.isDirty && currentFolderPath) {
        await saveTab(tabToClose);
      }
    }

    tabs = tabs.filter((t) => t.id !== tabId);
    if (activeTabId === tabId) {
      activeTabId = tabs[tabs.length - 1]?.id || null;
    }
  }

  async function handleSelectTab(targetId: string) {
    if (targetId === activeTabId) return;
    // Flush atômico da aba atual antes de alternar se houver alterações
    if (activeTab && activeTab.isDirty && currentFolderPath) {
      await saveTab(activeTab);
    }
    activeTabId = targetId;

    // Sincronização externa ao focar aba inativa (ARC-07)
    const targetTab = tabs.find((t) => t.id === targetId);
    if (targetTab && targetTab.path && !targetTab.isDirty && !targetTab.isImage) {
      try {
        const diskContent = await fsService.readTextFile(targetTab.path);
        if (diskContent !== targetTab.content) {
          targetTab.content = diskContent;
          tabs = [...tabs];
        }
      } catch {
        // Ignora silenciosamente se o arquivo não estiver disponível
      }
    }
  }

  async function handleOpenTerminalInFolder(folderPath: string) {
    terminalOpen = true;
    if (terminalPanelRef && typeof terminalPanelRef.createTerminalSession === 'function') {
      const folderName = folderPath.split(/[/\\]/).pop() || 'Terminal';
      await terminalPanelRef.createTerminalSession('powershell.exe', folderPath, folderName);
    }
  }

  async function handleDuplicateEntry(path: string) {
    try {
      const duplicatedPath = await fsService.duplicateEntry(path);
      await refreshFileTree();
      const fileName = duplicatedPath.split(/[/\\]/).pop() || 'arquivo_copia.md';
      await openFile(duplicatedPath, fileName);
      statusNotification = `Arquivo duplicado: "${fileName}".`;
      setTimeout(() => (statusNotification = ''), 3500);
    } catch (err) {
      await openAlertModal({ title: 'Erro ao Duplicar Arquivo', message: String(err), iconType: 'warning' });
    }
  }

  async function handleMoveEntry(sourcePath: string, targetFolderPath: string) {
    if (sourcePath === targetFolderPath) return;
    try {
      const newPath = await fsService.moveEntry(sourcePath, targetFolderPath);
      await refreshFileTree();
      tabs = tabs.map((t) => {
        if (t.path === sourcePath) {
          const fileName = newPath.split(/[/\\]/).pop() || t.title;
          return { ...t, path: newPath, title: fileName };
        }
        if (t.path.startsWith(sourcePath + '/') || t.path.startsWith(sourcePath + '\\')) {
          const subRel = t.path.slice(sourcePath.length);
          const sep = newPath.includes('/') ? '/' : '\\';
          const updatedSub = `${newPath}${sep}${subRel.replace(/^[/\\]+/, '')}`;
          return { ...t, path: updatedSub };
        }
        return t;
      });
      statusNotification = 'Item movido com sucesso.';
      setTimeout(() => (statusNotification = ''), 3000);
    } catch (err) {
      await openAlertModal({ title: 'Erro ao Mover Item', message: String(err), iconType: 'warning' });
    }
  }

  function handleOpenAiWithFile(node: FileNode) {
    aiAssistantOpen = true;
    handleCopyContext(node);
  }

  function handleInsertContentToEditor(text: string, isRichMarkdown: boolean = true) {
    if (!text) return;
    if (!activeTab || !activeEditorView) {
      statusNotification = 'Nenhum documento aberto no editor para inserir o texto.';
      setTimeout(() => (statusNotification = ''), 4000);
      return;
    }
    const { state, dispatch } = activeEditorView;
    if (isRichMarkdown) {
      try {
        const parsedDoc = veuMarkdownParser.parse(text);
        if (parsedDoc && parsedDoc.content.size > 0) {
          const slice = new Slice(parsedDoc.content, 0, 0);
          dispatch(state.tr.replaceSelection(slice).scrollIntoView());
        } else {
          const { from, to } = state.selection;
          dispatch(state.tr.replaceWith(from, to, state.schema.text(text)).scrollIntoView());
        }
      } catch {
        const { from, to } = state.selection;
        dispatch(state.tr.replaceWith(from, to, state.schema.text(text)).scrollIntoView());
      }
    } else {
      const { from, to } = state.selection;
      dispatch(state.tr.replaceWith(from, to, state.schema.text(text)).scrollIntoView());
    }
    activeEditorView.focus();
    statusNotification = 'Conteúdo inserido com formatação no documento.';
    setTimeout(() => (statusNotification = ''), 3000);
  }

  function handleInsertTerminalText(text: string) {
    handleInsertContentToEditor(text, false);
  }

  function handleInsertAiContent(text: string) {
    handleInsertContentToEditor(text, true);
  }

  function getEditorSelectedText(): string {
    if (activeEditorView) {
      const { from, to } = activeEditorView.state.selection;
      if (from !== to) {
        return activeEditorView.state.doc.textBetween(from, to, '\n');
      }
    }
    return '';
  }

  function handleOpenAiAssistant(command?: string) {
    aiAssistantOpen = true;
    themeSettingsOpen = false;
    if (command) {
      const trimmed = command.replace(/^(?:npx\s+)?(?:agy|gemini|claude|muse|ai)\s*/i, '').trim();
      if (trimmed) {
        const trySubmit = (attempts = 0) => {
          if (aiPanelRef && typeof aiPanelRef.submitPrompt === 'function') {
            aiPanelRef.submitPrompt(trimmed);
          } else if (attempts < 10) {
            setTimeout(() => trySubmit(attempts + 1), 100);
          }
        };
        setTimeout(trySubmit, 80);
      }
    }
  }

  async function handleRunTerminalCommand(command: string, customTitle?: string) {
    terminalOpen = true;
    await tick();
    if (terminalPanelRef && typeof (terminalPanelRef as any).runCommandInTerminal === 'function') {
      await (terminalPanelRef as any).runCommandInTerminal(command, customTitle);
    }
  }

  async function handleOpenStandAloneTerminal(cliTool: string) {
    terminalOpen = true;
    await tick();
    if (terminalPanelRef && typeof (terminalPanelRef as any).openStandAloneCliTerminal === 'function') {
      await (terminalPanelRef as any).openStandAloneCliTerminal(cliTool);
    }
  }

  async function handleOpenAiMonitor(cliTool: string) {
    terminalOpen = true;
    await tick();
    if (terminalPanelRef && typeof (terminalPanelRef as any).openAiMonitorTab === 'function') {
      await (terminalPanelRef as any).openAiMonitorTab(cliTool);
    }
  }

  async function handleOpenExternalTerminal(cliTool: string) {
    try {
      await invoke('open_external_terminal', {
        cwd: currentFolderPath || undefined,
        command: cliTool || undefined
      });
      statusNotification = `Terminal externo aberto com ${cliTool}`;
      setTimeout(() => (statusNotification = ''), 3000);
    } catch (e) {
      console.warn('Erro ao abrir terminal externo:', e);
    }
  }

  async function handleCopyAsHtml() {
    if (!activeEditorView) return;
    const html = serializeDocToHtml(activeEditorView.state.doc);
    const plainText = activeTab?.content || activeEditorView.state.doc.textContent;
    await copyFormattedHtml(html, plainText);
    statusNotification = 'Documento copiado como HTML formatado para a área de transferência.';
    setTimeout(() => (statusNotification = ''), 3500);
  }

  function handleFormatDocument() {
    if (!activeTab) return;
    const res = formatDocument(activeTab.content, activeTab.title);
    if (!res.success) {
      statusNotification = res.error || 'Erro ao formatar arquivo.';
      setTimeout(() => (statusNotification = ''), 4000);
      return;
    }
    if (res.formattedText !== undefined && res.formattedText !== activeTab.content) {
      activeTab.content = res.formattedText;
      activeTab.isDirty = true;
      tabs = [...tabs];
      if (editorRef && typeof editorRef.setEditorContent === 'function') {
        editorRef.setEditorContent(res.formattedText);
      }
      statusNotification = `Arquivo formatado com sucesso! (${activeTab.title})`;
      setTimeout(() => (statusNotification = ''), 2500);
    } else {
      statusNotification = 'Arquivo já está perfeitamente formatado.';
      setTimeout(() => (statusNotification = ''), 2000);
    }
  }

  async function handlePasteImage(base64Data: string) {
    if (!currentFolderPath) {
      statusNotification = 'Selecione uma pasta antes de colar imagens.';
      setTimeout(() => (statusNotification = ''), 4000);
      return;
    }
    if (!activeTab || !activeTab.path) return;
    const path = activeTab.path;
    const lastSlash = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
    const baseDir = lastSlash > 0 ? path.substring(0, lastSlash) : currentFolderPath;
    const filename = `img_${Date.now()}.png`;

    try {
      const relPath: string = await fsService.saveImageAsset(baseDir, filename, base64Data);

      if (activeEditorView) {
        const { schema, tr } = activeEditorView.state;
        const imageNode = schema.nodes.image.create({
          src: relPath,
          alt: filename,
          title: filename
        });
        activeEditorView.dispatch(tr.replaceSelectionWith(imageNode));
        statusNotification = `Imagem salva em ${relPath}`;
        setTimeout(() => (statusNotification = ''), 4000);
      }
    } catch (err) {
      console.error('Erro ao salvar imagem colada:', err);
    }
  }

  function handleJumpToHeading(pos: number) {
    if (editorRef) {
      editorRef.jumpToPos(pos);
    }
  }
</script>

<svelte:window
  on:keydown={handleGlobalKeydown}
  on:focus={() => {
    if (currentFolderPath) diffAuditStore.refresh(currentFolderPath);
  }}
/>

<div class="app-layout" class:zen-mode-active={zenMode}>
  {#if zenMode}
    <!-- Pílula Flutuante Discreta do Modo Zen (ZEN-03, ZEN-04) -->
    <div class="zen-floating-pill">
      <span class="zen-status-indicator">Modo Zen</span>
      <span class="zen-dot">·</span>
      <span class="zen-word-count">{stats.words} palavras</span>
      <button class="zen-exit-btn" on:click={() => (zenMode = false)} title="Sair do Modo Zen (Esc ou F11)">
        <Minimize2 size={12} />
        <span>Sair (Esc)</span>
      </button>
    </div>
  {/if}

  <!-- Layout Principal: Barra de Projetos + Barra Lateral de Arquivos de Ponta a Ponta + Palco Central -->
  <div class="workspace">
    <!-- Barra Lateral de Projetos Ultra-Slim (Abas de Projeto & Recentes & Botão Fixo de Alternância) -->
    <ProjectSidebar
      projects={openProjects}
      {activeProjectId}
      {recentProjects}
      {sidebarOpen}
      {aiAssistantOpen}
      onToggleAiAssistant={() => {
        aiAssistantOpen = !aiAssistantOpen;
        if (aiAssistantOpen) themeSettingsOpen = false;
      }}
      onSelectProject={switchToProject}
      onCloseProject={confirmCloseProject}
      onOpenNewProject={openFolderDialog}
      onSelectRecent={handleSelectRecent}
      onRemoveRecent={removeRecent}
      onClearRecent={clearRecent}
      onReorderProjects={handleReorderProjects}
      onToggleSidebar={() => (sidebarOpen = !sidebarOpen)}
    />

    {#if sidebarOpen}
      <Sidebar
        {fileTree}
        {currentFolderPath}
        {headings}
        backlinks={activeBacklinks}
        activeDocumentContent={activeTab?.content || ''}
        activeDocumentPath={activeTab?.path || ''}
        onOpenFile={openFile}
        onOpenFolder={openFolderDialog}
        onCloseFolder={handleCloseFolder}
        onCreateFile={createNewFile}
        onCreateFolder={createNewFolder}
        onRefreshTree={refreshFileTree}
        onOpenTerminalInFolder={handleOpenTerminalInFolder}
        onJumpToHeading={handleJumpToHeading}
        onDeleteEntry={handleDeleteEntry}
        onRenameEntry={handleRenameEntry}
        onCreateInFolder={handleCreateInFolder}
        onCopyContext={handleCopyContext}
        onDuplicateEntry={handleDuplicateEntry}
        onMoveEntry={handleMoveEntry}
        onOpenAiWithFile={handleOpenAiWithFile}
        onQuickOpen={() => (quickOpenVisible = true)}
        onGlobalSearch={() => (globalSearchVisible = true)}
        onOpenTemplates={() => (templateModalOpen = true)}
      />
    {/if}

    <main class="center-stage">
      <!-- Barra Superior Estilo Word (estritamente sobre o documento) -->
      <TopBar
        editorView={activeEditorView}
        {themeSettingsOpen}
        {aiAssistantOpen}
        hasFolder={!!currentFolderPath}
        onSave={saveCurrentFile}
        onPrint={() => window.print()}
        onCopyHtml={handleCopyAsHtml}
        onFormatDocument={handleFormatDocument}
        onToggleAiAssistant={() => {
          aiAssistantOpen = !aiAssistantOpen;
          if (aiAssistantOpen) themeSettingsOpen = false;
        }}
        onToggleThemeSettings={() => {
          themeSettingsOpen = !themeSettingsOpen;
          if (themeSettingsOpen) aiAssistantOpen = false;
        }}
        {splitActive}
        onToggleSplit={toggleSplitView}
        {zenMode}
        onToggleZenMode={toggleZenMode}
        {typewriterMode}
        onToggleTypewriterMode={toggleTypewriterMode}
        {focusMode}
        onToggleFocusMode={toggleFocusMode}
        diffFileCount={$diffAuditStore.files.length}
        onOpenAuditDiff={() => (auditModalOpen = true)}
      />

      <FindReplaceBar
        bind:visible={findReplaceOpen}
        bind:showReplace={findReplaceShowReplace}
        editorView={activeEditorView}
        onClose={() => (findReplaceOpen = false)}
      />

      <!-- Active Task Banner: Vigilância e Foco SDD -->
      <ActiveTaskBanner
        onSendTaskToTerminal={handleSendTaskToTerminal}
        onCompleteTask={handleCompleteLockedTask}
        guardrailStatus={activeGuardrailStatus}
        onOpenGuardrails={() => (guardrailsModalOpen = true)}
      />

      {#if tabs.length > 0}
        <TabBar
          {tabs}
          {activeTabId}
          onSelectTab={handleSelectTab}
          onCloseTab={closeTab}
        />
      {/if}

      <div
        class="stage-body"
        class:orientation-horizontal={terminalOrientation === 'horizontal' || terminalMaximized || !activeTab}
        class:orientation-vertical={terminalOrientation === 'vertical' && !terminalMaximized && !!activeTab}
      >
        <div
          class="editor-pane"
          class:hidden={terminalOpen && (terminalMaximized || !activeTab)}
          class:split-active={splitActive}
          class:split-vertical={splitOrientation === 'vertical'}
          class:split-horizontal={splitOrientation === 'horizontal'}
        >
          <!-- Painel Primário -->
          <div
            class="pane-container primary-pane"
            style={splitActive
              ? (splitOrientation === 'vertical' ? `width: ${splitRatio}%;` : `height: ${splitRatio}%;`)
              : 'width: 100%; height: 100%;'}
          >
            {#if activeTab}
              {#if activeTab.isImage}
                <ImageViewer
                  src={activeTab.content}
                  title={activeTab.title}
                  path={activeTab.path}
                />
              {:else if activeTab.isCode || (!activeTab.isMarkdown && !activeTab.isImage)}
                {#key activeTab.id}
                  <CodeViewer
                    content={activeTab.content}
                    fileName={activeTab.title}
                    filePath={activeTab.path}
                    onContentChange={handleEditorContentChange}
                  />
                {/key}
              {:else}
                {#if activeTab.isMarkdown && activeTab.frontmatter}
                  <FrontmatterBanner frontmatter={activeTab.frontmatter} />
                {/if}
                {#key activeTab.id}
                  <Editor
                    bind:this={editorRef}
                    content={activeTab.content}
                    isMarkdown={activeTab.isMarkdown}
                    {typewriterMode}
                    {focusMode}
                    onChange={handleEditorContentChange}
                    onHeadingsChange={(h) => (headings = h)}
                    onStatsChange={(s) => (stats = s)}
                    onEditorReady={(view) => (activeEditorView = view)}
                    onPasteImage={handlePasteImage}
                    onOpenWikiLink={handleOpenWikiLink}
                    {smartPasteSanitizeAi}
                  />
                {/key}
              {/if}
            {:else}
              <div class="no-tabs-state">
                <h2>Nenhum documento aberto</h2>
                <p>Abra um arquivo na aba lateral ou crie um novo documento no topo.</p>
              </div>
            {/if}
          </div>

          {#if splitActive}
            <!-- Alça Interativa de Separação / Redimensionamento -->
            <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
            <div
              class="split-resizer"
              class:resizer-vertical={splitOrientation === 'vertical'}
              class:resizer-horizontal={splitOrientation === 'horizontal'}
              role="separator"
              aria-label="Redimensionar Painéis Divididos"
              on:mousedown={startResizeSplit}
            ></div>

            <!-- Painel Secundário -->
            <div
              class="pane-container secondary-pane"
              style={splitOrientation === 'vertical'
                ? `width: ${100 - splitRatio}%;`
                : `height: ${100 - splitRatio}%;`}
            >
              <!-- Barra de Cabeçalho do Painel Secundário -->
              <div class="secondary-pane-header">
                <div class="secondary-pane-title">
                  <select
                    class="secondary-tab-select"
                    value={secondaryTabId}
                    on:change={(e) => {
                      secondaryTabId = (e.target as HTMLSelectElement).value;
                    }}
                  >
                    {#each tabs as t (t.id)}
                      <option value={t.id}>{t.title} {t.isDirty ? '●' : ''}</option>
                    {/each}
                  </select>
                </div>
                <div class="secondary-pane-actions">
                  <button
                    class="pane-action-btn"
                    title={splitOrientation === 'vertical' ? 'Mudar para Divisão Horizontal' : 'Mudar para Divisão Vertical'}
                    on:click={() => (splitOrientation = splitOrientation === 'vertical' ? 'horizontal' : 'vertical')}
                  >
                    {#if splitOrientation === 'vertical'}
                      <Rows size={13} />
                    {:else}
                      <Columns size={13} />
                    {/if}
                  </button>
                  <button
                    class="pane-action-btn close-btn"
                    title="Fechar Painel Dividido (Ctrl+\)"
                    on:click={() => (splitActive = false)}
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>

              {#if secondaryTab}
                {#if secondaryTab.isImage}
                  <ImageViewer
                    src={secondaryTab.content}
                    title={secondaryTab.title}
                    path={secondaryTab.path}
                  />
                {:else if secondaryTab.isCode || (!secondaryTab.isMarkdown && !secondaryTab.isImage)}
                  {#key secondaryTab.id}
                    <CodeViewer
                      content={secondaryTab.content}
                      fileName={secondaryTab.title}
                      filePath={secondaryTab.path}
                      onContentChange={handleSecondaryEditorContentChange}
                    />
                  {/key}
                {:else}
                  {#if secondaryTab.isMarkdown && secondaryTab.frontmatter}
                    <FrontmatterBanner frontmatter={secondaryTab.frontmatter} />
                  {/if}
                  {#key secondaryTab.id}
                    <Editor
                      content={secondaryTab.content}
                      isMarkdown={secondaryTab.isMarkdown}
                      {typewriterMode}
                      {focusMode}
                      onChange={handleSecondaryEditorContentChange}
                      onHeadingsChange={() => {}}
                      onStatsChange={() => {}}
                      onEditorReady={() => {}}
                      onPasteImage={handlePasteImage}
                      onOpenWikiLink={handleOpenWikiLink}
                      {smartPasteSanitizeAi}
                    />
                  {/key}
                {/if}
              {:else}
                <div class="no-tabs-state">
                  <p>Nenhum documento selecionado no painel secundário.</p>
                </div>
              {/if}
            </div>
          {/if}
        </div>

        <!-- Terminal Integrado Contextualizado no Projeto (Persistente entre projetos) -->
        <TerminalPanel
          bind:this={terminalPanelRef}
          projectId={activeProjectId || 'default'}
          visible={terminalOpen}
          {currentFolderPath}
          hasActiveFile={!!activeTab}
          activeDocumentPath={activeTab?.path || ''}
          constitutionFilePath={constitutionFilePath || ''}
          bind:orientation={terminalOrientation}
          bind:isMaximized={terminalMaximized}
          onInsertText={handleInsertTerminalText}
          onOpenAiAssistant={handleOpenAiAssistant}
          onSubmitDecision={handleTerminalDecisionSubmit}
          onTerminalStatusChange={(st) => (terminalSessionStatus = st)}
          onClose={() => (terminalOpen = false)}
        />
      </div>
    </main>

    <!-- Painel Lateral Direito: Assistente IA (Antigravity CLI / agy / Muse / Gemini) -->
    {#if aiAssistantOpen}
      <AiAssistantPanel
        bind:this={aiPanelRef}
        visible={aiAssistantOpen}
        projectId={activeProjectId || 'default'}
        {currentFolderPath}
        activeDocTitle={activeTab?.title || ''}
        activeDocStats={stats}
        getActiveDocContent={() => activeTab?.content || ''}
        onInsertText={handleInsertAiContent}
        onRunTerminalCommand={handleRunTerminalCommand}
        onOpenStandAloneTerminal={handleOpenStandAloneTerminal}
        onOpenAiMonitor={handleOpenAiMonitor}
        onOpenExternalTerminal={handleOpenExternalTerminal}
        getEditorSelection={getEditorSelectedText}
        onClose={() => (aiAssistantOpen = false)}
      />
    {/if}

    <!-- Painel Lateral Direito: Cores & Temas (Gaveta Fixa) -->
    <ThemeSettings
      visible={themeSettingsOpen}
      onClose={() => (themeSettingsOpen = false)}
    />
  </div>

  <!-- Barra de Status no Rodapé -->
  <StatusBar
    {stats}
    {terminalOpen}
    {terminalSessionStatus}
    diffFileCount={$diffAuditStore.files.length}
    onOpenAuditDiff={() => (auditModalOpen = true)}
    guardrailStatus={activeGuardrailStatus}
    onOpenGuardrails={() => (guardrailsModalOpen = true)}
    notification={statusNotification}
    onToggleTerminal={() => (terminalOpen = !terminalOpen)}
    syncStatus={cloudSyncStatus}
    {pendingSyncCount}
    onOpenCloudSync={() => (cloudSyncModalOpen = true)}
  />

  <!-- Modal de Configuração de Sincronização em Nuvem (WebDAV) -->
  <CloudSyncModal
    bind:visible={cloudSyncModalOpen}
    onClose={() => (cloudSyncModalOpen = false)}
  />

  <!-- Modal Flutuante de Busca Rápida (Ctrl+P) -->
  <QuickOpenModal
    visible={quickOpenVisible}
    {fileTree}
    {currentFolderPath}
    onOpenFile={openFile}
    onClose={() => (quickOpenVisible = false)}
  />

  <!-- Modal Flutuante de Busca Global no Workspace (Ctrl+Shift+F) -->
  <GlobalSearchModal
    visible={globalSearchVisible}
    {currentFolderPath}
    onSelectResult={handleSelectSearchResult}
    onClose={() => (globalSearchVisible = false)}
  />

  <!-- Modal Flutuante de Modelos de Documentos (Templates) -->
  <TemplateModal
    visible={templateModalOpen}
    {currentFolderPath}
    onClose={() => (templateModalOpen = false)}
    onCreate={handleCreateFromTemplate}
  />

  <!-- Modal de Auditoria SDD & Ghost Diff (BL-003) -->
  <AuditDiffModal
    bind:visible={auditModalOpen}
    {currentFolderPath}
    onClose={() => (auditModalOpen = false)}
    onApproveAndCompleteTask={handleCompleteLockedTask}
    onRollbackSuccess={async () => {
      await refreshFileTree();
      statusNotification = 'Arquivo revertido com sucesso (Rollback).';
      setTimeout(() => (statusNotification = ''), 3000);
    }}
  />

  <!-- Modal de Guardrails Determinísticos & Runner de Testes (BL-004) -->
  <GuardrailsModal
    visible={guardrailsModalOpen}
    state={activeGuardrailState}
    onClose={() => (guardrailsModalOpen = false)}
    onVerifyNow={handleVerifyGuardrailsNow}
    onInjectFailureToCli={handleInjectFailureToCli}
  />

  <!-- Modal Nativo e Personalizado do Veu MD (Prompt, Confirm e Alert) -->
  <VeuModal
    visible={modalVisible}
    type={modalType}
    title={modalTitle}
    message={modalMessage}
    defaultValue={modalDefaultValue}
    placeholder={modalPlaceholder}
    confirmText={modalConfirmText}
    cancelText={modalCancelText}
    danger={modalDanger}
    iconType={modalIconType}
    onConfirm={handleModalConfirm}
    onCancel={handleModalCancel}
  />
</div>

<style>
  .app-layout {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100vw;
    background-color: var(--veu-bg-app);
    color: var(--veu-text-color);
    overflow: hidden;
  }

  .workspace {
    flex: 1;
    display: flex;
    position: relative;
    overflow: hidden;
  }

  .center-stage {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    position: relative;
    min-width: 0;
    min-height: 0;
  }

  .stage-body {
    flex: 1;
    display: flex;
    overflow: hidden;
    position: relative;
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }

  .stage-body.orientation-horizontal {
    flex-direction: column;
  }

  .stage-body.orientation-vertical {
    flex-direction: row;
  }

  .editor-pane {
    flex: 1;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    position: relative;
    min-width: 0;
    min-height: 0;
  }

  .editor-pane.hidden {
    display: none !important;
  }

  .editor-pane.split-active.split-vertical {
    flex-direction: row;
  }

  .editor-pane.split-active.split-horizontal {
    flex-direction: column;
  }

  .pane-container {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    position: relative;
    min-width: 0;
    min-height: 0;
  }

  .split-resizer {
    background-color: var(--veu-border-color);
    transition: background-color 0.15s ease;
    flex-shrink: 0;
    z-index: 15;
  }

  .split-resizer:hover {
    background-color: var(--veu-h1-color);
  }

  .split-resizer.resizer-vertical {
    width: 4px;
    height: 100%;
    cursor: col-resize;
  }

  .split-resizer.resizer-horizontal {
    height: 4px;
    width: 100%;
    cursor: row-resize;
  }

  .secondary-pane {
    border-left: 1px solid var(--veu-border-color);
    background-color: var(--veu-bg-app);
  }

  .editor-pane.split-horizontal .secondary-pane {
    border-left: none;
    border-top: 1px solid var(--veu-border-color);
  }

  .secondary-pane-header {
    height: 32px;
    background-color: var(--veu-bg-sidebar);
    border-bottom: 1px solid var(--veu-border-color);
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 8px;
    flex-shrink: 0;
    user-select: none;
  }

  .secondary-tab-select {
    background-color: var(--veu-bg-app);
    color: var(--veu-text-color);
    border: 1px solid var(--veu-border-color);
    border-radius: 4px;
    font-size: 11px;
    padding: 2px 6px;
    outline: none;
    cursor: pointer;
    max-width: 200px;
  }

  .secondary-pane-actions {
    display: flex;
    align-items: center;
    gap: 3px;
  }

  .pane-action-btn {
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    opacity: 0.65;
    padding: 3px;
    border-radius: 3px;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    transition: all 0.15s ease;
  }

  .pane-action-btn:hover {
    opacity: 1;
    background-color: var(--veu-active-item-bg);
    color: var(--veu-h1-color);
  }

  .pane-action-btn.close-btn:hover {
    color: #ef4444;
    background-color: rgba(239, 68, 68, 0.12);
  }

  .no-tabs-state {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    color: var(--veu-text-color);
    opacity: 0.5;
    gap: 8px;
    height: 100%;
  }

  .no-tabs-state h2 {
    font-size: 1.15rem;
    font-weight: 500;
  }

  .no-tabs-state p {
    font-size: 0.88rem;
  }

  /* Estilos do Modo Zen / Foco Total Sem Distrações (ZEN-01..ZEN-04) */
  .app-layout.zen-mode-active :global(.project-sidebar),
  .app-layout.zen-mode-active :global(.sidebar),
  .app-layout.zen-mode-active :global(.topbar),
  .app-layout.zen-mode-active :global(.tabbar),
  .app-layout.zen-mode-active :global(.status-bar),
  .app-layout.zen-mode-active :global(.terminal-panel) {
    display: none !important;
  }

  .app-layout.zen-mode-active .workspace {
    width: 100vw;
    height: 100vh;
  }

  .app-layout.zen-mode-active .center-stage {
    width: 100vw;
    height: 100vh;
    padding: 0;
  }

  .app-layout.zen-mode-active :global(.editor-scroll-area) {
    padding-top: 50px;
  }

  .zen-floating-pill {
    position: fixed;
    top: 14px;
    left: 50%;
    transform: translateX(-50%);
    background-color: rgba(24, 24, 37, 0.75);
    backdrop-filter: blur(8px);
    border: 1px solid var(--veu-border-color, #313244);
    border-radius: 20px;
    padding: 4px 12px;
    display: flex;
    align-items: center;
    gap: 8px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.4);
    z-index: 1000;
    opacity: 0.6;
    transition: opacity 0.2s ease, transform 0.2s ease;
    user-select: none;
  }

  .zen-floating-pill:hover {
    opacity: 1;
    transform: translateX(-50%) translateY(2px);
  }

  .zen-status-indicator {
    font-size: 11px;
    font-weight: 700;
    color: var(--veu-h1-color, #cba6f7);
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  .zen-dot {
    color: var(--veu-text-secondary, #a6adc8);
    font-size: 11px;
  }

  .zen-word-count {
    font-size: 11.5px;
    color: var(--veu-text-secondary, #a6adc8);
    font-family: 'JetBrains Mono', 'Fira Code', monospace;
  }

  .zen-exit-btn {
    background: rgba(255, 255, 255, 0.08);
    border: none;
    border-radius: 12px;
    padding: 2px 8px;
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--veu-text-color, #cdd6f4);
    font-size: 11px;
    cursor: pointer;
    transition: all 0.15s ease;
  }

  .zen-exit-btn:hover {
    background-color: rgba(239, 68, 68, 0.2);
    color: #ef4444;
  }
</style>

