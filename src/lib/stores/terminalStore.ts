/**
 * Terminal Veu - Contratos IPC do Terminal (pty_cmd.rs)
 */
import { invoke } from '@tauri-apps/api/core';
import type { IpcCommandMap } from '../../types/ipc';

export async function spawnTerminalIpc(
  termId: string,
  cwd?: string,
  shell?: string,
  cols?: number,
  rows?: number
): Promise<void> {
  const args: IpcCommandMap['spawn_terminal']['args'] = {
    termId,
    cwd,
    shell,
    cols,
    rows
  };
  return invoke('spawn_terminal', args);
}

export async function writeTerminalIpc(termId: string, data: string): Promise<void> {
  const args: IpcCommandMap['write_terminal']['args'] = {
    termId,
    data
  };
  return invoke('write_terminal', args);
}

export async function resizeTerminalIpc(
  termId: string,
  cols: number,
  rows: number
): Promise<void> {
  const args: IpcCommandMap['resize_terminal']['args'] = {
    termId,
    cols,
    rows
  };
  return invoke('resize_terminal', args);
}

export async function killTerminalIpc(termId: string): Promise<void> {
  const args: IpcCommandMap['kill_terminal']['args'] = {
    termId
  };
  return invoke('kill_terminal', args);
}
