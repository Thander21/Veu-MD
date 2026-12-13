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
  import type { ThemeConfig } from "../types";
  import AiLaunchModal from "./AiLaunchModal.svelte";
  import {
    resolveFooterActionsState,
    detectPromptIdle,
    shouldKeepScrollAtBottom,
    type AiCliId,
  } from "../utils/terminalContext";
  import {
    spawnTerminalIpc,
    writeTerminalIpc,
    resizeTerminalIpc,
    killTerminalIpc,
  } from "../stores/terminalStore";

  export let projectId: string = "default";

  let outputTailBySession: Record<string, string> = {};
  let runningBySession: Record<string, boolean> = {};
  let exitedBySession: Record<string, number | null> = {};
  let pendingInitialPromptBySession: Record<string, string> = {};
  let exitUnlistenBySession: Record<string, UnlistenFn> = {};
  let pendingAiLaunchId: AiCliId | null = null;

  $: activeTail = activeTermId ? outputTailBySession[activeTermId] || "" : "";
  $: activeIsRunning = activeTermId ? Boolean(runningBySession[activeTermId]) : false;
  $: activeExitCode = activeTermId ? (exitedBySession[activeTermId] ?? null) : null;
  $: footerState = resolveFooterActionsState({
    hasPendingDecision: false,
    stdoutTail: activeTail,
    isCommandRunning: activeIsRunning,
  });

  function handleApproveCommand() {
    const tab = getActiveTab();
    if (!tab) return;
    writeTerminalIpc(tab.id, "y\r");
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

  async function handleConfirmAiLaunch(command: string, initialPrompt?: string) {
    pendingAiLaunchId = null;
    if (!getActiveTab()) {
      await ensureSessionForActiveProject();
    }
    const tab = getActiveTab();
    if (!tab) return;
    const targetTabId = tab.id;
    if (initialPrompt) {
      pendingInitialPromptBySession[targetTabId] = initialPrompt;
      // Fallback de segurança caso a CLI não emita prompt detectável em 3.5s
      setTimeout(() => {
        if (pendingInitialPromptBySession[targetTabId] === initialPrompt && allTabs.some((t) => t.id === targetTabId)) {
          delete pendingInitialPromptBySession[targetTabId];
          writeTerminalIpc(targetTabId, initialPrompt + "\r").catch(() => {});
        }
      }, 3500);
    }
    await injectToActiveTerminal(command + "\r");
    runningBySession = { ...runningBySession, [targetTabId]: true };
  }
  export let visible: boolean = false;
  export let currentFolderPath: string = "";
  export let hasActiveFile: boolean = true;
  export let activeDocumentPath: string = "";
  export let orientation: "horizontal" | "vertical" = "horizontal";
  export let isMaximized: boolean = false;
  export let onClose: () => void;
  export let onInsertText: ((text: string) => void) | undefined = undefined;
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
    termInstance?: Terminal;
    fitAddon?: FitAddon;
    webglAddon?: WebglAddon;
    canvasAddon?: CanvasAddon;
    webLinksAddon?: WebLinksAddon;
    unicode11Addon?: Unicode11Addon;
    unlisten?: UnlistenFn;
  }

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

  // Opt-out do modo lazy (padrão ligado): desligado, ocultar o painel volta
  // a preservar todas as sessões, como antes da suspensão de ociosas.
  const LAZY_SUSPEND_KEY = "veu_terminal_lazy_suspend";
  let lazySuspendEnabled: boolean =
    typeof localStorage === "undefined" ||
    localStorage.getItem(LAZY_SUSPEND_KEY) !== "false";

  function toggleLazySuspend() {
    lazySuspendEnabled = !lazySuspendEnabled;
    try {
      localStorage.setItem(LAZY_SUSPEND_KEY, String(lazySuspendEnabled));
    } catch {}
  }

  export async function runCommandInTerminal(
    command: string,
    customTitle?: string,
  ) {
    let tab = getActiveTab();
    if (!tab) {
      await createTerminalSession(
        undefined,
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
    runningBySession = { ...runningBySession, [tab.id]: false };
    writeTerminalIpc(tab.id, "\x0c").catch(() => {});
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
    fitAll();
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

  function syncTerminalVisuals(tab: TermTab, clearAtlas = true) {
    if (!tab.termInstance) return;
    const termTheme = getXtermTheme(currentThemeConfig || getTheme());
    tab.termInstance.options.theme = termTheme;
    tab.termInstance.options.cursorBlink = true;
    tab.termInstance.options.cursorStyle = "block";
    tab.termInstance.options.cursorInactiveStyle = "block";
    if (clearAtlas && tab.webglAddon) {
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
              const buf = t.termInstance.buffer.active;
              const keepBottom = shouldKeepScrollAtBottom(buf.type, buf.viewportY, buf.baseY);
              t.fitAddon.fit();
              if (t.termInstance.cols > 0 && t.termInstance.rows > 0) {
                resizeTerminalIpc(
                  t.id,
                  t.termInstance.cols,
                  t.termInstance.rows,
                ).catch(() => {});
              }
              syncTerminalVisuals(t, false);
              if (keepBottom) {
                t.termInstance.scrollToBottom();
              }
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
    shell?: string,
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
        (!shell || shell.includes("powershell") || shell.includes("pwsh")
          ? "PowerShell"
          : shell.includes("cmd")
            ? "CMD"
            : "Bash"),
      shell: shell || "powershell",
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

    // Aguarda brevemente o carregamento das fontes antes de abrir o xterm/WebGL
    // para que o texture atlas inicial já seja construído com métricas e cores corretas.
    if (typeof document !== "undefined" && document.fonts?.ready) {
      await Promise.race([
        document.fonts.ready.catch(() => {}),
        new Promise((r) => setTimeout(r, 250)),
      ]);
    }

    const termTheme = getXtermTheme(currentThemeConfig || getTheme());

    const term = new Terminal({
      fontFamily: "'Cascadia Mono', 'Cascadia Code', 'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
      fontSize: 13,
      lineHeight: 1.25,
      // Teto de memória por aba: metade do padrão (1000) já cobre CLIs interativos
      scrollback: 500,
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

      // 1. Registra os listeners IPC ANTES de disparar spawn_terminal,
      // garantindo que nenhum byte do banner ou prompt inicial seja perdido!
      newTab.unlisten = await listen(`term-output-${id}`, (event: any) => {
        const payload = String(event.payload || "");
        const buf = term.buffer.active;
        const keepBottom = shouldKeepScrollAtBottom(buf.type, buf.viewportY, buf.baseY);
        term.write(payload, () => {
          if (keepBottom) {
            term.scrollToBottom();
          }
        });

        const nextTail = ((outputTailBySession[id] || "") + payload).slice(-1200);
        outputTailBySession[id] = nextTail;
        if (detectPromptIdle(nextTail)) {
          runningBySession = { ...runningBySession, [id]: false };
        }

        // Envia initialPrompt assim que a CLI emitir saída pronta (evita delay cego)
        const pendingPrompt = pendingInitialPromptBySession[id];
        if (pendingPrompt && (payload.includes(">") || payload.includes("?") || payload.includes("❯") || detectPromptIdle(nextTail))) {
          delete pendingInitialPromptBySession[id];
          setTimeout(() => {
            if (allTabs.some((t) => t.id === id)) {
              writeTerminalIpc(id, pendingPrompt + "\r").catch(() => {});
            }
          }, 150);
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

      exitUnlistenBySession[id] = await listen(`term-exit-${id}`, (event: any) => {
        const code = typeof event.payload === "number" ? event.payload : 0;
        runningBySession = { ...runningBySession, [id]: false };
        exitedBySession = { ...exitedBySession, [id]: code };
        delete pendingInitialPromptBySession[id];
        term.writeln(`\r\n\x1b[90m[Processo encerrado com código ${code}]\x1b[0m`);
      });

      term.onData((data) => {
        if (data.includes('\r')) {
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
      scheduleTimer(() => fitAll(), 30);
      scheduleTimer(() => fitAll(), 100);
      scheduleTimer(() => fitAll(), 250);
      scheduleTimer(() => {
        fitAll();
        term.focus();
      }, 450);
    } catch (err) {
      term.writeln(
        `\r\n\x1b[31mErro ao iniciar terminal nativo: ${err}\x1b[0m\r\n`,
      );
    }
  }

  // Descarte único de sessão: frontend xterm + PTY + estado por aba.
  // Centralizado para fechar aba, fechar projeto e suspender (lazy) usarem o
  // mesmo caminho sem vazar listeners, addons GPU ou chaves em Records.
  function disposeTabResources(tab: TermTab) {
    const id = tab.id;
    if (tab.unlisten) tab.unlisten();
    if (exitUnlistenBySession[id]) {
      exitUnlistenBySession[id]();
      delete exitUnlistenBySession[id];
    }
    delete pendingInitialPromptBySession[id];
    if (tab.webglAddon) tab.webglAddon.dispose();
    if (tab.canvasAddon) tab.canvasAddon.dispose();
    if (tab.webLinksAddon) tab.webLinksAddon.dispose();
    if (tab.unicode11Addon) tab.unicode11Addon.dispose();
    if (tab.termInstance) tab.termInstance.dispose();
    tab.termInstance = undefined;
    tab.fitAddon = undefined;
    tab.webglAddon = undefined;
    tab.canvasAddon = undefined;
    tab.webLinksAddon = undefined;
    tab.unicode11Addon = undefined;
    tab.unlisten = undefined;
    killTerminalIpc(id).catch(() => {});
    delete terminalContainers[id];
    delete outputTailBySession[id];
    delete exitedBySession[id];
    delete runningBySession[id];
    runningBySession = { ...runningBySession };
    if (attentionSessionIds.delete(id)) {
      attentionSessionIds = new Set(attentionSessionIds);
    }
  }

  // Modo lazy: ao ocultar o painel, suspende as sessões ociosas do projeto
  // ativo (frontend + PTY) para devolver memória; sessões com comando em
  // execução e sessões de outros projetos são mantidas. Ao reabrir,
  // ensureSessionForActiveProject recria a sessão do projeto.
  function suspendIdleSessions() {
    const pId = effectiveProjectId;
    // Abas ainda sem termInstance estão com spawn em voo: ignoradas aqui e
    // suspensas no próximo ciclo de ocultar, após a criação concluir.
    const idleTabs = allTabs.filter(
      (t) => t.projectId === pId && !runningBySession[t.id] && t.termInstance
    );
    if (idleTabs.length === 0) return;
    idleTabs.forEach((t) => {
      disposeTabResources(t);
    });
    const suspendedIds = new Set(idleTabs.map((t) => t.id));
    allTabs = allTabs.filter((t) => !suspendedIds.has(t.id));
    const activeId = projectActiveTermId[pId];
    if (activeId && suspendedIds.has(activeId)) {
      const remaining = allTabs.filter((t) => t.projectId === pId);
      projectActiveTermId[pId] = remaining[0]?.id || "";
      projectActiveTermId = { ...projectActiveTermId };
    }
    updateStatusNotify();
  }

  function closeTerminal(id: string) {
    const tab = allTabs.find((t) => t.id === id);
    if (tab) {
      disposeTabResources(tab);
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
    const toClose = allTabs.filter((t) => t.projectId === targetProjectId);
    toClose.forEach((t) => {
      disposeTabResources(t);
    });
    allTabs = allTabs.filter((t) => t.projectId !== targetProjectId);
    delete projectActiveTermId[targetProjectId];
    projectActiveTermId = { ...projectActiveTermId };
  }

  function toggleMaximize() {
    isMaximized = !isMaximized;
    fitAll();
  }

  function toggleOrientation() {
    orientation = orientation === "horizontal" ? "vertical" : "horizontal";
    fitAll();
  }

  let activeResizeCleanup: (() => void) | null = null;

  function startResize(e: MouseEvent) {
    if (isMaximized) return;
    if (activeResizeCleanup) {
      activeResizeCleanup();
      activeResizeCleanup = null;
    }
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

    function cleanup() {
      isResizing = false;
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    }

    function onMouseUp() {
      cleanup();
      activeResizeCleanup = null;
      fitAll();
    }

    activeResizeCleanup = cleanup;
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  }

  const trackedTimers = new Set<ReturnType<typeof setTimeout>>();

  function scheduleTimer(fn: () => void, ms: number) {
    const id = setTimeout(() => {
      trackedTimers.delete(id);
      fn();
    }, ms);
    trackedTimers.add(id);
    return id;
  }

  let isSpawningSession = false;

  async function ensureSessionForActiveProject() {
    if (!visible || isSpawningSession) return;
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
        undefined,
        currentFolderPath || undefined,
      );
    } finally {
      isSpawningSession = false;
    }
  }

  let isMounted = false;
  let prevVisible = false;
  let previousEffectiveProjectId = effectiveProjectId;

  $: if (isMounted && visible) {
    const visibilityChanged = !prevVisible;
    const projectChanged = effectiveProjectId !== previousEffectiveProjectId;
    prevVisible = true;
    previousEffectiveProjectId = effectiveProjectId;

    if (visibilityChanged || projectChanged || currentTabs.length === 0) {
      ensureSessionForActiveProject();
      scheduleTimer(() => fitAll(), 60);
      scheduleTimer(() => {
        fitAll();
        getActiveTab()?.termInstance?.focus();
      }, 250);
    }
  } else if (!visible && prevVisible) {
    prevVisible = false;
    if (lazySuspendEnabled) {
      suspendIdleSessions();
    }
  }

  $: if (isMounted && visible && activeTermId) {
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

  onMount(() => {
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

    if (visible) {
      // No cold start com terminal previamente aberto, aguarda o primeiro frame e a
      // restauração inicial do projeto/tema antes de criar a sessão xterm/ConPTY.
      scheduleTimer(async () => {
        await tick();
        isMounted = true;
        prevVisible = true;
        previousEffectiveProjectId = effectiveProjectId;
        await ensureSessionForActiveProject();
        fitAll();
        const inst = getActiveTab()?.termInstance;
        if (inst) {
          inst.focus();
          inst.refresh(0, inst.rows - 1);
        }
        // Rodada pós-descarte de splash screen para garantir visibilidade contínua do cursor
        scheduleTimer(() => {
          fitAll();
          const tab = getActiveTab();
          if (tab?.termInstance) {
            tab.termInstance.focus();
            tab.termInstance.refresh(0, tab.termInstance.rows - 1);
          }
        }, 550);
      }, 80);
    } else {
      isMounted = true;
    }
  });

  onDestroy(() => {
    if (unsubscribeTheme) unsubscribeTheme();
    if (copyTimeout) clearTimeout(copyTimeout);
    if (insertTimeout) clearTimeout(insertTimeout);
    trackedTimers.forEach((id) => clearTimeout(id));
    trackedTimers.clear();
    if (activeResizeCleanup) {
      activeResizeCleanup();
      activeResizeCleanup = null;
    }
    if (resizeObserver) resizeObserver.disconnect();
    allTabs.forEach((t) => {
      if (t.unlisten) t.unlisten();
      if (exitUnlistenBySession[t.id]) {
        exitUnlistenBySession[t.id]();
        delete exitUnlistenBySession[t.id];
      }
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
  <!-- xterm.js Engine (Preservado continuamente no DOM) -->
  <div class="xterm-engine-wrapper">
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

          <div class="action-divider"></div>

          <!-- Opt-out do modo lazy -->
          <button
            class="action-btn lazy-toggle"
            class:off={!lazySuspendEnabled}
            title={lazySuspendEnabled
              ? "Lazy ligado: sessões ociosas são suspensas ao fechar (economiza memória)"
              : "Lazy desligado: sessões ociosas continuam vivas ao fechar"}
            on:click={toggleLazySuspend}
          >
            <span>Lazy</span>
          </button>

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
      </div>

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
          {#if activeExitCode !== null}
            <span class="running-indicator">Encerrado (código {activeExitCode})</span>
          {:else if footerState.showAbort}
            <span class="running-indicator">Em execução...</span>
          {/if}
        </div>
        <div class="footer-actions">
          {#if footerState.showApprove}
            <button
              class="deck-btn quick-approve"
              title="Aprovar confirmação pendente (y)"
              on:click={handleApproveCommand}
            >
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

  .action-btn.lazy-toggle {
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.3px;
    padding: 4px 6px;
  }

  .action-btn.lazy-toggle.off {
    opacity: 0.35;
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
