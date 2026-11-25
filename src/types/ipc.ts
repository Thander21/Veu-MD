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

export interface SpecRefViolation {
  file_path: string;
  line_number: number;
  symbol: string;
}

export type TestRunnerStatus =
  | 'idle'
  | 'running'
  | 'passed'
  | 'failed'
  | 'timeout'
  | 'not_detected'
  | 'cancelled';

export interface GuardrailVerificationResult {
  project_id: string;
  overall_status: 'running' | 'passed' | 'failed';
  spec_ref_mode: 'enforced' | 'advisory';
  spec_ref_violations: SpecRefViolation[];
  spec_ref_note?: string | null;
  test_status: TestRunnerStatus;
  test_command?: string | null;
  test_exit_code?: number | null;
  test_output: string;
  duration_ms: number;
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
    args: { path: string; content: string };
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
  kill_terminal: {
    args: { termId: string };
    return: void;
  };

  // --- File Watcher Commands (watcher_cmd.rs) ---
  watch_file: {
    args: { path: string };
    return: void;
  };
  unwatch_file: {
    args?: Record<string, never>;
    return: void;
  };

  // --- Guardrails & Test Runner Commands (guardrails_cmd.rs) ---
  start_guardrails_verification: {
    args: {
      projectId: string;
      folderPath: string;
      hasLockedTask: boolean;
      lockedTaskId?: string | null;
    };
    return: void;
  };
  cancel_guardrails_verification: {
    args: { projectId: string };
    return: void;
  };
}

export type IpcCommandName = keyof IpcCommandMap;

export async function ipcInvoke<K extends IpcCommandName>(
  command: K,
  ...args: IpcCommandMap[K]['args'] extends Record<string, never> | undefined
    ? [args?: IpcCommandMap[K]['args']]
    : [args: IpcCommandMap[K]['args']]
): Promise<IpcCommandMap[K]['return']> {
  return await invoke<IpcCommandMap[K]['return']>(command, args[0]);
}

export interface IpcError {
  command: string;
  message: string;
  raw?: unknown;
}

/**
 * Converte erros brutos de IPC em mensagens legíveis e padronizadas.
 */
export function formatIpcError(command: string, error: unknown): IpcError {
  let message = 'Erro desconhecido na execução do comando';
  if (typeof error === 'string') {
    message = error;
  } else if (error instanceof Error) {
    message = error.message;
  } else if (error && typeof error === 'object' && 'message' in error) {
    message = String((error as { message: unknown }).message);
  }
  return {
    command,
    message,
    raw: error
  };
}
