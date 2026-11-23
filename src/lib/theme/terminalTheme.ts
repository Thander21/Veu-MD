import type { ThemeConfig } from '../types';

export interface XtermThemePalette {
  foreground: string;
  background: string;
  cursor: string;
  cursorAccent: string;
  selectionBackground: string;
  selectionForeground?: string;
  black: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
  white: string;
  brightBlack: string;
  brightRed: string;
  brightGreen: string;
  brightYellow: string;
  brightBlue: string;
  brightMagenta: string;
  brightCyan: string;
  brightWhite: string;
}

/**
 * Paleta Catppuccin Mocha Oficial para o tema veumd
 */
const VEUMD_PALETTE: XtermThemePalette = {
  background: '#11111b',
  foreground: '#cdd6f4',
  cursor: '#cba6f7',
  cursorAccent: '#11111b',
  selectionBackground: 'rgba(203, 166, 247, 0.35)',
  selectionForeground: '#ffffff',
  black: '#45475a',
  red: '#f38ba8',
  green: '#a6e3a1',
  yellow: '#f9e2af',
  blue: '#89b4fa',
  magenta: '#f5c2e7',
  cyan: '#94e2d5',
  white: '#bac2de',
  brightBlack: '#585b70',
  brightRed: '#f38ba8',
  brightGreen: '#a6e3a1',
  brightYellow: '#f9e2af',
  brightBlue: '#89b4fa',
  brightMagenta: '#f5c2e7',
  brightCyan: '#94e2d5',
  brightWhite: '#a6adc8'
};

/**
 * Paleta Crepúsculo Obsidiana para o tema veu
 */
const VEU_CREPUSCULO_PALETTE: XtermThemePalette = {
  background: '#0e0b16',
  foreground: '#f1f0f7',
  cursor: '#e879f9',
  cursorAccent: '#0e0b16',
  selectionBackground: 'rgba(232, 121, 249, 0.35)',
  selectionForeground: '#ffffff',
  black: '#2b2144',
  red: '#f43f5e',
  green: '#10b981',
  yellow: '#fbbf24',
  blue: '#818cf8',
  magenta: '#e879f9',
  cyan: '#38bdf8',
  white: '#f1f0f7',
  brightBlack: '#4a3b69',
  brightRed: '#fb7185',
  brightGreen: '#34d399',
  brightYellow: '#fde047',
  brightBlue: '#a5b4fc',
  brightMagenta: '#f0abfc',
  brightCyan: '#7dd3fc',
  brightWhite: '#ffffff'
};

/**
 * Paleta Padrão para Temas Claros
 */
const LIGHT_PALETTE: XtermThemePalette = {
  background: '#ffffff',
  foreground: '#0f172a',
  cursor: '#7c3aed',
  cursorAccent: '#ffffff',
  selectionBackground: 'rgba(124, 58, 237, 0.22)',
  selectionForeground: '#0f172a',
  black: '#1e293b',
  red: '#dc2626',
  green: '#16a34a',
  yellow: '#ca8a04',
  blue: '#2563eb',
  magenta: '#9333ea',
  cyan: '#0891b2',
  white: '#64748b',
  brightBlack: '#475569',
  brightRed: '#ef4444',
  brightGreen: '#22c55e',
  brightYellow: '#eab308',
  brightBlue: '#3b82f6',
  brightMagenta: '#a855f7',
  brightCyan: '#06b6d4',
  brightWhite: '#0f172a'
};

/**
 * Computa dinamicamente a paleta completa do xterm adaptada ao tema ativo (Terminal Camaleão)
 */
export function getCamaleaoXtermTheme(theme?: ThemeConfig | null): XtermThemePalette {
  if (!theme) return VEUMD_PALETTE;

  // 1. Temas Canônicos Conhecidos
  if (theme.id === 'veumd') return VEUMD_PALETTE;
  if (theme.id === 'veu') return VEU_CREPUSCULO_PALETTE;

  const isDark = theme.isDark ?? true;
  if (!isDark) {
    const accent = theme.h1?.color || theme.link?.color || '#7c3aed';
    return {
      ...LIGHT_PALETTE,
      background: theme.bgApp || '#ffffff',
      foreground: theme.textColor || '#0f172a',
      cursor: accent,
      selectionBackground: `${accent}33`
    };
  }

  // 2. Temas Escuros Customizados: derivação dinâmica
  const bg = theme.bgApp || '#11111b';
  const fg = theme.textColor || '#cdd6f4';
  const accent = theme.h1?.color || theme.link?.color || '#cba6f7';
  const magenta = theme.h2?.color || '#f5c2e7';
  const blue = theme.h4?.color || '#89b4fa';
  const cyan = theme.h5?.color || '#74c7ec';

  return {
    background: bg,
    foreground: fg,
    cursor: accent,
    cursorAccent: bg,
    selectionBackground: `${accent}40`,
    selectionForeground: '#ffffff',
    black: theme.borderColor || '#313244',
    red: '#f38ba8',
    green: '#a6e3a1',
    yellow: '#f9e2af',
    blue,
    magenta,
    cyan,
    white: fg,
    brightBlack: theme.activeItemBg || '#45475a',
    brightRed: '#f38ba8',
    brightGreen: '#a6e3a1',
    brightYellow: '#f9e2af',
    brightBlue: blue,
    brightMagenta: magenta,
    brightCyan: cyan,
    brightWhite: '#ffffff'
  };
}
