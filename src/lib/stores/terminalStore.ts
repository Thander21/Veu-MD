/**
 * Terminal Veu - Contratos IPC do Terminal (pty_cmd.rs)
 */
import { invoke } from '@tauri-apps/api/core';
import type { IpcCommandMap } from '../../types/ipc';
import { applyMarker, isConfirmedIdle, noteWrite, unconfirmedShell, type ShellState } from '../utils/shellState';

const shells = new Map<string, ShellState>();

export function trackShell(termId: string): void {
  shells.set(termId, unconfirmedShell(termId));
}

export function forgetShell(termId: string): void {
  shells.delete(termId);
}

/** Registra um marcador do shell e informa se ele está parado no prompt. */
export function noteShellMarker(termId: string, payload: string): boolean {
  const shell = shells.get(termId);
  if (shell) shells.set(termId, applyMarker(shell, payload));
  return isShellIdle(termId);
}

/** O shell ainda não chegou ao primeiro prompt, ou nem foi iniciado. */
export function isShellStarting(termId: string): boolean {
  return !shells.get(termId)?.started;
}

export function isShellIdle(termId: string): boolean {
  const shell = shells.get(termId);
  return !!shell && isConfirmedIdle(shell);
}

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
  const shell = shells.get(termId);
  if (shell) shells.set(termId, noteWrite(shell, data));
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

/** Sem resposta do sistema, considera que há processos: na dúvida a sessão é mantida. */
export async function terminalHasChildrenIpc(termId: string): Promise<boolean> {
  const args: IpcCommandMap['terminal_has_children']['args'] = { termId };
  return invoke<boolean>('terminal_has_children', args).catch(() => true);
}

export async function killTerminalIpc(termId: string): Promise<void> {
  const args: IpcCommandMap['kill_terminal']['args'] = {
    termId
  };
  return invoke('kill_terminal', args);
}
