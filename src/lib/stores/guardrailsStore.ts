import { get, writable } from 'svelte/store';
import type {
  GuardrailVerificationResult,
  SpecRefViolation,
  TestRunnerStatus
} from '../../types/ipc';
import { guardrailsService } from '../services/guardrailsService';
import { taskLockStore } from './taskLockStore';

export interface ProjectGuardrailState {
  projectId: string;
  overallStatus: 'idle' | 'running' | 'passed' | 'failed';
  specRefMode: 'enforced' | 'advisory';
  specRefViolations: SpecRefViolation[];
  specRefNote: string | null;
  testStatus: TestRunnerStatus;
  testCommand: string | null;
  testExitCode: number | null;
  testOutput: string;
  durationMs: number;
  lastRunAt: number | null;
}

export function createInitialProjectGuardrailState(projectId: string): ProjectGuardrailState {
  return {
    projectId,
    overallStatus: 'idle',
    specRefMode: 'advisory',
    specRefViolations: [],
    specRefNote: null,
    testStatus: 'idle',
    testCommand: null,
    testExitCode: null,
    testOutput: '',
    durationMs: 0,
    lastRunAt: null
  };
}

const DEBOUNCE_MS = 2000;
const MAX_CLI_OUTPUT_LINES = 60;

/**
 * Formata violações de SPEC-REF e saída truncada do test runner (últimas 60 linhas)
 * para injeção direta no stdin da CLI ativa.
 * SPEC-REF: TELEM-03
 */
export function formatFailureForCli(
  state: ProjectGuardrailState,
  lockedTaskId?: string | null
): string {
  const sections: string[] = [];
  sections.push(
    `[GUARDRAILS - FALHA DE VERIFICAÇÃO${lockedTaskId ? ` | ${lockedTaskId}` : ''}]`
  );

  if (state.specRefMode === 'enforced' && state.specRefViolations.length > 0) {
    sections.push('Violações de rastreabilidade SPEC-REF (adicione comentário `SPEC-REF: <ID>` acima dos símbolos):');
    for (const v of state.specRefViolations) {
      sections.push(`- ${v.file_path}:${v.line_number} (${v.symbol})`);
    }
  }

  if (state.testStatus === 'failed' || state.testStatus === 'timeout') {
    const cmdLabel = state.testCommand ? ` (${state.testCommand})` : '';
    const exitLabel =
      state.testStatus === 'timeout'
        ? 'TIMEOUT (>120s)'
        : `exit code ${state.testExitCode ?? 'desconhecido'}`;
    sections.push(`Falha no Test Runner${cmdLabel} — ${exitLabel}:`);

    const lines = state.testOutput ? state.testOutput.split(/\r?\n/) : [];
    const tail = lines.slice(-MAX_CLI_OUTPUT_LINES).join('\n').trim();
    if (tail) {
      sections.push('```');
      sections.push(tail);
      sections.push('```');
    }
  }

  sections.push('INSTRUÇÃO: Corrija exclusivamente as falhas acima mantendo a aderência à especificação e revalide os testes.');
  return sections.join('\n') + '\n';
}

function createGuardrailsStore() {
  const { subscribe, update } = writable<Record<string, ProjectGuardrailState>>({});
  const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();

  function ensureProject(
    map: Record<string, ProjectGuardrailState>,
    projectId: string
  ): ProjectGuardrailState {
    return map[projectId] ?? createInitialProjectGuardrailState(projectId);
  }

  async function runNow(projectId: string, folderPath: string): Promise<void> {
    if (!projectId || !folderPath) return;

    const existingTimer = debounceTimers.get(projectId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      debounceTimers.delete(projectId);
    }

    const lockedTask = get(taskLockStore);
    const hasLockedTask = Boolean(lockedTask);
    const lockedTaskId = lockedTask?.id ?? null;

    update((map) => {
      const current = ensureProject(map, projectId);
      return {
        ...map,
        [projectId]: {
          ...current,
          overallStatus: 'running',
          testStatus: 'running',
          specRefMode: hasLockedTask ? 'enforced' : 'advisory'
        }
      };
    });

    try {
      await guardrailsService.startVerification({
        projectId,
        folderPath,
        hasLockedTask,
        lockedTaskId
      });
    } catch (err) {
      update((map) => {
        const current = ensureProject(map, projectId);
        return {
          ...map,
          [projectId]: {
            ...current,
            overallStatus: 'failed',
            testStatus: 'failed',
            testOutput: err instanceof Error ? err.message : String(err),
            lastRunAt: Date.now()
          }
        };
      });
    }
  }

  function scheduleVerification(projectId: string, folderPath: string): void {
    if (!projectId || !folderPath) return;

    const existingTimer = debounceTimers.get(projectId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(() => {
      debounceTimers.delete(projectId);
      void runNow(projectId, folderPath);
    }, DEBOUNCE_MS);

    debounceTimers.set(projectId, timer);
  }

  function applyResult(result: GuardrailVerificationResult): void {
    update((map) => ({
      ...map,
      [result.project_id]: {
        projectId: result.project_id,
        overallStatus: result.overall_status,
        specRefMode: result.spec_ref_mode,
        specRefViolations: result.spec_ref_violations,
        specRefNote: result.spec_ref_note ?? null,
        testStatus: result.test_status,
        testCommand: result.test_command ?? null,
        testExitCode: result.test_exit_code ?? null,
        testOutput: result.test_output,
        durationMs: result.duration_ms,
        lastRunAt: Date.now()
      }
    }));
  }

  function cancelProject(projectId: string): void {
    if (!projectId) return;
    const existingTimer = debounceTimers.get(projectId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      debounceTimers.delete(projectId);
    }
    void guardrailsService.cancelVerification(projectId).catch(() => {});
    update((map) => {
      const next = { ...map };
      delete next[projectId];
      return next;
    });
  }

  return {
    subscribe,
    scheduleVerification,
    runNow,
    applyResult,
    cancelProject
  };
}

export const guardrailsStore = createGuardrailsStore();
