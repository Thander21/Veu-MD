import { writable } from 'svelte/store';

export interface LockedTask {
  id: string;
  title: string;
  description?: string;
  allowedScope: string[];
  sourceFilePath?: string;
  startedAt: number;
}

function createTaskLockStore() {
  const { subscribe, set, update } = writable<LockedTask | null>(null);

  return {
    subscribe,
    lockTask: (task: {
      id: string;
      title: string;
      description?: string;
      allowedScope?: string[];
      sourceFilePath?: string;
    }) => {
      set({
        id: task.id,
        title: task.title,
        description: task.description,
        allowedScope: task.allowedScope || [],
        sourceFilePath: task.sourceFilePath,
        startedAt: Date.now()
      });
    },
    unlockTask: () => {
      set(null);
    },
    updateAllowedScope: (scope: string[]) => {
      update((current) => {
        if (!current) return null;
        return { ...current, allowedScope: scope };
      });
    },
    buildScopedPrompt: (task: LockedTask): string => {
      const scopeLines =
        task.allowedScope.length > 0
          ? task.allowedScope.map((f) => `  - ${f}`).join('\n')
          : '  - Conforme especificação em .specs/';

      return `[SDD TASK LOCK - ${task.id}]\nTarefa: ${task.title}\n${task.description ? `Detalhes: ${task.description}\n` : ''}Escopo estrito de arquivos autorizados:\n${scopeLines}\nINVARIANTE: Implemente exclusivamente esta tarefa e não altere nenhum arquivo fora deste escopo.\n`;
    }
  };
}

export const taskLockStore = createTaskLockStore();

export interface ParsedChecklistTask {
  id: string;
  title: string;
  description: string;
  allowedScope: string[];
  sourceFilePath?: string;
}

/**
 * Extrai tarefas pendentes (`- [ ] ...`) de um conteúdo Markdown,
 * identificando automaticamente IDs (ex: T01, TASK-1.2) e arquivos citados entre crases/parênteses como escopo permitido.
 */
export function extractTasksFromMarkdown(markdown: string, sourceFilePath?: string): ParsedChecklistTask[] {
  if (!markdown) return [];
  const lines = markdown.split(/\r?\n/);
  const tasks: ParsedChecklistTask[] = [];
  let autoIdx = 1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^\s*[-*+]\s+\[\s\]\s+(.+)$/);
    if (!match) continue;

    const rawText = match[1].replace(/\*\*/g, '').trim();
    const idMatch = rawText.match(/^((?:T|TASK[-_]?)\d+(?:\.\d+)?)\b\s*[-:—]?\s*(.+)$/i);
    const id = idMatch ? idMatch[1].toUpperCase() : `T${String(autoIdx).padStart(2, '0')}`;
    const title = idMatch ? idMatch[2].trim() : rawText;
    autoIdx++;

    // Coleta sub-itens indentados para compor detalhes e detectar caminhos de arquivo
    const subLines: string[] = [line];
    let j = i + 1;
    while (j < lines.length && (/^\s{2,}/.test(lines[j]) || lines[j].trim() === '')) {
      if (lines[j].trim() !== '') {
        if (/^\s*[-*+]\s+\[[ xX]\]/.test(lines[j])) break;
        subLines.push(lines[j].trim());
      }
      j++;
    }

    const blockText = subLines.join('\n');
    const fileMatches = blockText.match(/[`(]([a-zA-Z0-9_./\\-]+\.[a-zA-Z0-9]+)[`)]/g) || [];
    const allowedScope = Array.from(
      new Set(
        fileMatches
          .map((m) => m.slice(1, -1))
          .filter((p) => !p.startsWith('http') && p.includes('.'))
      )
    );

    tasks.push({
      id,
      title,
      description: subLines.slice(1).join(' ').replace(/\*\*/g, '').trim(),
      allowedScope,
      sourceFilePath
    });
  }

  return tasks;
}
