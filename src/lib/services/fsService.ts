import { ipcInvoke, type FileNode, type SearchMatch } from '../../types/ipc';

/** O backend recusou ler o arquivo porque ele não está em UTF-8. */
export function isNotUtf8Error(err: unknown): boolean {
  return String(err).startsWith('NOT_UTF8:');
}

/** O backend recusou gravar porque o arquivo não tem mais o texto que o app conhecia. */
export function isChangedOnDiskError(err: unknown): boolean {
  return String(err).startsWith('CHANGED_ON_DISK:');
}

export const fsService = {
  async searchInFiles(
    folderPath: string,
    query: string,
    matchCase = false,
    matchWholeWord = false,
    maxResults = 500
  ): Promise<SearchMatch[]> {
    return await ipcInvoke('search_in_files', {
      folderPath,
      query,
      matchCase,
      matchWholeWord,
      maxResults
    });
  },
  async readDirTree(path: string): Promise<FileNode[]> {
    return await ipcInvoke('read_dir_tree', { path });
  },

  async readTextFile(path: string): Promise<string> {
    return await ipcInvoke('read_text_file', { path });
  },

  async readFileBase64(path: string): Promise<string> {
    return await ipcInvoke('read_file_base64', { path });
  },

  async writeTextFile(
    path: string,
    content: string,
    options: { createNew?: boolean; expected?: string } = {}
  ): Promise<void> {
    await ipcInvoke('write_text_file', { path, content, ...options });
  },

  async createEntry(path: string, isDir: boolean): Promise<void> {
    await ipcInvoke('create_entry', { path, isDir });
  },

  async renameEntry(oldPath: string, newPath: string): Promise<void> {
    await ipcInvoke('rename_entry', { oldPath, newPath });
  },

  async deleteEntry(path: string): Promise<void> {
    await ipcInvoke('delete_entry', { path });
  },

  async moveEntry(sourcePath: string, destinationFolder: string): Promise<string> {
    return await ipcInvoke('move_entry', { sourcePath, destinationFolder });
  },

  async duplicateEntry(path: string): Promise<string> {
    return await ipcInvoke('duplicate_entry', { path });
  },

  async revealInExplorer(path: string): Promise<void> {
    await ipcInvoke('reveal_in_explorer', { path });
  },

  async saveImageAsset(baseDir: string, filename: string, base64Data: string): Promise<string> {
    return await ipcInvoke('save_image_asset', { baseDir, filename, base64Data });
  },

  async watchFile(path: string, secondary?: string): Promise<void> {
    await ipcInvoke('watch_file', { path, secondary });
  },

  async unwatchFile(): Promise<void> {
    await ipcInvoke('unwatch_file');
  },

  async getGitStatus(folderPath: string): Promise<Array<{
    path: string;
    status: string;
    staged: boolean;
  }>> {
    return await ipcInvoke('get_git_status', { folderPath });
  },

  async getWorkspaceDiff(folderPath: string): Promise<Array<{
    path: string;
    status: string;
    additions: number;
    deletions: number;
    diff: string;
  }>> {
    return await ipcInvoke('get_workspace_diff', { folderPath });
  },

  async rollbackFileChanges(folderPath: string, filePath: string): Promise<void> {
    await ipcInvoke('rollback_file_changes', { folderPath, filePath });
  }
};
