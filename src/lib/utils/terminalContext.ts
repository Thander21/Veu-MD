/**
 * Remove sequências de escape ANSI para inspeção limpa de prompts no stdout do PTY.
 */
export function stripAnsiSequences(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*(\x07|\x1b\\)/g, '');
}

export type AiCliId = 'claude' | 'agy' | 'muse' | 'codex';

export interface AiCliLaunchConfig {
  id: AiCliId;
  name: string;
  normalCmd: string;
  fullPermissionCmd: string;
  warningNote: string;
}

export const AI_CLI_LAUNCH_MODES: Record<AiCliId, AiCliLaunchConfig> = {
  claude: {
    id: 'claude',
    name: 'Claude Code',
    normalCmd: 'claude',
    fullPermissionCmd: 'claude --dangerously-skip-permissions',
    warningNote:
      'Cuidado: o modo Full Permission ignora confirmações de segurança e permite que a IA execute comandos e altere arquivos automaticamente no workspace.',
  },
  agy: {
    id: 'agy',
    name: 'Antigravity CLI',
    normalCmd: 'agy',
    fullPermissionCmd: 'agy --dangerously-skip-permissions',
    warningNote:
      'Cuidado: o modo Full Permission ignora confirmações de segurança e permite que a IA execute comandos e altere arquivos automaticamente no workspace.',
  },
  muse: {
    id: 'muse',
    name: 'Muse Code',
    normalCmd: 'muse',
    fullPermissionCmd: 'muse --yolo',
    warningNote:
      'Cuidado: o modo Full Permission (--yolo) ignora confirmações de segurança e executa ações e comandos diretamente sem pedir aprovação.',
  },
  codex: {
    id: 'codex',
    name: 'OpenAI Codex',
    normalCmd: 'codex',
    fullPermissionCmd: 'codex --dangerously-bypass-approvals-and-sandbox',
    warningNote:
      'Cuidado: o modo Full Permission desativa aprovações e sandbox, permitindo execução irrestrita de comandos e alterações no sistema.',
  },
};

const CONFIRMATION_PATTERN =
  /\[y\/N\]|\(y\/n\)|\[Y\/n\]|\(\?\/h\)|Aprovar\?|Confirmar\?|Continue\?|Proceed\?|Confirm\?/i;

const SHELL_PROMPT_IDLE_PATTERNS = [
  /PS\s+[A-Za-z]:\\[^\n]*>\s*$/,
  /PS\s+[^\n]*>\s*$/,
  /^[A-Za-z]:\\[^\n]*>\s*$/m,
  /[$#%❯➜]\s*$/,
];

/**
 * Detecta se a cauda recente do stdout contém prompt explícito de confirmação aguardando retorno.
 */
export function detectConfirmationPrompt(rawTail: string): boolean {
  if (!rawTail || !rawTail.trim()) return false;
  const clean = stripAnsiSequences(rawTail).replace(/\r/g, '');
  const lines = clean
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return false;
  const recent = lines.slice(-4).join('\n');
  return CONFIRMATION_PATTERN.test(recent);
}

/**
 * Detecta se a saída retornou a um prompt ocioso de shell (PowerShell, CMD, Bash/Zsh).
 */
export function detectPromptIdle(rawTail: string): boolean {
  if (!rawTail) return false;
  const clean = stripAnsiSequences(rawTail).replace(/\r/g, '');
  const lines = clean.split('\n');
  const lastNonEmpty = [...lines].reverse().find((l) => l.trim().length > 0) || '';
  if (!lastNonEmpty) return false;
  return SHELL_PROMPT_IDLE_PATTERNS.some((pattern) => pattern.test(lastNonEmpty));
}

export interface FooterActionsInput {
  hasPendingDecision: boolean;
  stdoutTail: string;
  isCommandRunning: boolean;
}

export interface FooterActionsState {
  showApprove: boolean;
  showAbort: boolean;
  showClear: boolean;
}

/**
 * Resolve visibilidade contextual dos botões de rodapé do terminal.
 * - Aprovar: visível apenas quando há decisão pendente ou prompt de confirmação no stdout.
 * - Abortar: visível apenas enquanto um comando está em execução.
 * - Limpar: sempre visível no rodapé.
 */
export function resolveFooterActionsState(input: FooterActionsInput): FooterActionsState {
  const showApprove =
    Boolean(input.hasPendingDecision) || detectConfirmationPrompt(input.stdoutTail);
  const showAbort = Boolean(input.isCommandRunning);
  return {
    showApprove,
    showAbort,
    showClear: true,
  };
}

/**
 * Decide se o terminal deve manter a rolagem ancorada ao rodapé após escrita ou resize.
 * Preserva a leitura manual quando o usuário rolou para cima e não interfere em TUI (buffer alternate).
 */
export function shouldKeepScrollAtBottom(
  bufferType: string,
  viewportY: number,
  baseY: number
): boolean {
  if (bufferType === 'alternate') return false;
  return viewportY >= baseY - 1;
}
