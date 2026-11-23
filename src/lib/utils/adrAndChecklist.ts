export interface DecisionOption {
  label: string;
  value: string;
}

export interface ParsedDecisionPrompt {
  id: string;
  question: string;
  options: DecisionOption[];
  rawSnippet: string;
}

export interface AdrEntry {
  question: string;
  choice: string;
  rationale?: string;
  timestamp?: string;
}

/**
 * Remove sequências de escape ANSI para inspeção limpa de prompts no stdout do PTY.
 */
export function stripAnsiSequences(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*(\x07|\x1b\\)/g, '');
}

/**
 * Detecta perguntas interativas ou listas numeradas de escolha no stdout do PTY.
 * SPEC-REF: ADR-01
 */
export function parseTerminalDecisionPrompt(rawChunk: string): ParsedDecisionPrompt | null {
  if (!rawChunk || !rawChunk.trim()) return null;

  const clean = stripAnsiSequences(rawChunk).replace(/\r/g, '');
  const lines = clean
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) return null;

  const tail = lines.slice(-12);

  // 1. Detectar opções numeradas consecutivas (ex: "1. Opção A", "2) Opção B")
  const optionLines: { index: number; num: string; label: string }[] = [];
  for (let i = 0; i < tail.length; i++) {
    const m = tail[i].match(/^(\d{1,2})[.)]\s+(.+)$/);
    if (m) {
      optionLines.push({ index: i, num: m[1], label: m[2].trim() });
    }
  }

  if (optionLines.length >= 2) {
    const firstOptIdx = optionLines[0].index;
    const questionLine =
      firstOptIdx > 0
        ? tail[firstOptIdx - 1]
        : 'Selecione uma opção para a CLI:';

    return {
      id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      question: questionLine,
      options: optionLines.map((o) => ({
        label: `${o.num}. ${o.label}`,
        value: o.num
      })),
      rawSnippet: tail.join('\n')
    };
  }

  // 2. Detectar prompts de confirmação explícitos ou pergunta bloqueante no fim do stream
  const lastLine = tail[tail.length - 1];
  if (
    /\[y\/N\]|\(y\/n\)|\[Y\/n\]|\(\?\/h\)|Confirmar\?|Aprovar\?/i.test(lastLine)
  ) {
    return {
      id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      question: lastLine,
      options: [
        { label: 'Sim (y)', value: 'y' },
        { label: 'Não (n)', value: 'n' }
      ],
      rawSnippet: tail.join('\n')
    };
  }

  if (lastLine.endsWith('?') && lastLine.length >= 8 && lastLine.length <= 240) {
    return {
      id: `dec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      question: lastLine,
      options: [],
      rawSnippet: tail.join('\n')
    };
  }

  return null;
}

/**
 * Grava uma entrada estruturada sob `## Decisões Tomadas` na `spec.md` sem duplicar o cabeçalho
 * e preservando todas as seções GFM existentes.
 * SPEC-REF: ADR-04
 */
export function appendAdrToSpecMarkdown(specContent: string, entry: AdrEntry): string {
  const ts = entry.timestamp || new Date().toISOString().slice(0, 16).replace('T', ' ');
  const rationaleText = entry.rationale?.trim() || 'Confirmado via Terminal Decision Card.';

  const block = [
    `### [${ts}] — ${entry.question.trim()}`,
    `- **Decisão**: ${entry.choice.trim()}`,
    `- **Justificativa**: ${rationaleText}`,
    ''
  ].join('\n');

  const headingRegex = /^##\s+Decisões Tomadas\b.*$/m;
  const match = headingRegex.exec(specContent);

  if (!match) {
    const trimmed = specContent.replace(/\s+$/, '');
    const sep = trimmed.length > 0 ? '\n\n---\n\n' : '';
    return `${trimmed}${sep}## Decisões Tomadas\n\n${block}`;
  }

  const afterHeadingIdx = match.index + match[0].length;
  const rest = specContent.slice(afterHeadingIdx);
  const nextSectionMatch = /\n##\s+/.exec(rest);

  if (!nextSectionMatch) {
    const base = specContent.replace(/\s+$/, '');
    return `${base}\n\n${block}`;
  }

  const insertAt = afterHeadingIdx + nextSectionMatch.index;
  const before = specContent.slice(0, insertAt).replace(/\s+$/, '');
  const after = specContent.slice(insertAt).replace(/^\n+/, '');
  return `${before}\n\n${block}\n${after}`;
}

/**
 * Marca `- [ ]` como `- [x]` na linha correspondente da tarefa em `tasks.md` preservando o GFM ao redor.
 * SPEC-REF: SYNC-01
 */
export function markTaskCompletedInMarkdown(
  tasksContent: string,
  taskId: string,
  taskTitle?: string
): { updated: string; changed: boolean } {
  if (!tasksContent || (!taskId && !taskTitle)) {
    return { updated: tasksContent, changed: false };
  }

  const eol = tasksContent.includes('\r\n') ? '\r\n' : '\n';
  const lines = tasksContent.split(/\r?\n/);
  const escapedId = taskId
    ? taskId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    : '';
  const idRegex = escapedId
    ? new RegExp(`^(\\s*[-*+]\\s+)\\[\\s\\](\\s+(?:\\*\\*)?${escapedId}\\b)`, 'i')
    : null;

  let changed = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const matchesId = idRegex ? idRegex.test(line) : false;
    const matchesTitle =
      !matchesId &&
      Boolean(taskTitle) &&
      /^\s*[-*+]\s+\[\s\]\s+/.test(line) &&
      line.toLowerCase().includes(taskTitle!.trim().toLowerCase());

    if (matchesId || matchesTitle) {
      lines[i] = line.replace(/^(\s*[-*+]\s+)\[\s\]/, '$1[x]');
      changed = true;
      break;
    }
  }

  return {
    updated: changed ? lines.join(eol) : tasksContent,
    changed
  };
}

/**
 * Resolve o caminho da `spec.md` irmã de `tasks.md` (ou uma aba `spec.md` aberta como fallback).
 * SPEC-REF: ADR-04
 */
export function resolveSiblingSpecPath(
  sourceFilePath?: string | null,
  openTabPaths: string[] = []
): string | null {
  if (sourceFilePath) {
    const normalized = sourceFilePath.replace(/\\/g, '/');
    if (/\/tasks\.md$/i.test(normalized)) {
      return sourceFilePath.replace(/tasks\.md$/i, 'spec.md');
    }
    if (/\/spec\.md$/i.test(normalized)) {
      return sourceFilePath;
    }
  }

  const openSpec = openTabPaths.find((p) => /(?:^|[\\/])spec\.md$/i.test(p));
  return openSpec || null;
}
