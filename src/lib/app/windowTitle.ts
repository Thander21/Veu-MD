import { getCurrentWindow } from '@tauri-apps/api/window';

export async function updateWindowTitle(title?: string, isDirty?: boolean, projectName?: string) {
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
