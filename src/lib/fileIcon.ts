import { FileText, FileCode, FileCode2, FileJson, FileQuestion, Image, File } from 'lucide-svelte';
import VeuMdIcon from './components/VeuMdIcon.svelte';

export const IMAGE_EXTENSIONS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'bmp', 'ico'
]);

export const BINARY_EXTENSIONS = new Set([
  'tiff', 'psd',
  'zip', 'rar', '7z', 'tar', 'gz', 'bz2',
  'exe', 'dll', 'so', 'dylib', 'bin', 'iso', 'apk', 'msi',
  'pdf', 'docx', 'xlsx', 'pptx',
  'mp3', 'wav', 'ogg', 'flac', 'aac',
  'mp4', 'mkv', 'avi', 'mov', 'webm', 'flv',
  'woff', 'woff2', 'ttf', 'otf', 'eot'
]);

const STYLE_EXTENSIONS = ['css', 'scss', 'sass', 'less'];
const SCRIPT_EXTENSIONS = ['js', 'jsx', 'ts', 'tsx', 'mjs', 'cjs', 'mts', 'cts'];
const JS_YELLOW_EXTENSIONS = ['js', 'jsx', 'mjs', 'cjs'];
const TS_BLUE_EXTENSIONS = ['ts', 'tsx', 'mts', 'cts'];

export function getFileIcon(ext?: string | null) {
  if (!ext) return FileQuestion;
  const lower = ext.toLowerCase();

  // 1. Markdown (.md, .markdown) — Ícone oficial Material Markdown
  if (lower === 'md' || lower === 'markdown') return VeuMdIcon;

  // 2. HTML
  if (lower === 'html' || lower === 'htm') return FileCode;

  // 3. JSON
  if (lower === 'json' || lower === 'jsonc') return FileJson;

  // 4. Estilos (CSS, SCSS, LESS)
  if (STYLE_EXTENSIONS.includes(lower)) return FileCode;

  // 5. Scripts (JS, TS, JSX, TSX, MJS, CJS)
  if (SCRIPT_EXTENSIONS.includes(lower)) return FileCode2;

  // 6. Imagens e Vetores SVG
  if (IMAGE_EXTENSIONS.has(lower)) return Image;

  // 7. Texto comum
  if (lower === 'txt' || lower === 'log') return FileText;

  // 8. Binários conhecidos (não editáveis)
  if (BINARY_EXTENSIONS.has(lower)) return File;

  // 9. Outros arquivos texto (formato indefinido / não mapeado)
  return FileQuestion;
}

export function getFileIconColor(ext?: string | null): string {
  if (!ext) return 'var(--veu-text-color)';
  const lower = ext.toLowerCase();
  if (lower === 'md' || lower === 'markdown') return '#ab47bc';
  if (lower === 'html' || lower === 'htm') return '#f97316';
  if (lower === 'json' || lower === 'jsonc') return '#facc15';
  if (STYLE_EXTENSIONS.includes(lower)) return '#38bdf8';
  if (JS_YELLOW_EXTENSIONS.includes(lower)) return '#fde047';
  if (TS_BLUE_EXTENSIONS.includes(lower)) return '#60a5fa';
  if (IMAGE_EXTENSIONS.has(lower)) return '#a78bfa';
  if (BINARY_EXTENSIONS.has(lower)) return 'rgba(127, 127, 127, 0.4)';
  return 'var(--veu-text-color)';
}

export function isViewable(ext?: string | null): boolean {
  if (!ext) return true;
  const lower = ext.toLowerCase();
  if (IMAGE_EXTENSIONS.has(lower)) return true;
  return !BINARY_EXTENSIONS.has(lower);
}
