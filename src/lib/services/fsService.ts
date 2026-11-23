import { invoke } from '@tauri-apps/api/core';
import type { FileNode } from '../types';
import type { SearchMatch } from '../../types/ipc';

export const fsService = {
  async searchInFiles(
    folderPath: string,
    query: string,
    matchCase = false,
    matchWholeWord = false,
    maxResults = 500
  ): Promise<SearchMatch[]> {
    return await invoke('search_in_files', {
      folderPath,
      query,
      matchCase,
      matchWholeWord,
      maxResults
    });
  },
  async readDirTree(path: string): Promise<FileNode[]> {
    return await invoke('read_dir_tree', { path });
  },

  async readTextFile(path: string): Promise<string> {
    return await invoke('read_text_file', { path });
  },

  async readFileBase64(path: string): Promise<string> {
    return await invoke('read_file_base64', { path });
  },

  async writeTextFile(path: string, content: string): Promise<void> {
    await invoke('write_text_file', { path, content });
  },

  async createEntry(path: string, isDir: boolean): Promise<void> {
    await invoke('create_entry', { path, isDir });
  },

  async renameEntry(oldPath: string, newPath: string): Promise<void> {
    await invoke('rename_entry', { oldPath, newPath });
  },

  async deleteEntry(path: string): Promise<void> {
    await invoke('delete_entry', { path });
  },

  async moveEntry(sourcePath: string, destinationFolder: string): Promise<string> {
    return await invoke('move_entry', { sourcePath, destinationFolder });
  },

  async duplicateEntry(path: string): Promise<string> {
    return await invoke('duplicate_entry', { path });
  },

  async revealInExplorer(path: string): Promise<void> {
    await invoke('reveal_in_explorer', { path });
  },

  async saveImageAsset(baseDir: string, filename: string, base64Data: string): Promise<string> {
    return await invoke('save_image_asset', { baseDir, filename, base64Data });
  },

  async watchFile(path: string): Promise<void> {
    await invoke('watch_file', { path });
  },

  async unwatchFile(): Promise<void> {
    await invoke('unwatch_file');
  },

  async getWorkspaceDiff(folderPath: string): Promise<Array<{
    path: string;
    status: string;
    additions: number;
    deletions: number;
    diff: string;
  }>> {
    return await invoke('get_workspace_diff', { folderPath });
  },

  async rollbackFileChanges(folderPath: string, filePath: string): Promise<void> {
    await invoke('rollback_file_changes', { folderPath, filePath });
  }
};
