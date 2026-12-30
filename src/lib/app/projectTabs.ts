import { fsService, isNotUtf8Error } from '../services/fsService';
import { extractFrontmatter } from '../utils/frontmatter';
import { IMAGE_EXTENSIONS } from '../fileIcon';
import type { TabItem } from '../types';

/** Abas do próprio item ou de algo dentro dele, quando é uma pasta. */
export function tabsUnder(tabs: TabItem[], itemPath: string): TabItem[] {
  return tabs.filter(
    (t) => t.path === itemPath || t.path.startsWith(`${itemPath}/`) || t.path.startsWith(`${itemPath}\\`)
  );
}

/**
 * Aponta para o caminho novo as abas do item renomeado ou movido. Altera os próprios objetos,
 * porque uma gravação em espera já guarda a referência à aba.
 */
export function remapTabPaths(tabs: TabItem[], oldPath: string, newPath: string): void {
  for (const t of tabsUnder(tabs, oldPath)) {
    t.path = newPath + t.path.slice(oldPath.length);
    t.title = t.path.split(/[/\\]/).pop() || t.title;
  }
}

export async function restoreProjectTabs(
  savedTabs: TabItem[] | undefined | null,
  savedActiveId: string | null | undefined
): Promise<{ tabs: TabItem[]; activeTabId: string | null; notUtf8: string[] }> {
  if (!savedTabs || savedTabs.length === 0) {
    return { tabs: [], activeTabId: null, notUtf8: [] };
  }
  const loadedTabs: TabItem[] = [];
  const notUtf8: string[] = [];
  for (const item of savedTabs) {
    // Se a aba já existe na memória da sessão, preserva seu conteúdo e estado dirty
    if (item.isDirty || (item.content !== undefined && item.content !== null && item.content !== '')) {
      loadedTabs.push(item);
    } else if (item.path) {
      try {
        const lower = (item.title || '').toLowerCase();
        const ext = lower.split('.').pop() || '';
        const isImg = IMAGE_EXTENSIONS.has(ext);
        let content = '';
        if (isImg) {
          content = await fsService.readFileBase64(item.path);
        } else {
          content = await fsService.readTextFile(item.path);
        }
        const diskContent = isImg ? undefined : content;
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
          frontmatter,
          diskContent
        });
      } catch (err) {
        // Arquivo movido ou inacessível é ignorado; o que não é UTF-8 volta para o aviso
        if (isNotUtf8Error(err)) notUtf8.push(item.title);
      }
    }
  }
  const activeTabId =
    savedActiveId && loadedTabs.some((t) => t.id === savedActiveId)
      ? savedActiveId
      : (loadedTabs[0]?.id || null);
  return { tabs: loadedTabs, activeTabId, notUtf8 };
}
