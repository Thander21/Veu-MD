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
  import type TerminalPanel from './lib/components/TerminalPanel.svelte';
  import StatusBar from './lib/components/StatusBar.svelte';
  import FindReplaceBar from './lib/components/FindReplaceBar.svelte';
  import QuickOpenModal from './lib/components/QuickOpenModal.svelte';
  import GlobalSearchModal from './lib/components/GlobalSearchModal.svelte';
  import TemplateModal from './lib/components/TemplateModal.svelte';
  import VeuModal, { type ModalType } from './lib/components/VeuModal.svelte';
  import AuditDiffModal from './lib/components/AuditDiffModal.svelte';
  import { diffAuditStore, gitStatusMap } from './lib/stores/diffAuditStore';
  import { formatDocument } from './lib/utils/codeFormatter';
  import type { DocumentTemplate } from './lib/utils/templateRegistry';
  import { scanBacklinksForFile, type BacklinkItem } from './lib/utils/backlinkScanner';
  import { toRelativeGitPath } from './lib/utils/paths';
  import { hasMod } from './lib/utils/keyboard';
  import { createWelcomeTab } from './lib/app/welcomeDoc';
  import { updateWindowTitle } from './lib/app/windowTitle';
  import { restoreProjectTabs, remapTabPaths, tabsUnder } from './lib/app/projectTabs';
  import { warnNotUtf8, warnTerminalUnavailable, askConflict, confirmDiscard } from './lib/app/fileDialogs';
  import { IMAGE_EXTENSIONS } from './lib/fileIcon';
  import { extractFrontmatter, attachFrontmatter } from './lib/utils/frontmatter';
  import { estimateTokens, collectTextFilePaths, buildContextPayload } from './lib/utils/aiContext';
  import { serializeDocToHtml, copyFormattedHtml, setActiveDocumentDir, veuMarkdownParser } from './lib/editor/proseMirrorSetup';
  import { Slice } from 'prosemirror-model';
  import { initTheme, setTheme, getTheme, subscribeTheme } from './lib/theme/themeStore';
  import { fsService, isNotUtf8Error, isChangedOnDiskError } from './lib/services/fsService';
  import {
    loadProjectsFromStorage,
    saveProjectsToStorage as storeSaveProjects,
    loadRecentProjectsFromStorage,
    addOrUpdateRecent as storeAddRecent,
    removeRecentProject as storeRemoveRecent,
    clearRecentProjects as storeClearRecents,
    openProjects as openProjectsStore,
    activeProjectId as activeProjectIdStore,
    recentProjects as recentProjectsStore
  } from './lib/stores/projectStore';
  import {
    tabsStore,
    activeTabIdStore,
    isSwitchingProjectStore,
    scheduleTabAutoSave,
    clearTabAutoSave,
    clearAllTabAutoSaves
  } from './lib/stores/tabStore';
  import {
    modalStore,
    openPromptModalStore,
    openConfirmModalStore,
    openAlertModalStore,
    confirmActiveModal,
    alternateActiveModal,
    cancelActiveModal
  } from './lib/stores/modalStore';
  import type { FileNode, TabItem, HeadingItem, ProjectWorkspace, RecentProject } from './lib/types';
  import type { EditorView } from 'prosemirror-view';

  // Estados de múltiplos projetos inicializados síncronos da persistência local
  loadProjectsFromStorage();
  loadRecentProjectsFromStorage();
  const initialActiveProject =
    $openProjectsStore.find((p) => p.id === $activeProjectIdStore) || $openProjectsStore[0] || null;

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
  let terminalOpen = initialTerminalState.open;
  let terminalOrientation: 'horizontal' | 'vertical' = initialTerminalState.orientation;
  let terminalMaximized: boolean = initialTerminalState.maximized;
  let terminalSessionStatus = { hasActiveSession: false, sessionTitle: '', attentionNeeded: false };
  let findReplaceOpen = false;
  let findReplaceShowReplace = false;
  const smartPasteSanitizeAi = true;
  let quickOpenVisible = false;
  let globalSearchVisible = false;
  let templateModalOpen = false;
  let auditModalOpen = false;

  let lastFocusGitCheck = 0;

  $: if (currentFolderPath) {
    diffAuditStore.refreshStatus(currentFolderPath);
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
      notifyUser('Modo Zen ativado. Pressione Esc ou F11 para sair.', 3000);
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
    notifyUser(
      typewriterMode
        ? 'Modo Máquina de Escrever ativado (Alt+T)'
        : 'Modo Máquina de Escrever desativado',
      2000
    );
  }

  function toggleFocusMode() {
    focusMode = !focusMode;
    try {
      localStorage.setItem('veu_focus_mode', String(focusMode));
    } catch {}
    notifyUser(
      focusMode
        ? 'Modo de Foco por Parágrafo ativado (Alt+F)'
        : 'Modo de Foco desativado',
      2000
    );
  }

  let activeEditorView: EditorView | null = null;
  let secondaryEditorView: EditorView | null = null;
  let focusedPane: 'primary' | 'secondary' = 'primary';
  $: focusedEditorView =
    focusedPane === 'secondary' && splitActive && secondaryEditorView
      ? secondaryEditorView
      : activeEditorView;
  let editorRef: any = null;
  let secondaryEditorRef: any = null;
  let editorPaneEl: HTMLDivElement | null = null;
  let terminalPanelRef: TerminalPanel | null = null;
  // O módulo do terminal carrega na primeira abertura e, depois disso, o painel nunca é desmontado
  let terminalRequested = false;
  $: if (terminalOpen) terminalRequested = true;
  // Pasta pedida enquanto o módulo ainda carrega; vale para a primeira sessão e só enquanto o terminal segue aberto
  let pendingTerminalFolder = '';
  $: if (!terminalOpen) pendingTerminalFolder = '';

  function loadTerminalPanel() {
    const loading = import('./lib/components/TerminalPanel.svelte');
    loading.catch((err) => {
      console.error('Erro ao carregar o terminal:', err);
      terminalOpen = false;
      terminalRequested = false;
      warnTerminalUnavailable();
    });
    return loading;
  }

  let statusNotificationClearTimer: ReturnType<typeof setTimeout> | null = null;

  function notifyUser(message: string, durationMs = 3000) {
    statusNotification = message;
    if (statusNotificationClearTimer) clearTimeout(statusNotificationClearTimer);
    statusNotificationClearTimer = setTimeout(() => {
      statusNotification = '';
      statusNotificationClearTimer = null;
    }, durationMs);
  }

  function focusEditorSoon() {
    setTimeout(() => {
      if (editorRef && typeof editorRef.focus === 'function') {
        editorRef.focus();
      } else if (activeEditorView) {
        try { activeEditorView.focus(); } catch {}
      }
    }, 60);
  }

  function parentDirOf(filePath: string, fallback = ''): string {
    const lastSlash = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
    return lastSlash > 0 ? filePath.substring(0, lastSlash) : fallback;
  }

  function snapshotCurrentProject() {
    if (!$activeProjectIdStore) return;
    const p = $openProjectsStore.find((proj) => proj.id === $activeProjectIdStore);
    if (p) {
      p.tabs = tabs;
      p.activeTabId = activeTabId;
      p.terminalOpen = terminalOpen;
      p.terminalOrientation = terminalOrientation;
      p.terminalMaximized = terminalMaximized;
      p.theme = getTheme();
    }
  }

  function handleModalConfirm(val?: string) {
    confirmActiveModal(val);
  }

  function handleModalCancel() {
    cancelActiveModal();
  }

  async function confirmCloseProject(projectId: string) {
    const p = $openProjectsStore.find((x) => x.id === projectId);
    const name = p ? p.name : 'este projeto';
    const confirmed = await openConfirmModalStore({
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
    if (!$activeProjectIdStore) return;
    await confirmCloseProject($activeProjectIdStore);
  }

  let unsubscribeTheme: (() => void) | null = null;
  let unlistenWatcher: UnlistenFn | null = null;
  let isSwitchingProject: boolean = false;
  // Até a sessão ser restaurada, `tabs` ainda está vazio e não pode substituir a lista salva
  let sessionRestored = false;
  let storageSaveTimeout: any = null;

  /**
   * Immediate workspace persist: a pending debounced save is superseded (this
   * writes current state now), then the store writes synchronously. Discrete
   * actions only; rapid-fire updates must use debouncedSaveProjects (500ms).
   */
  function saveProjectsToStorage() {
    if (storageSaveTimeout) {
      clearTimeout(storageSaveTimeout);
      storageSaveTimeout = null;
    }
    storeSaveProjects();
  }

  function debouncedSaveProjects() {
    if (storageSaveTimeout) clearTimeout(storageSaveTimeout);
    storageSaveTimeout = setTimeout(() => {
      saveProjectsToStorage();
    }, 500);
  }

  function addOrUpdateRecent(folderPath: string, name: string) {
    storeAddRecent(folderPath, name);
  }

  function removeRecent(folderPath: string) {
    storeRemoveRecent(folderPath);
  }

  function clearRecent() {
    storeClearRecents();
  }

  // Alterna o foco para outro projeto aberto
  async function switchToProject(targetId: string, saveCurrent = true) {
    if (isSwitchingProject || (saveCurrent && targetId === $activeProjectIdStore && $openProjectsStore.some((p) => p.id === targetId))) {
      return;
    }

    if (saveCurrent && $activeProjectIdStore) {
      await commitBeforeLeaving();
      if (isSwitchingProject) return;
      snapshotCurrentProject();
      // Preserva em cache a árvore do projeto anterior
      if (fileTree && fileTree.length > 0 && $activeProjectIdStore) {
        projectFileTrees.set($activeProjectIdStore, fileTree);
      }
    }

    const target = $openProjectsStore.find((p) => p.id === targetId);
    if (!target) return;

    isSwitchingProject = true;
    isSwitchingProjectStore.set(true);
    try {
      target.lastOpenedAt = Date.now();
      $activeProjectIdStore = target.id;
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
      const restored = await restoreProjectTabs(target.tabs, target.activeTabId);
      ({ tabs, activeTabId } = restored);
      if (restored.notUtf8.length > 0) warnNotUtf8(restored.notUtf8);

      await treeRefreshPromise;
      saveProjectsToStorage();

      notifyUser(`Projeto ativo: ${target.name}`, 3000);
    } finally {
      isSwitchingProject = false;
      isSwitchingProjectStore.set(false);
    }
  }

  // Abre uma pasta como nova aba de projeto na barra ultra-slim
  async function openProjectByPath(folderPath: string) {
    const normPath = folderPath.replace(/[/\\]+$/, '');
    const existing = $openProjectsStore.find(
      (p) => p.folderPath.toLowerCase() === normPath.toLowerCase()
    );
    if (existing) {
      await switchToProject(existing.id);
      return;
    }

    const name = normPath.split(/[\\/]/).filter(Boolean).pop() || normPath;

    // Grava e faz snapshot do projeto atual antes de criar novo
    await commitBeforeLeaving();
    snapshotCurrentProject();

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

    $openProjectsStore = [...$openProjectsStore, newProject];
    addOrUpdateRecent(newProject.folderPath, newProject.name);
    await switchToProject(newProject.id, false);
  }

  // Fecha uma aba de projeto
  async function closeProject(projectId: string) {
    const idx = $openProjectsStore.findIndex((p) => p.id === projectId);
    if (idx === -1) return;

    const closingTabs = () =>
      projectId === $activeProjectIdStore ? tabs : $openProjectsStore.find((p) => p.id === projectId)?.tabs || [];
    if (!(await canClose(closingTabs))) return;

    // Encerra imediatamente as sessões PTY associadas a este projeto no backend Rust (Decision 2 / AC-ADV-003)
    if (terminalPanelRef) {
      terminalPanelRef.closeProjectTerminals(projectId);
    }

    const closingActive = projectId === $activeProjectIdStore;
    $openProjectsStore = $openProjectsStore.filter((p) => p.id !== projectId);
    projectFileTrees.delete(projectId);

    if (closingActive) {
      if ($openProjectsStore.length > 0) {
        const nextIdx = Math.min(idx, $openProjectsStore.length - 1);
        await switchToProject($openProjectsStore[nextIdx].id, false);
      } else {
        $activeProjectIdStore = null;
        currentFolderPath = '';
        fileTree = [];
        const welcomeTab: TabItem = createWelcomeTab();
        tabs = [welcomeTab];
        activeTabId = welcomeTab.id;
        saveProjectsToStorage();
        notifyUser('Todos os projetos foram fechados.', 3000);
      }
    } else {
      saveProjectsToStorage();
    }
  }

  function cycleProject(direction: 'next' | 'prev') {
    if ($openProjectsStore.length <= 1) return;
    const currentIndex = $openProjectsStore.findIndex((p) => p.id === $activeProjectIdStore);
    if (currentIndex === -1) return;
    const nextIndex =
      direction === 'next'
        ? (currentIndex + 1) % $openProjectsStore.length
        : (currentIndex - 1 + $openProjectsStore.length) % $openProjectsStore.length;
    switchToProject($openProjectsStore[nextIndex].id);
  }

  function handleSelectRecent(recent: RecentProject) {
    openProjectByPath(recent.folderPath);
  }

  function handleReorderProjects(reordered: ProjectWorkspace[]) {
    $openProjectsStore = reordered;
    saveProjectsToStorage();
  }

  onMount(async () => {
    initTheme();

    try {
      typewriterMode = localStorage.getItem('veu_typewriter_mode') === 'true';
      focusMode = localStorage.getItem('veu_focus_mode') === 'true';
    } catch {}

    // 1. Carrega projetos recentes
    loadRecentProjectsFromStorage();

    // 2. Restaura o projeto ativo aberto
    let projectsLoaded = $openProjectsStore.length > 0;
    if (projectsLoaded && $activeProjectIdStore) {
      await switchToProject($activeProjectIdStore, false);
    }
    sessionRestored = true;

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
      const welcomeTab: TabItem = createWelcomeTab();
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

    // Escuta alterações de temas em tempo real e associa ao projeto ativo
    unsubscribeTheme = subscribeTheme((newTheme) => {
      if ($activeProjectIdStore) {
        const p = $openProjectsStore.find((x) => x.id === $activeProjectIdStore);
        if (p) {
          p.theme = newTheme;
          debouncedSaveProjects();
        }
      }
    });

    // Escuta notificações de alterações externas de arquivo (File Watcher nativo)
    unlistenWatcher = await listen('file-changed-externally', async (event: any) => {
      const changedPath = event.payload as string;
      for (const t of allOpenTabs()) {
        if (t.path === changedPath) await refreshTabFromDisk(t.id);
      }
    });

    // Flush de auto-save pendente antes de fechar a janela nativa
    let closeRequested = false;
    const unlistenClose = await getCurrentWindow().onCloseRequested(async (event) => {
      // Um segundo clique em fechar não repete a pergunta que já está na tela
      if (closeRequested) return event.preventDefault();
      closeRequested = true;
      clearAllTabAutoSaves();
      if (!(await canClose(allOpenTabs))) event.preventDefault();
      closeRequested = false;
    });
    const prevUnlistenWatcher = unlistenWatcher;
    unlistenWatcher = () => {
      if (prevUnlistenWatcher) prevUnlistenWatcher();
      unlistenClose();
    };
  });

  // Atalhos globais do teclado
  function handleGlobalKeydown(e: KeyboardEvent) {
    // Ctrl + S (Salvar)
    if (hasMod(e) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (!currentFolderPath) {
        notifyUser('Selecione uma pasta para salvar arquivos.', 4000);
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
    if (hasMod(e) && (e.key === "'" || e.key === '`')) {
      e.preventDefault();
      terminalOpen = !terminalOpen;
    }
    // Ctrl + Shift + F (Busca Global no Workspace) vs Ctrl + F (Localizar no Documento)
    if (hasMod(e) && e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      globalSearchVisible = !globalSearchVisible;
    } else if (hasMod(e) && !e.shiftKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      findReplaceOpen = true;
      findReplaceShowReplace = false;
    }
    // Ctrl + H (Substituir)
    if (hasMod(e) && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      findReplaceOpen = true;
      findReplaceShowReplace = true;
    }
    // Ctrl + P (Localizador Rápido de Arquivos - Quick Open AC-ADV-012)
    if (hasMod(e) && !e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      quickOpenVisible = !quickOpenVisible;
    }
    // Ctrl + Shift + P (Exportar PDF / Imprimir)
    if (hasMod(e) && e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      window.print();
    }
    // Ctrl + \ (Alternar Split View - Dividir Editor)
    if (hasMod(e) && e.key === '\\') {
      e.preventDefault();
      toggleSplitView();
    }
    // F11 ou Ctrl + Shift + Enter (Modo Zen / Foco Sem Distrações - ZEN-01)
    if (e.key === 'F11' || (hasMod(e) && e.shiftKey && e.key === 'Enter')) {
      e.preventDefault();
      toggleZenMode();
    }
    // Escape para restaurar layout do Modo Zen (ZEN-04)
    if (e.key === 'Escape' && zenMode) {
      e.preventDefault();
      zenMode = false;
    }
    // Alt + T (Alternar Modo Máquina de Escrever - TYPE-02)
    if (e.altKey && !hasMod(e) && (e.key === 't' || e.key === 'T')) {
      e.preventDefault();
      toggleTypewriterMode();
    }
    // Alt + F (Alternar Modo de Foco por Parágrafo - TYPE-04)
    if (e.altKey && !hasMod(e) && (e.key === 'f' || e.key === 'F')) {
      e.preventDefault();
      toggleFocusMode();
    }
    // Ctrl + Alt + ] ou Ctrl + Alt + Seta Direita (Próximo Projeto)
    if (hasMod(e) && e.altKey && (e.key === ']' || e.key === 'ArrowRight')) {
      e.preventDefault();
      cycleProject('next');
    }
    // Ctrl + Alt + [ ou Ctrl + Alt + Seta Esquerda (Projeto Anterior)
    if (hasMod(e) && e.altKey && (e.key === '[' || e.key === 'ArrowLeft')) {
      e.preventDefault();
      cycleProject('prev');
    }
  }

  onDestroy(() => {
    if (unsubscribeTheme) unsubscribeTheme();
    if (unlistenWatcher) unlistenWatcher();
    fsService.unwatchFile().catch(() => {});
    clearAllTabAutoSaves();
  });

  $: activeTab = tabs.find((t) => t.id === activeTabId) || null;
  $: secondaryTab = tabs.find((t) => t.id === secondaryTabId) || null;
  $: sameDocInBothPanes = splitActive && !!activeTabId && activeTabId === secondaryTabId;
  $: if (splitActive && !secondaryTabId && tabs.length > 0) {
    const candidate = tabs.find((t) => t.id !== activeTabId);
    secondaryTabId = candidate ? candidate.id : (tabs[0]?.id || null);
  }

  let prevActiveDirPath: string = '';
  $: if (activeTab?.path) {
    const p = activeTab.path;
    if (p !== prevActiveDirPath) {
      prevActiveDirPath = p;
      const dir = parentDirOf(p, currentFolderPath);
      setActiveDocumentDir(dir);
    }
  } else {
    prevActiveDirPath = '';
  }

  // Gerencia o arquivo sendo monitorado pelo File Watcher nativo, um por painel visível
  let watchedKey: string = '';
  $: {
    const [first, second] = [activeTab?.path, splitActive ? secondaryTab?.path : ''].filter(Boolean) as string[];
    const nextKey = first ? `${first}\0${second ?? ''}` : '';
    if (nextKey !== watchedKey) {
      watchedKey = nextKey;
      (first ? fsService.watchFile(first, second) : fsService.unwatchFile()).catch(() => {});
    }
  }

  // Sincronização externa ao focar aba inativa (ARC-07)
  // Um documento que volta a ficar visível é relido: ele não era monitorado enquanto estava oculto
  let visibleDocsKey: string = '';
  $: {
    const visibleIds = [activeTabId, splitActive ? secondaryTabId : null];
    const nextKey = visibleIds.join('\0');
    if (nextKey !== visibleDocsKey) {
      visibleDocsKey = nextKey;
      for (const id of new Set(visibleIds)) {
        if (id) refreshTabFromDisk(id);
      }
    }
  }

  // Sincroniza estado de abas e terminal no projeto ativo
  $: tabsStore.set(tabs);
  $: activeTabIdStore.set(activeTabId);
  $: if ($activeProjectIdStore && !isSwitchingProject && sessionRestored) {
    const p = $openProjectsStore.find((x) => x.id === $activeProjectIdStore);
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
  let prevTitleKey: string = '';
  $: if (typeof window !== 'undefined') {
    const docTitle = activeTab?.title || '';
    const isDirty = !!activeTab?.isDirty;
    const currentProj = $openProjectsStore.find((p) => p.id === $activeProjectIdStore);
    const projName = currentProj?.name || (currentFolderPath ? currentFolderPath.split(/[/\\]/).filter(Boolean).pop() : '');
    const titleKey = `${docTitle}\0${isDirty}\0${projName || ''}`;
    if (titleKey !== prevTitleKey) {
      prevTitleKey = titleKey;
      updateWindowTitle(docTitle, isDirty, projName);
    }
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

  async function refreshFileTree(folderToScan?: string, targetProjId?: string) {
    const targetFolder = folderToScan || currentFolderPath;
    if (!targetFolder) return;
    const projId = targetProjId || $activeProjectIdStore;

    try {
      const tree: FileNode[] = await fsService.readDirTree(targetFolder);
      if (projId) {
        projectFileTrees.set(projId, tree);
      }
      if (!projId || projId === $activeProjectIdStore) {
        fileTree = tree;
        if (targetFolder === currentFolderPath) {
          diffAuditStore.refreshStatus(targetFolder);
        }
      }
    } catch (err) {
      console.error('Erro ao ler árvore de diretórios:', err);
      // Tentativa de recuperação após breve delay (caso unidade de disco estivesse acordando de repouso)
      setTimeout(async () => {
        try {
          if (!projId || projId === $activeProjectIdStore) {
            const retryTree: FileNode[] = await fsService.readDirTree(targetFolder);
            if (projId) {
              projectFileTrees.set(projId, retryTree);
            }
            if (!projId || projId === $activeProjectIdStore) {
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
      const isImg = IMAGE_EXTENSIONS.has(ext);

      let content = '';
      if (isImg) {
        content = await fsService.readFileBase64(filePath);
      } else {
        content = await fsService.readTextFile(filePath);
      }
      const diskContent = isImg ? undefined : content;

      await commitBeforeLeaving();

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
        frontmatter,
        diskContent
      };

      tabs = [...tabs, newTab];
      activeTabId = newTab.id;
    } catch (err) {
      console.error('Erro ao abrir arquivo:', err);
      if (isNotUtf8Error(err)) warnNotUtf8([fileName]);
    }
  }

  async function handleSelectSearchResult(filePath: string, fileName: string, line: number) {
    await openFile(filePath, fileName);
    notifyUser(`Arquivo aberto: ${fileName} (linha ${line})`, 3500);
  }

  async function createNewFile() {
    if (!currentFolderPath) {
      notifyUser('Selecione uma pasta para criar novos arquivos.', 4000);
      return;
    }

    const inputName = await openPromptModalStore({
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
      focusEditorSoon();
    } catch (err) {
      await openAlertModalStore({ title: 'Erro ao Criar Arquivo', message: String(err), iconType: 'warning' });
    }
  }

  async function handleCreateFromTemplate(template: DocumentTemplate, fileName: string, content: string) {
    if (!currentFolderPath) {
      notifyUser('Selecione uma pasta para criar novos documentos a partir de modelo.', 4000);
      return;
    }

    const separator = currentFolderPath.includes('/') ? '/' : '\\';
    const fullPath = `${currentFolderPath}${separator}${fileName}`;

    try {
      await fsService.writeTextFile(fullPath, content, { createNew: true });
      await refreshFileTree();
      await openFile(fullPath, fileName);
      notifyUser(`Documento criado a partir do modelo "${template.name}".`, 4000);
    } catch (err) {
      await openAlertModalStore({ title: 'Erro ao Criar a partir de Modelo', message: String(err), iconType: 'warning' });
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
      notifyUser(`Navegado para "${foundNode.name}".`, 3000);
    } else {
      const shouldCreate = await openConfirmModalStore({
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
        await fsService.writeTextFile(newPath, initialContent, { createNew: true });
        await refreshFileTree();
        await openFile(newPath, `${cleanTarget}.md`);
        notifyUser(`Nota "${cleanTarget}.md" criada e aberta.`, 4000);
      } catch (err) {
        await openAlertModalStore({ title: 'Erro ao Criar Nota Vinculada', message: String(err), iconType: 'warning' });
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

  let prevActivePath: string = '';
  $: {
    const nextKey = activeTab?.path && currentFolderPath ? `${activeTab.path}\0${currentFolderPath}` : '';
    if (nextKey !== prevActivePath) {
      prevActivePath = nextKey;
      if (nextKey) {
        refreshBacklinksForCurrentTab();
      } else {
        activeBacklinks = [];
      }
    }
  }

  async function createNewFolder() {
    if (!currentFolderPath) {
      notifyUser('Selecione uma pasta para criar pastas.', 4000);
      return;
    }
    const folderName = await openPromptModalStore({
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
      await openAlertModalStore({ title: 'Erro ao Criar Pasta', message: String(err), iconType: 'warning' });
    }
  }

  async function handleDeleteEntry(path: string, name: string, isDir: boolean) {
    const itemType = isDir ? 'a pasta' : 'o arquivo';
    const confirmed = await openConfirmModalStore({
      title: `Excluir ${isDir ? 'Pasta' : 'Arquivo'}`,
      message: `Tem certeza que deseja excluir permanentemente ${itemType} "${name}" do disco?`,
      confirmText: 'Excluir',
      cancelText: 'Cancelar',
      danger: true,
      iconType: 'warning'
    });
    if (!confirmed) return;

    try {
      const affected = tabsUnder(allOpenTabs(), path);
      await holdTabWrites(affected, async () => {
        await fsService.deleteEntry(path);
        discardTabs(affected);
      });
      await refreshFileTree();
      notifyUser(`${isDir ? 'Pasta' : 'Arquivo'} "${name}" excluído.`, 3000);
    } catch (err) {
      await openAlertModalStore({ title: 'Erro ao Excluir', message: String(err), iconType: 'warning' });
    }
  }

  async function handleRenameEntry(oldPath: string, currentName: string) {
    const newName = await openPromptModalStore({
      title: 'Renomear',
      message: `Digite o novo nome para "${currentName}":`,
      defaultValue: currentName,
      iconType: 'edit',
      confirmText: 'Renomear'
    });
    if (!newName || newName.trim() === '' || newName.trim() === currentName) return;

    const trimmedName = newName.trim();
    const parentDir = parentDirOf(oldPath);
    const sep = oldPath.includes('/') ? '/' : '\\';
    const newPath = `${parentDir}${sep}${trimmedName}`;

    try {
      await relocateEntry(oldPath, async () => {
        await fsService.renameEntry(oldPath, newPath);
        return newPath;
      });
      await refreshFileTree();
      notifyUser(`Renomeado para "${trimmedName}".`, 3000);
    } catch (err) {
      await openAlertModalStore({ title: 'Erro ao Renomear', message: String(err), iconType: 'warning' });
    }
  }

  async function handleCreateInFolder(folderPath: string, isDir: boolean) {
    const itemType = isDir ? 'pasta' : 'arquivo';
    const inputName = await openPromptModalStore({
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
        focusEditorSoon();
      }
    } catch (err) {
      await openAlertModalStore({ title: `Erro ao Criar ${itemType}`, message: String(err), iconType: 'warning' });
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
        notifyUser(`Contexto copiado: "${node.name}" (~${tokens} tokens)`, 4000);
      } else {
        const filePaths = collectTextFilePaths(node);
        if (filePaths.length === 0) {
          notifyUser(`Nenhum arquivo de texto encontrado na pasta "${node.name}".`, 4000);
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
        notifyUser(`Contexto copiado: ${files.length} arquivo(s) de "${node.name}" (~${tokens} tokens)`, 4000);
      }
    } catch (err) {
      console.error('Erro ao copiar contexto de IA:', err);
      notifyUser('Erro ao copiar contexto de IA para a área de transferência.', 4000);
    }
  }

  function flushAllEditors() {
    if (editorRef && typeof editorRef.flushPendingChange === 'function') {
      editorRef.flushPendingChange();
    }
    if (secondaryEditorRef && typeof secondaryEditorRef.flushPendingChange === 'function') {
      secondaryEditorRef.flushPendingChange();
    }
  }

  /** Abas de todos os projetos abertos, uma vez cada, com as do projeto ativo primeiro. */
  function allOpenTabs(): TabItem[] {
    const byId = new Map<string, TabItem>();
    for (const t of [...tabs, ...$openProjectsStore.flatMap((p) => p.tabs || [])]) {
      if (!byId.has(t.id)) byId.set(t.id, t);
    }
    return [...byId.values()];
  }

  function findTabById(tabId: string): TabItem | null {
    return allOpenTabs().find((t) => t.id === tabId) || null;
  }

  /** Grava as edições pendentes, inclusive as digitadas durante a gravação. Falso se alguma falhou. */
  async function commitPendingEdits(getTargets: () => TabItem[] = () => tabs): Promise<boolean> {
    for (;;) {
      flushAllEditors();
      const pending = getTargets().filter((t) => t.isDirty && t.path && !t.isImage && findTabById(t.id));
      if (pending.length === 0) return true;
      let allSaved = true;
      for (const dt of pending) {
        allSaved = (await saveTab(dt)) && allSaved;
      }
      if (!allSaved) return false;
    }
  }

  /** Grava antes de fechar. O que não pôde ser gravado só é descartado com a confirmação do usuário. */
  async function canClose(getTargets: () => TabItem[]): Promise<boolean> {
    let error = 'o texto não pôde ser lido do editor';
    try {
      if (await commitPendingEdits(getTargets)) return true;
      error = lastSaveError;
    } catch (err) {
      console.error('Erro ao gravar antes de fechar:', err);
    }
    const unsaved = getTargets().filter((t) => t.isDirty);
    // O usuário adiou a escolha entre as duas versões: fechar também espera
    if (unsaved.some((t) => t.conflict)) return false;
    return confirmDiscard(unsaved.map((t) => t.title), error);
  }

  /** Executa a operação no disco com as gravações dessas abas em espera. */
  async function holdTabWrites<T>(held: TabItem[], operation: () => Promise<T>): Promise<T> {
    while (held.some((t) => tabWrites.has(t.id))) {
      await Promise.all(held.map((t) => tabWrites.get(t.id)));
    }
    const running = operation();
    const gate = running.then(() => true, () => true);
    held.forEach((t) => tabWrites.set(t.id, gate));
    try {
      return await running;
    } finally {
      for (const t of held) {
        if (tabWrites.get(t.id) === gate) tabWrites.delete(t.id);
      }
    }
  }

  /** Renomeia ou move no disco, com as abas do item gravadas antes e apontadas para o caminho novo depois. */
  async function relocateEntry(oldPath: string, operation: () => Promise<string>): Promise<string> {
    const affected = () => tabsUnder(allOpenTabs(), oldPath);
    if (!(await commitPendingEdits(affected))) {
      throw new Error(`Há edições que não foram gravadas, e nada foi alterado. ${lastSaveError}`);
    }
    return holdTabWrites(affected(), async () => {
      const newPath = await operation();
      remapTabPaths(allOpenTabs(), oldPath, newPath);
      tabs = [...tabs];
      return newPath;
    });
  }

  /** Sair de um documento não repete a pergunta de um conflito que o usuário adiou. */
  function commitBeforeLeaving(): Promise<boolean> {
    return commitPendingEdits(() => tabs.filter((t) => !t.conflict));
  }

  // Gravações de uma mesma aba correm uma por vez, para a mais nova ser sempre a última
  const tabWrites = new Map<string, Promise<boolean>>();
  let lastSaveError = '';

  async function saveTab(targetTab: TabItem | null | undefined, overwriteDisk = false): Promise<boolean> {
    if (!targetTab || targetTab.isImage) return true;
    if (targetTab.conflict && !overwriteDisk) return resolveConflict(targetTab.id);
    const previous = tabWrites.get(targetTab.id);
    // Uma aba que deixou de existir, por exclusão do arquivo ou descarte, não volta ao disco
    const writeIfOpen = () => (findTabById(targetTab.id) ? writeTab(targetTab, overwriteDisk) : Promise.resolve(true));
    const write = previous ? previous.then(writeIfOpen) : writeIfOpen();
    tabWrites.set(targetTab.id, write);
    const saved = await write;
    if (tabWrites.get(targetTab.id) === write) tabWrites.delete(targetTab.id);
    if (!saved && targetTab.conflict) return resolveConflict(targetTab.id);
    return saved;
  }

  async function writeTab(targetTab: TabItem, overwriteDisk: boolean): Promise<boolean> {
    if (!currentFolderPath) {
      notifyUser('Selecione uma pasta para salvar arquivos.', 4000);
      return false;
    }
    if (!targetTab.path && currentFolderPath) {
      const sep = currentFolderPath.includes('/') ? '/' : '\\';
      targetTab.path = `${currentFolderPath}${sep}${targetTab.title}`;
    }
    if (!targetTab.path) return false;

    // Propaga digitação ainda debounced antes de ler o conteúdo
    flushAllEditors();

    // Cancela timeout pendente dessa aba se existir
    clearTabAutoSave(targetTab.id);

    try {
      const savedContent = targetTab.content;
      let contentToSave = savedContent;
      if (targetTab.isMarkdown && targetTab.frontmatter) {
        contentToSave = attachFrontmatter(savedContent, targetTab.frontmatter);
      }
      const expected = overwriteDisk ? undefined : targetTab.diskContent;
      await fsService.writeTextFile(targetTab.path, contentToSave, { expected });
      targetTab.diskContent = contentToSave;
      targetTab.conflict = false;
      if (targetTab.content === savedContent) {
        targetTab.isDirty = false;
        tabs = [...tabs];
      }

      if (currentFolderPath) {
        diffAuditStore.refreshStatus(currentFolderPath);
      }
      return true;
    } catch (err) {
      if (isChangedOnDiskError(err)) {
        targetTab.conflict = true;
        return false;
      }
      console.error('Erro ao salvar aba:', err);
      lastSaveError = String(err);
      notifyUser(`Erro ao salvar "${targetTab.title}": ${String(err)}`, 5000);
      return false;
    }
  }

  /** Traz para a aba o que mudou no disco. Falso quando o arquivo não pode ser lido. */
  async function refreshTabFromDisk(tabId: string): Promise<boolean> {
    for (;;) {
      const tab = findTabById(tabId);
      if (!tab || !tab.path || tab.isImage) return true;
      await tabWrites.get(tabId);
      const { path, diskContent: knownContent } = tab;
      let diskContent: string;
      try {
        diskContent = await fsService.readTextFile(path);
      } catch (err) {
        console.warn('Erro ao reler arquivo do disco:', err);
        return false;
      }
      flushAllEditors();
      const targetTab = findTabById(tabId);
      if (!targetTab) return true;
      // Uma gravação nossa durante a leitura deixa o texto lido velho: lê de novo
      if (targetTab.path !== path || targetTab.diskContent !== knownContent || tabWrites.has(tabId)) continue;
      if (diskContent === knownContent) {
        if (targetTab.conflict) {
          // O disco voltou ao texto conhecido: não há mais o que decidir
          targetTab.conflict = false;
          await saveTab(targetTab);
        }
        return true;
      }

      if (targetTab.isDirty) {
        if (diskContent !== targetTab.content) targetTab.conflict = true;
        // Sem conflito, o disco já tem este texto e a gravação só confirma isso
        await saveTab(targetTab);
        return true;
      }
      showDiskContent(targetTab, diskContent);
      notifyUser(`Arquivo "${targetTab.title}" sincronizado com alteração externa.`, 4000);
      return true;
    }
  }

  /** Remove abas cujo arquivo deixou de existir, sem gravar o que estava nelas. */
  function discardTabs(discarded: TabItem[]) {
    const ids = new Set(discarded.map((t) => t.id));
    ids.forEach(clearTabAutoSave);
    tabs = tabs.filter((t) => !ids.has(t.id));
    for (const p of $openProjectsStore) p.tabs = (p.tabs || []).filter((t) => !ids.has(t.id));
    if (activeTabId && ids.has(activeTabId)) {
      activeTabId = tabs[tabs.length - 1]?.id || null;
    }
  }

  async function handleRollbackSuccess(relPath: string) {
    await refreshFileTree();
    for (const t of [...tabs]) {
      const readable = await refreshTabFromDisk(t.id);
      if (!readable && toRelativeGitPath(t.path, currentFolderPath) === relPath) discardTabs([t]);
    }
    notifyUser('Arquivo revertido com sucesso (Rollback).', 3000);
  }

  async function saveCurrentFile() {
    await saveTab(activeTab);
  }

  const conflictQuestions = new Map<string, Promise<boolean>>();

  /** Pergunta qual versão fica. Falso enquanto o usuário não decide ou a escolha não se completa. */
  function resolveConflict(tabId: string): Promise<boolean> {
    let question = conflictQuestions.get(tabId);
    if (!question) {
      question = askAndApplyConflict(tabId).finally(() => conflictQuestions.delete(tabId));
      conflictQuestions.set(tabId, question);
    }
    return question;
  }

  async function askAndApplyConflict(tabId: string): Promise<boolean> {
    const choice = await askConflict(findTabById(tabId)?.title ?? '');
    const targetTab = findTabById(tabId);
    if (!targetTab) return true;
    if (choice === 'mine') return saveTab(targetTab, true);
    if (choice === 'disk') {
      try {
        const diskContent = await fsService.readTextFile(targetTab.path);
        flushAllEditors();
        clearTabAutoSave(tabId);
        showDiskContent(targetTab, diskContent);
        return true;
      } catch (err) {
        notifyUser(`Erro ao carregar "${targetTab.title}": ${String(err)}`, 5000);
      }
    }
    return false;
  }

  function showDiskContent(targetTab: TabItem, diskContent: string) {
    const parsed = targetTab.isMarkdown
      ? extractFrontmatter(diskContent)
      : { frontmatter: null, body: diskContent };
    targetTab.content = parsed.body;
    targetTab.frontmatter = parsed.frontmatter;
    targetTab.diskContent = diskContent;
    targetTab.isDirty = false;
    targetTab.conflict = false;
    tabs = [...tabs];
  }

  function updateTabContent(documentId: string, newMarkdown: string) {
    const targetTab = findTabById(documentId);
    if (!targetTab) return;
    if (targetTab.content !== newMarkdown) {
      targetTab.content = newMarkdown;

      // Auto-save inteligente isolado por aba quando há uma pasta aberta
      if (currentFolderPath) {
        const wasDirty = targetTab.isDirty;
        targetTab.isDirty = true;
        if (!wasDirty) {
          tabs = [...tabs];
        }
        // O mesmo documento no outro painel precisa receber o texto
        if (sameDocInBothPanes) {
          tabs = tabs;
        }

        const tabId = targetTab.id;
        scheduleTabAutoSave(tabId, () => {
          const t = findTabById(tabId);
          if (t && t.isDirty && !t.conflict) {
            saveTab(t);
          }
        }, 1000);
      }
    }
  }

  function handleEditorContentChange(newMarkdown: string, documentId: string) {
    updateTabContent(documentId, newMarkdown);
  }

  function handleSecondaryEditorContentChange(newMarkdown: string, documentId: string) {
    updateTabContent(documentId, newMarkdown);
  }

  async function handleSelectSecondaryTab(tabId: string) {
    await commitBeforeLeaving();
    secondaryTabId = tabId;
  }

  function toggleSplitView() {
    splitActive = !splitActive;
    if (splitActive) {
      if (!secondaryTabId) {
        const candidate = tabs.find((t) => t.id !== activeTabId);
        secondaryTabId = candidate ? candidate.id : activeTabId;
      }
    } else {
      focusedPane = 'primary';
      secondaryEditorView = null;
    }
  }

  function startResizeSplit(e: MouseEvent) {
    isResizingSplit = true;
    document.body.style.userSelect = 'none';
    const startX = e.clientX;
    const startY = e.clientY;
    const startRatio = splitRatio;

    function onMouseMove(ev: MouseEvent) {
      if (!isResizingSplit || !editorPaneEl) return;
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
      flushAllEditors();
      clearTabAutoSave(tabId);
      // Flush imediato de alterações não salvas antes de fechar a aba
      if (tabToClose.isDirty && currentFolderPath) {
        if (!(await canClose(() => [tabToClose]))) return;
      }
    }

    tabs = tabs.filter((t) => t.id !== tabId);
    if (activeTabId === tabId) {
      activeTabId = tabs[tabs.length - 1]?.id || null;
    }
  }

  async function handleSelectTab(targetId: string) {
    if (targetId === activeTabId) return;
    // Propaga digitação ainda debounced antes do dirty-check
    flushAllEditors();
    // Flush atômico da aba atual antes de alternar se houver alterações
    if (activeTab && activeTab.isDirty && !activeTab.conflict && currentFolderPath) {
      await saveTab(activeTab);
    }
    activeTabId = targetId;
  }

  async function handleOpenTerminalInFolder(folderPath: string) {
    terminalOpen = true;
    if (terminalPanelRef && typeof terminalPanelRef.createTerminalSession === 'function') {
      const folderName = folderPath.split(/[/\\]/).pop() || 'Terminal';
      await terminalPanelRef.createTerminalSession('powershell.exe', folderPath, folderName);
    } else {
      pendingTerminalFolder = folderPath;
    }
  }

  async function handleDuplicateEntry(path: string) {
    try {
      const duplicatedPath = await fsService.duplicateEntry(path);
      await refreshFileTree();
      const fileName = duplicatedPath.split(/[/\\]/).pop() || 'arquivo_copia.md';
      await openFile(duplicatedPath, fileName);
      notifyUser(`Arquivo duplicado: "${fileName}".`, 3500);
    } catch (err) {
      await openAlertModalStore({ title: 'Erro ao Duplicar Arquivo', message: String(err), iconType: 'warning' });
    }
  }

  async function handleMoveEntry(sourcePath: string, targetFolderPath: string) {
    if (sourcePath === targetFolderPath) return;
    try {
      await relocateEntry(sourcePath, () => fsService.moveEntry(sourcePath, targetFolderPath));
      await refreshFileTree();
      notifyUser('Item movido com sucesso.', 3000);
    } catch (err) {
      await openAlertModalStore({ title: 'Erro ao Mover Item', message: String(err), iconType: 'warning' });
    }
  }

  function handleInsertContentToEditor(text: string, isRichMarkdown: boolean = true) {
    if (!text) return;
    if (!activeTab || !activeEditorView) {
      notifyUser('Nenhum documento aberto no editor para inserir o texto.', 4000);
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
    notifyUser('Conteúdo inserido com formatação no documento.', 3000);
  }

  function handleInsertTerminalText(text: string) {
    handleInsertContentToEditor(text, false);
  }

  async function handleCopyAsHtml() {
    if (!activeEditorView) return;
    const html = serializeDocToHtml(activeEditorView.state.doc);
    const plainText = activeTab?.content || activeEditorView.state.doc.textContent;
    const copyOk = await copyFormattedHtml(html, plainText);
    notifyUser(
      copyOk
        ? 'Documento copiado como HTML formatado para a área de transferência.'
        : 'Falha ao copiar para a área de transferência.',
      3500
    );
  }

  function handleFormatDocument() {
    if (!activeTab) return;
    const res = formatDocument(activeTab.content, activeTab.title);
    if (!res.success) {
      notifyUser(res.error || 'Erro ao formatar arquivo.', 4000);
      return;
    }
    if (res.formattedText !== undefined && res.formattedText !== activeTab.content) {
      activeTab.content = res.formattedText;
      activeTab.isDirty = true;
      tabs = [...tabs];
      if (editorRef && typeof editorRef.setEditorContent === 'function') {
        editorRef.setEditorContent(res.formattedText);
      }
      notifyUser(`Arquivo formatado com sucesso! (${activeTab.title})`, 2500);
    } else {
      notifyUser('Arquivo já está perfeitamente formatado.', 2000);
    }
  }

  // Sem documento e view, como no seletor de imagem da barra, vale o painel focado
  async function handlePasteImage(
    base64Data: string,
    documentId = (focusedPane === 'secondary' && splitActive ? secondaryTabId : activeTabId) ?? '',
    view = focusedEditorView
  ) {
    if (!currentFolderPath) {
      notifyUser('Selecione uma pasta antes de colar imagens.', 4000);
      return;
    }
    const path = findTabById(documentId)?.path;
    if (!path) return;
    const baseDir = parentDirOf(path, currentFolderPath);
    const filename = `img_${Date.now()}.png`;

    try {
      const relPath: string = await fsService.saveImageAsset(baseDir, filename, base64Data);

      if (view && !view.isDestroyed) {
        const { schema, tr } = view.state;
        const imageNode = schema.nodes.image.create({
          src: relPath,
          alt: filename,
          title: filename
        });
        view.dispatch(tr.replaceSelectionWith(imageNode));
        notifyUser(`Imagem salva em ${relPath}`, 4000);
      }
    } catch (err) {
      console.error('Erro ao salvar imagem colada:', err);
    }
  }

  async function handleInsertImageFromPicker() {
    try {
      const selected = await open({
        multiple: false,
        filters: [
          {
            name: 'Imagens',
            extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp']
          }
        ]
      });
      if (!selected || typeof selected !== 'string') return;
      const base64Data = await fsService.readFileBase64(selected);
      await handlePasteImage(base64Data);
    } catch (err) {
      console.error('Erro ao inserir imagem:', err);
      notifyUser(`Erro ao inserir imagem: ${String(err)}`, 4000);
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
    const now = Date.now();
    if (currentFolderPath && now - lastFocusGitCheck > 1500) {
      lastFocusGitCheck = now;
      diffAuditStore.refreshStatus(currentFolderPath);
    }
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
      projects={$openProjectsStore}
      activeProjectId={$activeProjectIdStore}
      recentProjects={$recentProjectsStore}
      {sidebarOpen}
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
        onQuickOpen={() => (quickOpenVisible = true)}
        onGlobalSearch={() => (globalSearchVisible = true)}
        onOpenTemplates={() => (templateModalOpen = true)}
        gitStatusMap={$gitStatusMap}
        onOpenAuditDiff={() => (auditModalOpen = true)}
        onOpenFileDiff={(relPath) => {
          diffAuditStore.selectFile(relPath);
          auditModalOpen = true;
        }}
      />
    {/if}

    <main class="center-stage">
      <!-- Barra Superior Estilo Word (estritamente sobre o documento) -->
      <TopBar
        editorView={focusedEditorView}
        {themeSettingsOpen}
        hasFolder={!!currentFolderPath}
        onSave={saveCurrentFile}
        onPrint={() => window.print()}
        onCopyHtml={handleCopyAsHtml}
        onFormatDocument={handleFormatDocument}
        onInsertImage={handleInsertImageFromPicker}
        onToggleThemeSettings={() => {
          themeSettingsOpen = !themeSettingsOpen;
        }}
        {splitActive}
        onToggleSplit={toggleSplitView}
        {zenMode}
        onToggleZenMode={toggleZenMode}
        {typewriterMode}
        onToggleTypewriterMode={toggleTypewriterMode}
        {focusMode}
        onToggleFocusMode={toggleFocusMode}
      />

      <FindReplaceBar
        bind:visible={findReplaceOpen}
        bind:showReplace={findReplaceShowReplace}
        editorView={focusedEditorView}
        onClose={() => (findReplaceOpen = false)}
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
          bind:this={editorPaneEl}
          class:hidden={terminalOpen && (terminalMaximized || !activeTab)}
          class:split-active={splitActive}
          class:split-vertical={splitOrientation === 'vertical'}
          class:split-horizontal={splitOrientation === 'horizontal'}
        >
          <!-- Painel Primário -->
          <div
            class="pane-container primary-pane"
            role="region"
            aria-label="Painel Primário"
            on:focusin={() => (focusedPane = 'primary')}
            on:pointerdown={() => (focusedPane = 'primary')}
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
                    documentId={activeTab.id}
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
                    documentId={activeTab.id}
                    content={activeTab.content}
                    isMarkdown={activeTab.isMarkdown}
                    {typewriterMode}
                    {focusMode}
                    onChange={handleEditorContentChange}
                    flushOnBlur={sameDocInBothPanes}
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
              role="region"
              aria-label="Painel Secundário"
              on:focusin={() => (focusedPane = 'secondary')}
              on:pointerdown={() => (focusedPane = 'secondary')}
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
                      handleSelectSecondaryTab((e.target as HTMLSelectElement).value);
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
                    on:click={() => {
                      splitActive = false;
                      focusedPane = 'primary';
                      secondaryEditorView = null;
                    }}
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
                      documentId={secondaryTab.id}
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
                      bind:this={secondaryEditorRef}
                      documentId={secondaryTab.id}
                      content={secondaryTab.content}
                      isMarkdown={secondaryTab.isMarkdown}
                      {typewriterMode}
                      {focusMode}
                      onChange={handleSecondaryEditorContentChange}
                      flushOnBlur={sameDocInBothPanes}
                      onHeadingsChange={() => {}}
                      onStatsChange={() => {}}
                      onEditorReady={(view) => (secondaryEditorView = view)}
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
        <!-- Chunk sob demanda: xterm fora do entry; após carregar, permanece montado -->
        {#if terminalRequested}
        {#await loadTerminalPanel() then { default: TerminalPanel }}
          <TerminalPanel
            bind:this={terminalPanelRef}
            projectId={$activeProjectIdStore || 'default'}
            visible={terminalOpen}
            {currentFolderPath}
            bind:pendingFolder={pendingTerminalFolder}
            hasActiveFile={!!activeTab}
            bind:orientation={terminalOrientation}
            bind:isMaximized={terminalMaximized}
            onInsertText={handleInsertTerminalText}
            onTerminalStatusChange={(st) => {
              terminalSessionStatus = st;
              const now = Date.now();
              if (currentFolderPath && now - lastFocusGitCheck > 1500) {
                lastFocusGitCheck = now;
                diffAuditStore.refreshStatus(currentFolderPath);
              }
            }}
            onClose={() => (terminalOpen = false)}
          />
        {:catch}
          <!-- loadTerminalPanel já avisou e fechou o terminal -->
        {/await}
        {/if}
      </div>
    </main>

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
    notification={statusNotification}
    onToggleTerminal={() => (terminalOpen = !terminalOpen)}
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
    onBeforeRollback={() => commitPendingEdits()}
    onRollbackSuccess={handleRollbackSuccess}
  />

  <!-- Modal Nativo e Personalizado do Veu MD (Prompt, Confirm e Alert) -->
  <VeuModal
    visible={$modalStore.visible}
    type={$modalStore.type}
    title={$modalStore.title}
    message={$modalStore.message}
    defaultValue={$modalStore.defaultValue}
    placeholder={$modalStore.placeholder}
    confirmText={$modalStore.confirmText}
    alternateText={$modalStore.alternateText}
    cancelText={$modalStore.cancelText}
    danger={$modalStore.danger}
    iconType={$modalStore.iconType}
    onConfirm={handleModalConfirm}
    onAlternate={alternateActiveModal}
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

