import { ipcInvoke } from '../../types/ipc';

/**
 * Serviço IPC para disparo e cancelamento de verificações determinísticas (SPEC-REF + Test Runner).
 * SPEC-REF: RUNNER-02, TELEM-01
 */
export const guardrailsService = {
  async startVerification(params: {
    projectId: string;
    folderPath: string;
    hasLockedTask: boolean;
    lockedTaskId?: string | null;
  }): Promise<void> {
    return ipcInvoke('start_guardrails_verification', {
      projectId: params.projectId,
      folderPath: params.folderPath,
      hasLockedTask: params.hasLockedTask,
      lockedTaskId: params.lockedTaskId ?? null
    });
  },

  async cancelVerification(projectId: string): Promise<void> {
    return ipcInvoke('cancel_guardrails_verification', { projectId });
  }
};
