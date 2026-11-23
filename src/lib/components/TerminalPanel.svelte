<script lang="ts">
  import { onMount, onDestroy, tick } from 'svelte';
  import { Terminal } from '@xterm/xterm';
  import { FitAddon } from '@xterm/addon-fit';
  import { WebglAddon } from '@xterm/addon-webgl';
  import { CanvasAddon } from '@xterm/addon-canvas';
  import { WebLinksAddon } from '@xterm/addon-web-links';
  import { Unicode11Addon } from '@xterm/addon-unicode11';
  import '@xterm/xterm/css/xterm.css';
  import {
    Plus,
    X,
    TerminalSquare,
    Minimize2,
    Maximize2,
    Columns,
    Rows,
    Copy,
    Check,
    Eraser,
    CornerDownLeft,
    FlaskConical,
    BotMessageSquare,
    Sparkles,
    FileCode2,
    Play,
    Shield,
    Lock
  } from "lucide-svelte";
  import { invoke } from "@tauri-apps/api/core";
  import { listen, type UnlistenFn } from "@tauri-apps/api/event";
  import { subscribeTheme, getTheme } from "../theme/themeStore";
  import { getCamaleaoXtermTheme } from "../theme/terminalTheme";
  import { taskLockStore, type LockedTask } from "../stores/taskLockStore";
  import type { ThemeConfig } from "../types";
  import TerminalVeuPanel from "./TerminalVeuPanel.svelte";
  import TerminalDecisionCard from "./TerminalDecisionCard.svelte";
  import AiLaunchModal from "./AiLaunchModal.svelte";
  import {
    parseTerminalDecisionPrompt,
    type ParsedDecisionPrompt,
  } from "../utils/adrAndChecklist";
  import {
    resolveFooterActionsState,
    detectPromptIdle,
    type AiCliId,
  } from "../utils/terminalContext";
  import {
    spawnTerminalIpc,
    writeTerminalIpc,
    resizeTerminalIpc,
    killTerminalIpc,
  } from "../stores/terminalStore";
  import { registerMonitorWriter } from "../stores/aiChatStore";

  export let projectId: string = "default";
  export let onSubmitDecision:
    | ((payload: { choice: string; rationale: string; question: string }) => void)
    | undefined = undefined;

  let pendingDecisionsBySession: Record<string, ParsedDecisionPrompt | null> = {};
  let outputTailBySession: Record<string, string> = {};
  let runningBySession: Record<string, boolean> = {};
  let pendingAiLaunchId: AiCliId | null = null;

  $: activeTail = activeTermId ? outputTailBySession[activeTermId] || "" : "";
  $: activeHasPendingDecision = activeTermId
    ? Boolean(pendingDecisionsBySession[activeTermId])
    : false;
  $: activeIsRunning = activeTermId ? Boolean(runningBySession[activeTermId]) : false;
  $: footerState = resolveFooterActionsState({
    hasPendingDecision: activeHasPendingDecision,
    stdoutTail: activeTail,
    isCommandRunning: activeIsRunning,
  });

  function handleApprovePrompt() {
    const tab = getActiveTab();
    if (!tab) return;
    const sessionId = tab.id;
    writeTerminalIpc(sessionId, "y\r");
    pendingDecisionsBySession = { ...pendingDecisionsBySession, [sessionId]: null };
    outputTailBySession[sessionId] = "";
    tab.termInstance?.focus();
  }

  function handleAbortCommand() {
    const tab = getActiveTab();
    if (!tab) return;
    const sessionId = tab.id;
    writeTerminalIpc(sessionId, "\x03");
    runningBySession = { ...runningBySession, [sessionId]: false };
    tab.termInstance?.focus();
  }

  async function handleConfirmAiLaunch(command: string) {
    pendingAiLaunchId = null;
    await injectToActiveTerminal(command + "\r");
    const tab = getActiveTab();
    if (tab) {
      runningBySession = { ...runningBySession, [tab.id]: true };
    }
  }

  function handleDecisionSubmit(payload: {
    choice: string;
    rationale: string;
    question: string;
  }) {
    const tab = getActiveTab();
    if (!tab) return;
    const sessionId = tab.id;
    writeTerminalIpc(sessionId, payload.choice + '\r');
    pendingDecisionsBySession = { ...pendingDecisionsBySession, [sessionId]: null };
    outputTailBySession[sessionId] = '';
    if (onSubmitDecision) {
      onSubmitDecision(payload);
    }
  }

  function handleDecisionDismiss() {
    const tab = getActiveTab();
    if (!tab) return;
    const sessionId = tab.id;
    pendingDecisionsBySession = { ...pendingDecisionsBySession, [sessionId]: null };
    outputTailBySession[sessionId] = '';
  }
  export let visible: boolean = false;
  export let currentFolderPath: string = "";
  export let hasActiveFile: boolean = true;
  export let activeDocumentPath: string = "";
  export let constitutionFilePath: string = "";
  export let orientation: "horizontal" | "vertical" = "horizontal";
  export let isMaximized: boolean = false;
  export let onClose: () => void;
  export let onInsertText: ((text: string) => void) | undefined = undefined;
  export let onOpenAiAssistant: ((command?: string) => void) | undefined =
    undefined;
  export let onTerminalStatusChange:
    | ((status: {
        hasActiveSession: boolean;
        sessionTitle: string;
        attentionNeeded: boolean;
      }) => void)
    | undefined = undefined;

  interface TermTab {
    id: string;
    projectId: string;
    title: string;
    shell: string;
    isAiMonitor?: boolean;
    termInstance?: Terminal;
    fitAddon?: FitAddon;
    webglAddon?: WebglAddon;
    canvasAddon?: CanvasAddon;
    webLinksAddon?: WebLinksAddon;
    unicode11Addon?: Unicode11Addon;
    unlisten?: UnlistenFn;
  }

  // Mecanismo ativo do terminal: 'xterm' ou 'veu' (VeuLab) - Padrão xterm
  let terminalEngine: 'xterm' | 'veu' = 'xterm';
  let veuRef: any = null;

  // Todas as sessões ativas xterm indexadas por projeto
  let allTabs: TermTab[] = [];
  let projectActiveTermId: Record<string, string> = {};

  $: effectiveProjectId = projectId || "default";
  $: currentTabs = allTabs.filter((t) => t.projectId === effectiveProjectId);
  $: activeTermId =
    projectActiveTermId[effectiveProjectId] || currentTabs[0]?.id || "";

  let terminalContainers: Record<string, HTMLDivElement> = {};

  function registerContainer(node: HTMLDivElement, termId: string) {
    terminalContainers[termId] = node;
    terminalContainers = { ...terminalContainers };
    return {
      update(newId: string) {
        if (newId !== termId) {
          delete terminalContainers[termId];
          termId = newId;
          terminalContainers[termId] = node;
          terminalContainers = { ...terminalContainers };
        }
      },
      destroy() {
        delete terminalContainers[termId];
        terminalContainers = { ...terminalContainers };
      },
    };
  }
  let terminalContentEl: HTMLDivElement | null = null;
  let resizeObserver: ResizeObserver | null = null;
  let unsubscribeTheme: (() => void) | null = null;
  let currentThemeConfig: ThemeConfig = getTheme();

  let panelHeight = 260;
  let panelWidth = 480;
  let isResizing = false;

  let copiedFeedback = false;
  let insertedFeedback = false;
  let copyTimeout: any = null;
  let insertTimeout: any = null;

  export async function runCommandInTerminal(
    command: string,
    customTitle?: string,
  ) {
    if (
      terminalEngine === "veu" &&
      veuRef &&
      typeof veuRef.runCommandInNewTab === "function"
    ) {
      await veuRef.runCommandInNewTab(command, customTitle);
    } else {
      let tab = getActiveTab();
      if (!tab) {
        await createTerminalSession(
          "powershell.exe",
          currentFolderPath,
          customTitle,
        );
        tab = getActiveTab();
      } else if (customTitle && tab.title !== customTitle) {
        tab.title = customTitle;
        allTabs = [...allTabs];
      }
      if (tab) {
        writeTerminalIpc(tab.id, `${command}\r\n`).catch(() => {});
      }
    }
  }

  export async function openAiMonitorTab(cliTool: string = "agy"): Promise<string> {
    const pId = effectiveProjectId;
    const existing = allTabs.find((t) => t.projectId === pId && t.isAiMonitor);
    if (existing) {
      projectActiveTermId[pId] = existing.id;
      projectActiveTermId = { ...projectActiveTermId };
      existing.termInstance?.focus();
      return existing.id;
    }

    const id = `term-${pId}-monitor-${Date.now()}`;
    const newTab: TermTab = {
      id,
      projectId: pId,
      title: `Monitor IA (${cliTool})`,
      shell: "monitor",
      isAiMonitor: true,
    };

    allTabs = [...allTabs, newTab];
    projectActiveTermId[pId] = id;
    projectActiveTermId = { ...projectActiveTermId };

    await tick();
    let container = terminalContainers[id];
    let retries = 0;
    while ((!container || container.clientWidth === 0 || container.clientHeight === 0) && retries < 40) {
      await new Promise((r) => setTimeout(r, 25));
      container = terminalContainers[id];
      if (!container && terminalContentEl) {
        const found = terminalContentEl.querySelector(`[data-term-id="${id}"]`) as HTMLDivElement | null;
        if (found) {
          container = found;
          terminalContainers[id] = found;
        }
      }
      retries++;
    }

    if (!container) return id;

    const termTheme = getXtermTheme(currentThemeConfig || getTheme());
    const term = new Terminal({
      fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
      fontSize: 13,
      lineHeight: 1.25,
      cursorBlink: true,
      cursorStyle: "block",
      theme: termTheme,
      allowProposedApi: true,
      convertEol: true,
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(container);
    fitAddon.fit();

    newTab.termInstance = term;
    newTab.fitAddon = fitAddon;

    term.writeln("\x1b[1;35m============================================================\x1b[0m");
    term.writeln(`\x1b[1;35m  Veu MD — Monitor de Execução do Chat IA (${cliTool})\x1b[0m`);
    term.writeln("\x1b[90m  Acompanhamento contínuo de prompts, tools e saídas do Antigravity CLI\x1b[0m");
    term.writeln("\x1b[1;35m============================================================\x1b[0m\r\n");

    return id;
  }

  export function writeToAiMonitor(text: string) {
    const pId = effectiveProjectId;
    const monitorTab = allTabs.find((t) => t.projectId === pId && t.isAiMonitor);
    if (monitorTab && monitorTab.termInstance) {
      monitorTab.termInstance.write(text.replace(/\r?\n/g, "\r\n"));
    }
  }

  export async function openStandAloneCliTerminal(cliTool: string = "agy") {
    await createTerminalSession(
      "powershell.exe",
      currentFolderPath,
      `${cliTool.toUpperCase()} CLI`,
    );
    const tab = getActiveTab();
    if (tab) {
      setTimeout(() => {
        writeTerminalIpc(tab.id, `${cliTool}\r\n`).catch(() => {});
      }, 350);
    }
  }

  function switchEngine(engine: "xterm" | "veu") {
    terminalEngine = engine;
    localStorage.setItem("veu_terminal_engine", engine);
    if (engine === "xterm") {
      setTimeout(() => fitAll(), 60);
    }
  }

  function getActiveTab(): TermTab | undefined {
    return currentTabs.find((t) => t.id === activeTermId);
  }

  function getTerminalSelectionOrBuffer(tab?: TermTab): string {
    const t = tab || getActiveTab();
    if (!t || !t.termInstance) return "";

    if (t.termInstance.hasSelection()) {
      return t.termInstance.getSelection();
    }

    const buffer = t.termInstance.buffer.active;
    const lines: string[] = [];
    const startLine = Math.max(0, buffer.length - 30);
    for (let i = startLine; i < buffer.length; i++) {
      const line = buffer.getLine(i);
      if (line) {
        const text = line.translateToString(true);
        if (text.trim().length > 0) {
          lines.push(text);
        }
      }
    }
    return lines.join("\n");
  }

  async function handleCopySelection() {
    const text = getTerminalSelectionOrBuffer();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      copiedFeedback = true;
      if (copyTimeout) clearTimeout(copyTimeout);
      copyTimeout = setTimeout(() => {
        copiedFeedback = false;
      }, 1500);
    } catch {
      // fallback
    }
  }

  function handleInsertToEditor() {
    const text = getTerminalSelectionOrBuffer();
    if (!text || !onInsertText) return;
    onInsertText(text);
    insertedFeedback = true;
    if (insertTimeout) clearTimeout(insertTimeout);
    insertTimeout = setTimeout(() => {
      insertedFeedback = false;
    }, 1500);
  }

  function handleClearTerminal() {
    const tab = getActiveTab();
    if (!tab || !tab.termInstance) return;
    tab.termInstance.clear();
    outputTailBySession[tab.id] = "";
    pendingDecisionsBySession = { ...pendingDecisionsBySession, [tab.id]: null };
    runningBySession = { ...runningBySession, [tab.id]: false };
    writeTerminalIpc(tab.id, "\x0c").catch(() => {});
  }

  function handleSendToAi() {
    const text = getTerminalSelectionOrBuffer();
    if (onOpenAiAssistant) {
      onOpenAiAssistant(text);
    }
  }

  // Monitora alterações na presença de arquivo aberto
  let prevHasActiveFile = hasActiveFile;
  $: if (prevHasActiveFile !== hasActiveFile) {
    if (!hasActiveFile) {
      isMaximized = true;
    } else {
      isMaximized = false;
    }
    prevHasActiveFile = hasActiveFile;
    if (terminalEngine === "xterm") {
      fitAll();
    }
  }

  function getXtermTheme(theme: ThemeConfig) {
    return getCamaleaoXtermTheme(theme);
  }

  let attentionSessionIds: Set<string> = new Set();

  function updateStatusNotify() {
    if (onTerminalStatusChange) {
      const activeTab = getActiveTab();
      onTerminalStatusChange({
        hasActiveSession: currentTabs.length > 0,
        sessionTitle: activeTab?.title || (currentTabs.length > 0 ? "Terminal" : ""),
        attentionNeeded: attentionSessionIds.size > 0,
      });
    }
  }

  $: if (visible) {
    if (attentionSessionIds.size > 0) {
      attentionSessionIds.clear();
      attentionSessionIds = new Set(attentionSessionIds);
      updateStatusNotify();
    }
  }

  $: currentTabs, activeTermId, updateStatusNotify();

  export function injectToActiveTerminal(text: string) {
    const tab = getActiveTab();
    if (!tab) return;
    writeTerminalIpc(tab.id, text).catch(console.error);
    if (tab.termInstance) {
      tab.termInstance.focus();
    }
  }

  function handleInjectActiveSpec() {
    if (!activeDocumentPath) return;
    let rel = activeDocumentPath;
    if (currentFolderPath && activeDocumentPath.startsWith(currentFolderPath)) {
      rel = activeDocumentPath.slice(currentFolderPath.length).replace(/^[/\\]+/, "");
    }
    rel = rel.replace(/\\/g, "/");
    injectToActiveTerminal(`@${rel} `);
  }

  let activeLockedTask: LockedTask | null = null;
  taskLockStore.subscribe((task) => {
    activeLockedTask = task;
  });

  function handleInjectLockedTask() {
    if (!activeLockedTask) return;
    const prompt = taskLockStore.buildScopedPrompt(activeLockedTask);
    injectToActiveTerminal(prompt);
  }

  function syncTerminalVisuals(tab: TermTab) {
    if (!tab.termInstance) return;
    const termTheme = getXtermTheme(currentThemeConfig || getTheme());
    tab.termInstance.options.theme = termTheme;
    tab.termInstance.options.cursorBlink = true;
    tab.termInstance.options.cursorStyle = "block";
    tab.termInstance.options.cursorInactiveStyle = "block";
    if (tab.webglAddon) {
      try {
        tab.webglAddon.clearTextureAtlas();
      } catch {}
    }
    if (tab.termInstance.rows > 0) {
      tab.termInstance.refresh(0, tab.termInstance.rows - 1);
    }
  }

  function applyThemeToTerminals(theme: ThemeConfig) {
    currentThemeConfig = theme;
    allTabs.forEach((t) => {
      syncTerminalVisuals(t);
    });
  }

  function fitAll() {
    requestAnimationFrame(() => {
      currentTabs.forEach((t) => {
        if (t.fitAddon && t.termInstance) {
          const container = terminalContainers[t.id];
          const isTabActive = t.id === activeTermId;
          if (
            container &&
            isTabActive &&
            container.clientWidth > 0 &&
            container.clientHeight > 0
          ) {
            try {
              t.fitAddon.fit();
              if (t.termInstance.cols > 0 && t.termInstance.rows > 0) {
                resizeTerminalIpc(
                  t.id,
                  t.termInstance.cols,
                  t.termInstance.rows,
                ).catch(() => {});
              }
              syncTerminalVisuals(t);
              t.termInstance.scrollToBottom();
            } catch {
              // container em transição
            }
          }
        }
      });
      const activeInstance = getActiveTab()?.termInstance;
      if (activeInstance && visible) {
        activeInstance.focus();
      }
    });
  }

  async function selectTab(termId: string) {
    projectActiveTermId[effectiveProjectId] = termId;
    projectActiveTermId = { ...projectActiveTermId };
    await tick();
    requestAnimationFrame(() => {
      fitAll();
      getActiveTab()?.termInstance?.focus();
    });
  }

  export async function createTerminalSession(
    shell = "powershell.exe",
    cwd = currentFolderPath,
    customTitle?: string,
  ) {
    const pId = effectiveProjectId;
    const id = `term-${pId}-${Date.now()}`;
    const newTab: TermTab = {
      id,
      projectId: pId,
      title:
        customTitle ||
        (shell.includes("powershell")
          ? "PowerShell"
          : shell.includes("cmd")
            ? "CMD"
            : "Bash"),
      shell,
    };

    allTabs = [...allTabs, newTab];
    projectActiveTermId[pId] = id;
    projectActiveTermId = { ...projectActiveTermId };

    await tick();
    await new Promise((r) => requestAnimationFrame(r));
    let container: HTMLDivElement | null | undefined = terminalContainers[id];
    let retries = 0;
    while ((!container || container.clientWidth === 0 || container.clientHeight === 0) && retries < 40) {
      await new Promise((r) => setTimeout(r, 25));
      container = terminalContainers[id];
      if (!container && terminalContentEl) {
        const found = terminalContentEl.querySelector(`[data-term-id="${id}"]`) as HTMLDivElement | null;
        if (found) {
          container = found;
          terminalContainers[id] = found;
        }
      }
      retries++;
    }
    if (!container && terminalContentEl) {
      const found = terminalContentEl.querySelector(`[data-term-id="${id}"]`) as HTMLDivElement | null;
      if (found) {
        container = found;
        terminalContainers[id] = found;
      }
    }
    if (!container) {
      console.warn(`[Terminal] Container DOM não localizado para ${id}`);
      allTabs = allTabs.filter((t) => t.id !== id);
      return;
    }

    const termTheme = getXtermTheme(currentThemeConfig || getTheme());

    const term = new Terminal({
      fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
      fontSize: 13,
      lineHeight: 1.25,
      cursorBlink: true,
      cursorStyle: 'block',
      cursorInactiveStyle: 'block',
      smoothScrollDuration: 100,
      theme: termTheme,
      allowProposedApi: true,
      rightClickSelectsWord: true,
      convertEol: false,
      rescaleOverlappingGlyphs: true,
      overviewRulerWidth: 0,
      windowsPty: {
        backend: 'conpty',
        buildNumber: 22000,
      },
    });

    // Módulo oficial Unicode 11 para cálculo preciso de largura de caracteres, emojis e símbolos em CLIs (muse, agy)
    let unicode11: Unicode11Addon | undefined;
    try {
      unicode11 = new Unicode11Addon();
      term.loadAddon(unicode11);
      term.unicode.activeVersion = "11";
    } catch {}

    // Manipulador de atalhos de teclado (Ctrl+V para colar, Ctrl+C para copiar com seleção)
    term.attachCustomKeyEventHandler((event: KeyboardEvent) => {
      if (event.type === "keydown") {
        // Ctrl + V ou Cmd + V: Colar da área de transferência
        if (
          (event.ctrlKey || event.metaKey) &&
          !event.altKey &&
          (event.key === "v" || event.key === "V")
        ) {
          navigator.clipboard
            .readText()
            .then((text) => {
              if (text) {
                writeTerminalIpc(id, text);
              }
            })
            .catch(() => {});
          return false; // Previne envio de \x16 (SYN) para o ConPTY
        }

        // Ctrl + Shift + V: Colar da área de transferência (atalho padrão terminal)
        if (
          (event.ctrlKey || event.metaKey) &&
          event.shiftKey &&
          (event.key === "v" || event.key === "V")
        ) {
          navigator.clipboard
            .readText()
            .then((text) => {
              if (text) {
                writeTerminalIpc(id, text);
              }
            })
            .catch(() => {});
          return false;
        }

        // Ctrl + C ou Cmd + C: Copiar se houver seleção no terminal
        if (
          (event.ctrlKey || event.metaKey) &&
          !event.altKey &&
          (event.key === "c" || event.key === "C")
        ) {
          if (term.hasSelection()) {
            const sel = term.getSelection();
            if (sel) {
              navigator.clipboard
                .writeText(sel)
                .then(() => {
                  copiedFeedback = true;
                  if (copyTimeout) clearTimeout(copyTimeout);
                  copyTimeout = setTimeout(() => {
                    copiedFeedback = false;
                  }, 1200);
                })
                .catch(() => {});
            }
            return false; // Previne envio de SIGINT (\x03) quando há seleção
          }
          // Sem seleção, deixa passar para o xterm enviar \x03 (SIGINT / cancelar comando ativo)
          return true;
        }

        // Ctrl + Shift + C: Copiar seleção
        if (
          (event.ctrlKey || event.metaKey) &&
          event.shiftKey &&
          (event.key === "c" || event.key === "C")
        ) {
          if (term.hasSelection()) {
            const sel = term.getSelection();
            if (sel) {
              navigator.clipboard.writeText(sel).catch(() => {});
            }
          }
          return false;
        }
      }
      return true;
    });

    const fit = new FitAddon();
    term.loadAddon(fit);

    // Suporte nativo a links clicáveis (URLs HTTP/HTTPS) no terminal
    let webLinks: WebLinksAddon | undefined;
    try {
      webLinks = new WebLinksAddon();
      term.loadAddon(webLinks);
    } catch {}

    term.open(container);

    // Fit inicial com dimensões reais antes de carregar aceleradores
    if (container.clientWidth > 0 && container.clientHeight > 0) {
      try {
        fit.fit();
      } catch {}
    }

    // Camada de aceleração gráfica com fallback triplo resiliente: WebGL -> Canvas -> DOM
    // Ativa aceleração gráfica apenas quando o contêiner tiver dimensões reais positivas
    let webgl: WebglAddon | undefined;
    let canvas: CanvasAddon | undefined;
    if (container.clientWidth > 0 && container.clientHeight > 0) {
      try {
        webgl = new WebglAddon();
        webgl.onContextLoss(() => {
          webgl?.dispose();
          webgl = undefined;
          try {
            canvas = new CanvasAddon();
            term.loadAddon(canvas);
          } catch {}
          term.refresh(0, term.rows - 1);
        });
        term.loadAddon(webgl);
      } catch {
        try {
          canvas = new CanvasAddon();
          term.loadAddon(canvas);
        } catch {
          // Fallback para o renderizador DOM padrão nativo
        }
      }
    }

    newTab.termInstance = term;
    newTab.fitAddon = fit;
    newTab.webglAddon = webgl;
    newTab.canvasAddon = canvas;
    newTab.webLinksAddon = webLinks;
    newTab.unicode11Addon = unicode11;
    allTabs = [...allTabs];

    syncTerminalVisuals(newTab);
    term.focus();
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        syncTerminalVisuals(newTab);
        if (visible) term.focus();
      }).catch(() => {});
    }
    container.addEventListener("click", () => {
      term.focus();
      if (newTab.webglAddon) {
        try {
          newTab.webglAddon.clearTextureAtlas();
        } catch {}
      }
      term.refresh(0, term.rows - 1);
    });

    container.addEventListener("contextmenu", async (ev) => {
      ev.preventDefault();
      if (term.hasSelection()) {
        const selectedText = term.getSelection();
        if (selectedText) {
          try {
            await navigator.clipboard.writeText(selectedText);
            copiedFeedback = true;
            if (copyTimeout) clearTimeout(copyTimeout);
            copyTimeout = setTimeout(() => {
              copiedFeedback = false;
            }, 1200);
          } catch {}
        }
      } else {
        try {
          const pasteData = await navigator.clipboard.readText();
          if (pasteData) {
            writeTerminalIpc(id, pasteData);
          }
        } catch {}
      }
    });

    try {
      // Idle Hook & Bell Listener
      term.onBell(() => {
        if (!visible) {
          attentionSessionIds.add(id);
          attentionSessionIds = new Set(attentionSessionIds);
          updateStatusNotify();
        }
      });

      // 1. Registra o listener IPC ANTES de disparar spawn_terminal,
      // garantindo que nenhum byte do banner ou prompt inicial seja perdido!
      newTab.unlisten = await listen(`term-output-${id}`, (event: any) => {
        const payload = String(event.payload || "");
        term.write(payload);

        // Acumula cauda recente do stdout para detecção de perguntas/opções numeradas (BL-005)
        const nextTail = ((outputTailBySession[id] || "") + payload).slice(-1200);
        outputTailBySession[id] = nextTail;
        const parsedDecision = parseTerminalDecisionPrompt(nextTail);
        if (parsedDecision) {
          pendingDecisionsBySession = {
            ...pendingDecisionsBySession,
            [id]: parsedDecision,
          };
        } else if (detectPromptIdle(nextTail)) {
          runningBySession = { ...runningBySession, [id]: false };
        }

        if (!visible) {
          if (
            payload.includes("[y/N]") ||
            payload.includes("(y/n)") ||
            payload.includes("[Y/n]") ||
            payload.includes("(?/h)") ||
            payload.includes("Confirmar?") ||
            payload.includes("Aprovar?")
          ) {
            attentionSessionIds.add(id);
            attentionSessionIds = new Set(attentionSessionIds);
            updateStatusNotify();
          }
        }
      });

      term.onData((data) => {
        if (data.includes('\r')) {
          if (pendingDecisionsBySession[id]) {
            pendingDecisionsBySession = { ...pendingDecisionsBySession, [id]: null };
          }
          runningBySession = { ...runningBySession, [id]: true };
        }
        if (data === '\x03') {
          runningBySession = { ...runningBySession, [id]: false };
        }
        writeTerminalIpc(id, data);
      });

      term.onResize(({ cols, rows }) => {
        resizeTerminalIpc(id, cols, rows);
      });

      // 2. Dispara o spawn do processo PTY no Rust com dimensões reais já computadas
      const initialCols = term.cols > 0 ? term.cols : 80;
      const initialRows = term.rows > 0 ? term.rows : 24;
      await spawnTerminalIpc(
        id,
        cwd || undefined,
        shell || undefined,
        initialCols,
        initialRows,
      );

      // 3. Sincroniza imediatamente as dimensões reais com o ConPTY no backend
      if (term.cols > 0 && term.rows > 0) {
        resizeTerminalIpc(id, term.cols, term.rows).catch(() => {});
      }

      allTabs = [...allTabs];
      // 4. Garante foco imediato e refresh de layout em múltiplos estágios
      setTimeout(() => fitAll(), 30);
      setTimeout(() => fitAll(), 100);
      setTimeout(() => fitAll(), 250);
      setTimeout(() => {
        fitAll();
        term.focus();
      }, 450);
    } catch (err) {
      term.writeln(
        `\r\n\x1b[31mErro ao iniciar terminal nativo: ${err}\x1b[0m\r\n`,
      );
    }
  }

  function closeTerminal(id: string) {
    const tab = allTabs.find((t) => t.id === id);
    if (tab) {
      if (tab.unlisten) tab.unlisten();
      if (tab.webglAddon) tab.webglAddon.dispose();
      if (tab.canvasAddon) tab.canvasAddon.dispose();
      if (tab.webLinksAddon) tab.webLinksAddon.dispose();
      if (tab.unicode11Addon) tab.unicode11Addon.dispose();
      if (tab.termInstance) tab.termInstance.dispose();
      killTerminalIpc(id).catch(() => {});
      delete terminalContainers[id];
    }

    allTabs = allTabs.filter((t) => t.id !== id);
    if (activeTermId === id) {
      const remaining = allTabs.filter(
        (t) => t.projectId === effectiveProjectId,
      );
      projectActiveTermId[effectiveProjectId] = remaining[0]?.id || "";
      projectActiveTermId = { ...projectActiveTermId };
    }

    const remainingCurrent = allTabs.filter(
      (t) => t.projectId === effectiveProjectId,
    );
    if (remainingCurrent.length === 0) {
      onClose();
    } else {
      fitAll();
    }
  }

  export function closeProjectTerminals(targetProjectId: string) {
    if (veuRef && typeof veuRef.closeProjectTerminals === "function") {
      try {
        veuRef.closeProjectTerminals(targetProjectId);
      } catch {}
    }
    const toClose = allTabs.filter((t) => t.projectId === targetProjectId);
    toClose.forEach((t) => {
      if (t.unlisten) t.unlisten();
      if (t.webglAddon) t.webglAddon.dispose();
      if (t.canvasAddon) t.canvasAddon.dispose();
      if (t.webLinksAddon) t.webLinksAddon.dispose();
      if (t.unicode11Addon) t.unicode11Addon.dispose();
      if (t.termInstance) t.termInstance.dispose();
      killTerminalIpc(t.id).catch(() => {});
      delete terminalContainers[t.id];
    });
    allTabs = allTabs.filter((t) => t.projectId !== targetProjectId);
    delete projectActiveTermId[targetProjectId];
    projectActiveTermId = { ...projectActiveTermId };
  }

  function toggleMaximize() {
    isMaximized = !isMaximized;
    if (terminalEngine === "xterm") {
      fitAll();
    }
  }

  function toggleOrientation() {
    orientation = orientation === "horizontal" ? "vertical" : "horizontal";
    if (terminalEngine === "xterm") {
      fitAll();
    }
  }

  function startResize(e: MouseEvent) {
    if (isMaximized) return;
    isResizing = true;
    document.body.style.userSelect = "none";
    const startY = e.clientY;
    const startX = e.clientX;
    const startHeight = panelHeight;
    const startWidth = panelWidth;

    function onMouseMove(ev: MouseEvent) {
      if (!isResizing) return;
      if (orientation === "horizontal") {
        const delta = startY - ev.clientY;
        panelHeight = Math.max(
          120,
          Math.min(window.innerHeight - 150, startHeight + delta),
        );
      } else {
        const delta = startX - ev.clientX;
        panelWidth = Math.max(
          220,
          Math.min(window.innerWidth - 260, startWidth + delta),
        );
      }
      fitAll();
    }

    function onMouseUp() {
      isResizing = false;
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      fitAll();
    }

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }

  let isSpawningSession = false;

  async function ensureSessionForActiveProject() {
    if (!visible || terminalEngine !== "xterm" || isSpawningSession) return;
    const pId = effectiveProjectId;
    const tabsForProj = allTabs.filter((t) => t.projectId === pId);
    if (tabsForProj.length > 0) {
      if (!projectActiveTermId[pId] || !tabsForProj.some((t) => t.id === projectActiveTermId[pId])) {
        projectActiveTermId[pId] = tabsForProj[0].id;
        projectActiveTermId = { ...projectActiveTermId };
      }
      setTimeout(() => {
        fitAll();
        getActiveTab()?.termInstance?.focus();
      }, 50);
      return;
    }

    isSpawningSession = true;
    try {
      await createTerminalSession(
        "powershell.exe",
        currentFolderPath || undefined,
      );
    } finally {
      isSpawningSession = false;
    }
  }

  let prevVisible = false;
  let previousEffectiveProjectId = effectiveProjectId;

  $: if (visible && terminalEngine === "xterm") {
    const visibilityChanged = !prevVisible;
    const projectChanged = effectiveProjectId !== previousEffectiveProjectId;
    prevVisible = true;
    previousEffectiveProjectId = effectiveProjectId;

    if (visibilityChanged || projectChanged || currentTabs.length === 0) {
      ensureSessionForActiveProject();
      setTimeout(() => fitAll(), 30);
      setTimeout(() => fitAll(), 120);
      setTimeout(() => fitAll(), 250);
      setTimeout(() => {
        fitAll();
        getActiveTab()?.termInstance?.focus();
      }, 500);
    }
  } else if (!visible && prevVisible) {
    prevVisible = false;
  }

  $: if (visible && terminalEngine === "xterm" && activeTermId) {
    fitAll();
  }

  function attachResizeObserver(node: HTMLDivElement) {
    terminalContentEl = node;
    if (resizeObserver) resizeObserver.disconnect();
    resizeObserver = new ResizeObserver(() => {
      fitAll();
    });
    resizeObserver.observe(node);
    requestAnimationFrame(() => {
      fitAll();
    });
    return {
      destroy() {
        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver = null;
        }
        if (terminalContentEl === node) {
          terminalContentEl = null;
        }
      },
    };
  }

  let unregisterMonitorWriter: (() => void) | null = null;

  onMount(() => {
    unregisterMonitorWriter = registerMonitorWriter((text) => {
      writeToAiMonitor(text);
    });
    const savedEngine = localStorage.getItem("veu_terminal_engine");
    if (savedEngine === "xterm" || savedEngine === "veu") {
      terminalEngine = savedEngine;
    } else {
      terminalEngine = "xterm";
      localStorage.setItem("veu_terminal_engine", "xterm");
    }

    unsubscribeTheme = subscribeTheme((theme) => {
      applyThemeToTerminals(theme);
    });

    // Sincroniza o xterm assim que as fontes web ('JetBrains Mono', etc.) terminarem de carregar
    if (typeof document !== 'undefined' && (document as any).fonts) {
      (document as any).fonts.ready.then(() => {
        fitAll();
        allTabs.forEach((t) => {
          if (t.webglAddon) {
            try {
              t.webglAddon.clearTextureAtlas();
            } catch {}
          }
          if (t.termInstance) {
            t.termInstance.refresh(0, t.termInstance.rows - 1);
          }
        });
      });
    }

    if (visible && terminalEngine === "xterm") {
      // No cold start com terminal previamente aberto, assegura criação da sessão inicial
      ensureSessionForActiveProject();
      setTimeout(() => ensureSessionForActiveProject(), 80);
      setTimeout(() => ensureSessionForActiveProject(), 250);
      setTimeout(() => fitAll(), 60);
      setTimeout(() => fitAll(), 150);
      setTimeout(() => fitAll(), 300);
      setTimeout(() => {
        fitAll();
        const inst = getActiveTab()?.termInstance;
        if (inst) {
          inst.focus();
          inst.refresh(0, inst.rows - 1);
        }
      }, 600);
      // Rodada pós-descarte de splash screen para garantir visibilidade contínua do cursor
      setTimeout(() => {
        fitAll();
        const tab = getActiveTab();
        if (tab?.termInstance) {
          tab.termInstance.refresh(0, tab.termInstance.rows - 1);
        }
      }, 950);
    }
  });

  onDestroy(() => {
    if (unregisterMonitorWriter) unregisterMonitorWriter();
    if (unsubscribeTheme) unsubscribeTheme();
    if (resizeObserver) resizeObserver.disconnect();
    allTabs.forEach((t) => {
      if (t.unlisten) t.unlisten();
      if (t.webglAddon) t.webglAddon.dispose();
      if (t.canvasAddon) t.canvasAddon.dispose();
      if (t.webLinksAddon) t.webLinksAddon.dispose();
      if (t.unicode11Addon) t.unicode11Addon.dispose();
      if (t.termInstance) t.termInstance.dispose();
      killTerminalIpc(t.id).catch(() => {});
    });
  });
