import { Terminal, type ITheme } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { CanvasAddon } from '@xterm/addon-canvas';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import '@xterm/xterm/css/xterm.css';
import { hasMod } from '../utils/keyboard';

export interface VeuClipboardDeps {
  writeText: (text: string) => void;
  notifyCopied: () => void;
}

export async function waitForTerminalContainer(
  id: string,
  containers: Record<string, HTMLDivElement>,
  rootEl: HTMLDivElement | null | undefined
): Promise<HTMLDivElement | null> {
  let container: HTMLDivElement | null | undefined = containers[id];
  let retries = 0;
  while ((!container || container.clientWidth === 0 || container.clientHeight === 0) && retries < 40) {
    await new Promise((r) => setTimeout(r, 25));
    container = containers[id];
    if (!container && rootEl) {
      const found = rootEl.querySelector(`[data-term-id="${id}"]`) as HTMLDivElement | null;
      if (found) {
        container = found;
        containers[id] = found;
      }
    }
    retries++;
  }
  if (!container && rootEl) {
    const found = rootEl.querySelector(`[data-term-id="${id}"]`) as HTMLDivElement | null;
    if (found) {
      container = found;
      containers[id] = found;
    }
  }
  return container || null;
}

export function createVeuTerminal(termTheme: ITheme): { term: Terminal; unicode11: Unicode11Addon | undefined } {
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

  return { term, unicode11 };
}

export function attachVeuKeyHandler(term: Terminal, deps: VeuClipboardDeps): void {
  // Manipulador de atalhos de teclado (Ctrl+V para colar, Ctrl+C para copiar com seleção)
  term.attachCustomKeyEventHandler((event: KeyboardEvent) => {
    if (event.type === "keydown") {
      // Ctrl + V ou Cmd + V: Colar da área de transferência
      if (
        hasMod(event) &&
        !event.altKey &&
        (event.key === "v" || event.key === "V")
      ) {
        navigator.clipboard
          .readText()
          .then((text) => {
            if (text) {
              deps.writeText(text);
            }
          })
          .catch(() => {});
        return false; // Previne envio de \x16 (SYN) para o ConPTY
      }

      // Ctrl + Shift + V: Colar da área de transferência (atalho padrão terminal)
      if (
        hasMod(event) &&
        event.shiftKey &&
        (event.key === "v" || event.key === "V")
      ) {
        navigator.clipboard
          .readText()
          .then((text) => {
            if (text) {
              deps.writeText(text);
            }
          })
          .catch(() => {});
        return false;
      }

      // Ctrl + C ou Cmd + C: Copiar se houver seleção no terminal
      if (
        hasMod(event) &&
        !event.altKey &&
        (event.key === "c" || event.key === "C")
      ) {
        if (term.hasSelection()) {
          const sel = term.getSelection();
          if (sel) {
            navigator.clipboard
              .writeText(sel)
              .then(() => {
                deps.notifyCopied();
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
        hasMod(event) &&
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
}

export function attachTerminalAddons(term: Terminal): { fit: FitAddon; webLinks: WebLinksAddon | undefined } {
  const fit = new FitAddon();
  term.loadAddon(fit);

  // Suporte nativo a links clicáveis (URLs HTTP/HTTPS) no terminal
  let webLinks: WebLinksAddon | undefined;
  try {
    webLinks = new WebLinksAddon();
    term.loadAddon(webLinks);
  } catch {}

  return { fit, webLinks };
}

export function attachRenderAcceleration(
  term: Terminal,
  container: HTMLDivElement,
  fit: FitAddon
): { webgl: WebglAddon | undefined; canvas: CanvasAddon | undefined } {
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

  return { webgl, canvas };
}

export function attachVeuContextMenu(term: Terminal, container: HTMLDivElement, deps: VeuClipboardDeps): void {
  container.addEventListener("contextmenu", async (ev) => {
    ev.preventDefault();
    if (term.hasSelection()) {
      const selectedText = term.getSelection();
      if (selectedText) {
        try {
          await navigator.clipboard.writeText(selectedText);
          deps.notifyCopied();
        } catch {}
      }
    } else {
      try {
        const pasteData = await navigator.clipboard.readText();
        if (pasteData) {
          deps.writeText(pasteData);
        }
      } catch {}
    }
  });
}
