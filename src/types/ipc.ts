import { invoke } from '@tauri-apps/api/core';

/**
 * Contratos e Tipagens Estritas de IPC para o Veu MD (TypeScript ↔ Rust)
 * Espelha rigorosamente os handlers registrados em src-tauri/src/lib.rs
 */

export interface FileNode {
  name: string;
  path: string;
  is_dir: boolean;
  extension?: string | null;
  children?: FileNode[] | null;
}

export interface SearchMatch {
  file_path: string;
  relative_path: string;
  file_name: string;
  line_number: number;
  line_text: string;
  match_start: number;
  match_end: number;
}

export interface IpcCommandMap {
  // --- File System Commands (fs_cmd.rs) ---
  read_dir_tree: {
    args: { path: string };
    return: FileNode[];
  };
  read_text_file: {
    args: { path: string };
    return: string;
  };
  read_file_base64: {
    args: { path: string };
    return: string;
  };
  write_text_file: {
    args: { path: string; content: string; createNew?: boolean; expected?: string };
    return: void;
  };
  create_entry: {
    args: { path: string; isDir: boolean };
    return: void;
  };
  rename_entry: {
    args: { oldPath: string; newPath: string };
    return: void;
  };
  delete_entry: {
    args: { path: string };
    return: void;
  };
  move_entry: {
    args: { sourcePath: string; destinationFolder: string };
    return: string;
  };
  duplicate_entry: {
    args: { path: string };
    return: string;
  };
  reveal_in_explorer: {
    args: { path: string };
    return: void;
  };
  get_git_status: {
    args: { folderPath: string };
    return: Array<{
      path: string;
      status: string;
      staged: boolean;
    }>;
  };
  get_workspace_diff: {
    args: { folderPath: string };
    return: Array<{
      path: string;
      status: string;
      additions: number;
      deletions: number;
      diff: string;
    }>;
  };
  rollback_file_changes: {
    args: { folderPath: string; filePath: string };
    return: void;
  };
  save_image_asset: {
    args: { baseDir: string; filename: string; base64Data: string };
    return: string;
  };
  search_in_files: {
    args: {
      folderPath: string;
      query: string;
      matchCase?: boolean;
      matchWholeWord?: boolean;
      maxResults?: number;
    };
    return: SearchMatch[];
  };

  // --- Terminal PTY Commands (pty_cmd.rs) ---
  spawn_terminal: {
    args: { termId: string; cwd?: string; shell?: string; cols?: number; rows?: number };
    return: void;
  };
  write_terminal: {
    args: { termId: string; data: string };
    return: void;
  };
  resize_terminal: {
    args: { termId: string; cols: number; rows: number };
    return: void;
  };
  terminal_has_children: {
    args: { termId: string };
    return: boolean;
  };
  kill_terminal: {
    args: { termId: string };
    return: void;
  };

  // --- File Watcher Commands (watcher_cmd.rs) ---
  watch_file: {
    args: { path: string; secondary?: string };
    return: void;
  };
  unwatch_file: {
    args?: Record<string, never>;
    return: void;
  };
}

type IpcCommandName = keyof IpcCommandMap;

export async function ipcInvoke<K extends IpcCommandName>(
  command: K,
  ...args: IpcCommandMap[K]['args'] extends Record<string, never> | undefined
    ? [args?: IpcCommandMap[K]['args']]
    : [args: IpcCommandMap[K]['args']]
): Promise<IpcCommandMap[K]['return']> {
  return await invoke<IpcCommandMap[K]['return']>(command, args[0]);
}