</script>

<div class="terminal-root" class:hidden={!visible}>
  <!-- Terminal Veu Engine (Preservado continuamente no DOM) -->
  <TerminalVeuPanel
    bind:this={veuRef}
    {projectId}
    visible={visible && terminalEngine === 'veu'}
    {currentFolderPath}
    {hasActiveFile}
    bind:orientation
    bind:isMaximized
    {terminalEngine}
    onSwitchEngine={switchEngine}
    {onClose}
    {onInsertText}
  />

  <!-- xterm.js Engine (Preservado continuamente no DOM) -->
  <div class="xterm-engine-wrapper" class:hidden={terminalEngine !== 'xterm'}>
    <!-- Resizer Bar (oculto quando maximizado ou sem arquivo ativo) -->
    {#if !isMaximized && hasActiveFile}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <div
        class="resize-handle"
        class:handle-horizontal={orientation === "horizontal"}
        class:handle-vertical={orientation === "vertical"}
        role="separator"
        aria-label="Redimensionar Terminal"
        on:mousedown={startResize}
      ></div>
    {/if}

    <div
      class="terminal-panel"
      class:maximized={isMaximized || !hasActiveFile}
      class:orientation-horizontal={orientation === "horizontal"}
      class:orientation-vertical={orientation === "vertical"}
      style={isMaximized || !hasActiveFile
        ? "flex: 1; width: 100%; height: 100%;"
        : orientation === "horizontal"
          ? `height: ${panelHeight}px; width: 100%;`
          : `width: ${panelWidth}px; height: 100%;`}
    >
      <!-- Barra Superior de Abas do Terminal do Projeto Ativo -->
      <div class="terminal-bar">
        <div class="term-tabs">
          {#each currentTabs as t (t.id)}
            <div
              class="term-tab"
              class:active={t.id === activeTermId}
              role="button"
              tabindex="0"
              on:click={() => selectTab(t.id)}
              on:keydown={(e) => {
                if (e.key === "Enter") {
                  selectTab(t.id);
                }
              }}
            >
              <TerminalSquare size={13} />
              <span>{t.title}</span>
              <button
                class="close-tab"
                title="Fechar aba do terminal"
                on:click|stopPropagation={() => closeTerminal(t.id)}
              >
                <X size={12} />
              </button>
            </div>
          {/each}

          <button
            class="add-term-btn"
            title="Nova Sessão do Terminal"
            on:click={() => createTerminalSession()}
          >
            <Plus size={14} />
          </button>
        </div>

        <div class="term-actions">
          <!-- Engine Switcher para alternar entre xterm e VeuLab -->
          <div
            class="engine-switch"
            title="Alternar mecanismo de renderização do terminal"
          >
            <button
              class="engine-btn"
              class:active={terminalEngine === "xterm"}
              title="xterm.js moderno com seleção e suporte fluido a mouse"
              on:click={() => switchEngine("xterm")}
            >
              <span>xterm</span>
            </button>
            <button
              class="engine-btn lab-btn"
              class:active={(terminalEngine as string) === "veu"}
              title="Terminal Veu (VeuLab) — Leve, sequencial em blocos [Em Desenvolvimento]"
              on:click={() => switchEngine("veu")}
            >
              <FlaskConical size={11} />
              <span>VeuLab</span>
              <span class="dev-mini-tag">Dev</span>
            </button>
          </div>

          <div class="action-divider"></div>

          <!-- Ações Rápidas de Usabilidade e Seleção -->
          <button
            class="action-btn"
            class:feedback-active={copiedFeedback}
            title={copiedFeedback
              ? "Copiado para área de transferência!"
              : "Copiar seleção ou texto do terminal"}
            on:click={handleCopySelection}
          >
            {#if copiedFeedback}
              <Check size={13} style="color: var(--veu-h2-color, #22c55e);" />
            {:else}
              <Copy size={13} />
            {/if}
          </button>

          {#if onInsertText}
            <button
              class="action-btn"
              class:feedback-active={insertedFeedback}
              title={insertedFeedback
                ? "Inserido no documento!"
                : "Inserir saída do terminal no cursor do editor"}
              on:click={handleInsertToEditor}
            >
              {#if insertedFeedback}
                <Check size={13} style="color: var(--veu-h2-color, #22c55e);" />
              {:else}
                <CornerDownLeft size={13} />
              {/if}
            </button>
          {/if}

          {#if onOpenAiAssistant}
            <button
              class="action-btn"
              title="Enviar seleção ou comando ao Chat IA (Ctrl+L)"
              on:click={handleSendToAi}
            >
              <BotMessageSquare size={13} />
            </button>
          {/if}

          <div class="action-divider"></div>

          <!-- Alternar Orientação -->
          <button
            class="action-btn"
            title={orientation === "horizontal"
              ? "Dividir na Vertical (Direita)"
              : "Dividir na Horizontal (Abaixo)"}
            on:click={toggleOrientation}
          >
            {#if orientation === "horizontal"}
              <Columns size={13} />
            {:else}
              <Rows size={13} />
            {/if}
          </button>

          <!-- Maximizar / Restaurar -->
          <button
            class="action-btn"
            title={isMaximized ? "Restaurar Painel" : "Maximizar Terminal"}
            on:click={toggleMaximize}
          >
            {#if isMaximized}
              <Minimize2 size={13} />
            {:else}
              <Maximize2 size={13} />
            {/if}
          </button>

          <!-- Fechar Terminal -->
          <button
            class="action-btn close-btn"
            title="Fechar Terminal"
            on:click={onClose}
          >
            <X size={13} />
          </button>
        </div>
      </div>

      <!-- Command Deck: Cockpit de Orquestração SDD e Ações Rápidas -->
      <div class="command-deck-bar">
        <div class="deck-group left">
          <span class="deck-label">CLIs:</span>
          <button
            class="deck-btn cli-claude"
            title="Iniciar Claude Code (escolher Normal ou Full Permission)"
            on:click={() => (pendingAiLaunchId = 'claude')}
          >
            <span class="dot claude"></span>
            <span>Claude</span>
          </button>
          <button
            class="deck-btn cli-agy"
            title="Iniciar Antigravity CLI (escolher Normal ou Full Permission)"
            on:click={() => (pendingAiLaunchId = 'agy')}
          >
            <span class="dot agy"></span>
            <span>Antigravity</span>
          </button>
          <button
            class="deck-btn cli-muse"
            title="Iniciar Muse Code (escolher Normal ou Full Permission)"
            on:click={() => (pendingAiLaunchId = 'muse')}
          >
            <span class="dot muse"></span>
            <span>Muse</span>
          </button>
          <button
            class="deck-btn cli-codex"
            title="Iniciar ChatGPT / OpenAI Codex (escolher Normal ou Full Permission)"
            on:click={() => (pendingAiLaunchId = 'codex')}
          >
            <span class="dot codex"></span>
            <span>Codex</span>
          </button>
        </div>

        <div class="deck-group right">
          {#if constitutionFilePath}
            <button
              class="deck-btn sdd-rules"
              title={`Injetar regras/constituição do projeto (@${constitutionFilePath}) no prompt`}
              on:click={() => injectToActiveTerminal(`@${constitutionFilePath} `)}
            >
              <Shield size={11} />
              <span>Injetar Regras</span>
            </button>
          {/if}
          {#if activeLockedTask}
            <button
              class="deck-btn sdd-task-lock"
              title={`Injetar prompt da tarefa travada [${activeLockedTask.id}] com escopo de arquivos`}
              on:click={handleInjectLockedTask}
            >
              <Lock size={11} />
              <span>Executar [{activeLockedTask.id}]</span>
            </button>
          {/if}
          {#if activeDocumentPath}
            <button
              class="deck-btn sdd-spec"
              title="Injetar referência da especificação ativa no prompt (@...)"
              on:click={handleInjectActiveSpec}
            >
              <FileCode2 size={11} />
              <span>Injetar Spec</span>
            </button>
          {/if}
        </div>
      </div>

      <TerminalDecisionCard
        decision={activeTermId ? pendingDecisionsBySession[activeTermId] ?? null : null}
        onSubmit={handleDecisionSubmit}
        onDismiss={handleDecisionDismiss}
      />

      <!-- Área de Visualização do xterm.js (Persistente em todos os projetos) -->
      <div
        class="terminal-content"
        bind:this={terminalContentEl}
        use:attachResizeObserver
      >
        {#each allTabs as t (t.id)}
          <div
            class="term-wrapper"
            data-term-id={t.id}
            class:hidden={t.id !== activeTermId ||
              t.projectId !== effectiveProjectId}
            use:registerContainer={t.id}
          ></div>
        {/each}
      </div>

      <!-- Rodapé Contextual do Terminal -->
      <div class="terminal-footer-bar">
        <div class="footer-status">
          {#if footerState.showAbort}
            <span class="running-indicator">Em execução...</span>
          {/if}
        </div>
        <div class="footer-actions">
          {#if footerState.showApprove}
            <button
              class="deck-btn quick-approve"
              title="Aprovar prompt de confirmação no terminal (y)"
              on:click={handleApprovePrompt}
            >
              <Check size={11} />
              <span>Aprovar (y)</span>
            </button>
          {/if}
          {#if footerState.showAbort}
            <button
              class="deck-btn quick-abort"
              title="Abortar comando ou cancelar streaming (Ctrl+C)"
              on:click={handleAbortCommand}
            >
              <span class="sigint-label">^C</span>
              <span>Abortar</span>
            </button>
          {/if}
          <button
            class="deck-btn quick-clear"
            title="Limpar terminal (clear)"
            on:click={handleClearTerminal}
          >
            <Eraser size={11} />
            <span>Limpar</span>
          </button>
        </div>
      </div>
    </div>
  </div>
</div>

<AiLaunchModal
  providerId={pendingAiLaunchId}
  onSelectMode={handleConfirmAiLaunch}
  onClose={() => (pendingAiLaunchId = null)}
/>

<style>
  .command-deck-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 28px;
    background-color: var(--veu-bg-sidebar, #181825);
    border-bottom: 1px solid var(--veu-border-color, #313244);
    padding: 0 8px;
    gap: 6px;
    user-select: none;
    flex-shrink: 0;
    font-size: 11px;
    overflow-x: auto;
  }

  .deck-group {
    display: flex;
    align-items: center;
    gap: 5px;
  }

  .deck-label {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.6px;
    color: var(--veu-text-color);
    opacity: 0.55;
    margin-right: 2px;
  }

  .deck-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 20px;
    padding: 0 7px;
    border-radius: 3px;
    border: 1px solid var(--veu-border-color, #313244);
    background-color: var(--veu-bg-app, #11111b);
    color: var(--veu-text-color, #cdd6f4);
    font-size: 10.5px;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.12s, border-color 0.12s, transform 0.08s;
    white-space: nowrap;
  }

  .deck-btn:hover {
    background-color: var(--veu-active-item-bg, #45475a);
    border-color: var(--veu-h1-color, #cba6f7);
    color: #ffffff;
  }

  .deck-btn:active {
    transform: translateY(1px);
  }

  .deck-btn .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .dot.claude { background-color: #d97706; }
  .dot.agy { background-color: #a855f7; }
  .dot.muse { background-color: #3b82f6; }
  .dot.codex { background-color: #10b981; }

  .deck-btn.sdd-rules {
    border-color: #38bdf8;
    color: #7dd3fc;
  }

  .deck-btn.sdd-rules:hover {
    background-color: #0369a1;
    color: #ffffff;
  }

  .deck-btn.sdd-task-lock {
    border-color: #f5c2e7;
    color: #f5c2e7;
    animation: taskBtnGlow 1.8s infinite alternate ease-in-out;
  }

  @keyframes taskBtnGlow {
    from {
      box-shadow: 0 0 2px rgba(245, 194, 231, 0.2);
    }
    to {
      box-shadow: 0 0 8px rgba(245, 194, 231, 0.6);
    }
  }

  .deck-btn.sdd-task-lock:hover {
    background-color: #f5c2e7;
    color: #11111b;
  }

  .deck-btn.sdd-spec {
    border-color: var(--veu-h1-color, #cba6f7);
    color: var(--veu-h1-color, #cba6f7);
  }

  .deck-btn.quick-approve {
    border-color: #10b981;
    color: #34d399;
  }

  .deck-btn.quick-approve:hover {
    background-color: #065f46;
    color: #ffffff;
  }

  .deck-btn.quick-abort {
    border-color: #ef4444;
    color: #f87171;
  }

  .deck-btn.quick-abort:hover {
    background-color: #991b1b;
    color: #ffffff;
  }

  .sigint-label {
    font-weight: 700;
    font-size: 10px;
    font-family: monospace;
  }

  .terminal-root {
    display: contents;
  }

  .terminal-root.hidden {
    display: none !important;
  }

  .xterm-engine-wrapper {
    display: contents;
  }

  .xterm-engine-wrapper.hidden {
    display: none !important;
  }

  .resize-handle {
    background-color: var(--veu-border-color);
    transition: background-color 0.2s;
    flex-shrink: 0;
    z-index: 20;
  }

  .resize-handle.handle-horizontal {
    height: 4px;
    width: 100%;
    cursor: row-resize;
  }

  .resize-handle.handle-vertical {
    width: 4px;
    height: 100%;
    cursor: col-resize;
  }

  .resize-handle:hover {
    background-color: var(--veu-h1-color);
  }

  .terminal-panel {
    display: flex;
    flex-direction: column;
    background-color: var(--veu-bg-app);
    color: var(--veu-text-color);
    z-index: 20;
    overflow: hidden;
    position: relative;
    box-sizing: border-box;
    min-width: 0;
    min-height: 0;
  }

  .terminal-panel.orientation-horizontal:not(.maximized) {
    border-top: 1px solid var(--veu-border-color);
    width: 100%;
  }

  .terminal-panel.orientation-vertical:not(.maximized) {
    border-left: 1px solid var(--veu-border-color);
    height: 100%;
  }

  .terminal-panel.maximized {
    border: none;
    flex: 1 !important;
    width: 100% !important;
    height: 100% !important;
  }

  .terminal-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 32px;
    background-color: var(--veu-bg-sidebar);
    border-bottom: 1px solid var(--veu-border-color);
    padding: 0 8px;
    user-select: none;
    flex-shrink: 0;
  }

  .term-tabs {
    display: flex;
    align-items: center;
    gap: 4px;
    overflow-x: auto;
  }

  .term-tab {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 3px 8px;
    border-radius: 4px;
    font-size: 11px;
    background: transparent;
    color: var(--veu-text-color);
    opacity: 0.7;
    cursor: pointer;
    transition:
      background-color 0.15s,
      opacity 0.15s;
  }

  .term-tab:hover {
    opacity: 1;
    background-color: rgba(127, 127, 127, 0.12);
  }

  .term-tab.active {
    background-color: var(--veu-active-item-bg);
    color: var(--veu-h2-color);
    opacity: 1;
    font-weight: 500;
  }

  .close-tab {
    background: none;
    border: none;
    color: inherit;
    cursor: pointer;
    padding: 2px;
    display: flex;
    align-items: center;
    opacity: 0.6;
    border-radius: 2px;
  }

  .close-tab:hover {
    opacity: 1;
    background-color: rgba(127, 127, 127, 0.2);
  }

  .add-term-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    border-radius: 3px;
    cursor: pointer;
    opacity: 0.7;
    transition:
      opacity 0.15s,
      background-color 0.15s;
  }

  .add-term-btn:hover {
    background-color: var(--veu-active-item-bg);
    opacity: 1;
  }

  .term-actions {
    display: flex;
    align-items: center;
    gap: 3px;
  }

  .action-btn {
    background: none;
    border: none;
    color: var(--veu-text-color);
    cursor: pointer;
    padding: 4px;
    border-radius: 3px;
    display: flex;
    align-items: center;
    justify-content: center;
    opacity: 0.7;
    transition:
      opacity 0.15s,
      background-color 0.15s,
      color 0.15s;
  }

  .action-btn:hover {
    opacity: 1;
    color: var(--veu-h2-color);
    background-color: var(--veu-active-item-bg);
  }

  .action-btn.feedback-active {
    background-color: var(--veu-active-item-bg);
    opacity: 1;
  }

  .action-divider {
    width: 1px;
    height: 14px;
    background-color: var(--veu-border-color);
    margin: 0 3px;
    opacity: 0.5;
  }

  .action-btn.close-btn:hover {
    color: #ef4444;
  }

  .terminal-content {
    flex: 1;
    position: relative;
    padding: 4px 6px;
    overflow: hidden;
    background-color: var(--veu-bg-app);
    min-width: 0;
    min-height: 0;
  }

  .term-wrapper {
    position: absolute;
    inset: 4px 6px;
  }

  .term-wrapper.hidden {
    display: none;
  }

  .engine-switch {
    display: flex;
    align-items: center;
    background-color: rgba(0, 0, 0, 0.25);
    border: 1px solid var(--veu-border-color);
    border-radius: 4px;
    padding: 1px;
    margin-right: 4px;
  }

  .engine-btn {
    display: flex;
    align-items: center;
    gap: 4px;
    background: transparent;
    border: none;
    color: var(--veu-text-color);
    font-size: 10.5px;
    padding: 2px 6px;
    border-radius: 3px;
    cursor: pointer;
    opacity: 0.65;
    transition: all 0.15s ease;
  }

  .engine-btn:hover {
    opacity: 1;
    background-color: rgba(127, 127, 127, 0.15);
  }

  .engine-btn.active {
    background-color: var(--veu-active-item-bg);
    color: var(--veu-h2-color);
    opacity: 1;
    font-weight: 600;
  }

  .engine-btn.lab-btn.active {
    color: var(--veu-h1-color);
  }

  .dev-mini-tag {
    font-size: 8.5px;
    font-weight: 600;
    padding: 0 4px;
    border-radius: 3px;
    background: rgba(203, 166, 247, 0.2);
    color: var(--veu-h1-color, #cba6f7);
    border: 1px solid rgba(203, 166, 247, 0.3);
    letter-spacing: 0.2px;
    margin-left: 2px;
  }

  :global(.xterm) {
    padding: 2px;
  }

  :global(.xterm .xterm-cursor-layer) {
    z-index: 3 !important;
  }

  :global(.xterm .xterm-cursor) {
    opacity: 1 !important;
    visibility: visible !important;
  }

  :global(.xterm .xterm-screen) {
    cursor: text;
  }

  .terminal-footer-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 28px;
    padding: 0 10px;
    background-color: var(--veu-bg-sidebar, #181825);
    border-top: 1px solid var(--veu-border-color, #313244);
    flex-shrink: 0;
    user-select: none;
  }

  .footer-status {
    display: flex;
    align-items: center;
    font-size: 11px;
    color: var(--veu-text-muted, #a6adc8);
  }

  .running-indicator {
    color: var(--veu-h2-color, #a6e3a1);
    font-weight: 500;
  }

  .footer-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-left: auto;
  }
</style>
