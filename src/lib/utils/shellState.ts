/**
 * O que se sabe de um shell pelos marcadores que ele mesmo emite (`OSC 133;<tipo>;<id>[;<jobs>]`,
 * instalados por `pty_cmd.rs`). `H`: os ganchos existem. `A`: prompt pronto, com a contagem de
 * jobs. `C`: um comando começou. O shell só é tratado como parado quando ele confirma.
 */
export interface ShellState {
  /** Id da sessão, repetido em cada marcador: a saída de um programa não se passa pelo shell. */
  readonly id: string;
  readonly hooked: boolean;
  readonly atPrompt: boolean;
}

export function unconfirmedShell(id: string): ShellState {
  return { id, hooked: false, atPrompt: false };
}

export function applyMarker(state: ShellState, payload: string): ShellState {
  const [kind, id, jobs] = payload.split(';');
  if (id !== state.id) return state;
  if (kind === 'H') return { ...state, hooked: true };
  if (kind === 'A') return { ...state, atPrompt: jobs === '0' };
  if (kind === 'C') return { ...state, atPrompt: false };
  return state;
}

/** Uma linha enviada pode iniciar um comando antes de o shell avisar. */
export function noteWrite(state: ShellState, data: string): ShellState {
  return /[\r\n]/.test(data) ? { ...state, atPrompt: false } : state;
}

export function isConfirmedIdle(state: ShellState): boolean {
  return state.hooked && state.atPrompt;
}
