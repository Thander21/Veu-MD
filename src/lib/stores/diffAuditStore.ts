import { writable, derived } from 'svelte/store';
import { fsService } from '../services/fsService';

export interface GitStatusItem {
  path: string;
  status: 'modified' | 'added' | 'deleted' | 'untracked' | string;
  staged: boolean;
}

export interface FileDiffItem {
  path: string;
  status: 'modified' | 'added' | 'deleted' | 'untracked' | string;
  additions: number;
  deletions: number;
  diff: string;
}

export interface DiffAuditState {
  statusEntries: GitStatusItem[];
  files: FileDiffItem[];
  totalAdditions: number;
  totalDeletions: number;
  selectedFilePath: string | null;
  isLoading: boolean;
  lastUpdated: number;
}

const initialState: DiffAuditState = {
  statusEntries: [],
  files: [],
  totalAdditions: 0,
  totalDeletions: 0,
  selectedFilePath: null,
  isLoading: false,
  lastUpdated: 0
};

function createDiffAuditStore() {
  const { subscribe, set, update } = writable<DiffAuditState>(initialState);

  return {
    subscribe,
    refreshStatus: async (folderPath: string) => {
      if (!folderPath) {
        set(initialState);
        return [];
      }
      try {
        const rawStatus = await fsService.getGitStatus(folderPath);
        const statusEntries = Array.isArray(rawStatus) ? rawStatus : [];
        update((s) => ({
          ...s,
          statusEntries,
          lastUpdated: Date.now()
        }));
        return statusEntries;
      } catch (err) {
        console.error('Erro ao atualizar status Git:', err);
        return [];
      }
    },

    refresh: async (folderPath: string) => {
      if (!folderPath) {
        set(initialState);
        return [];
      }

      update((s) => ({ ...s, isLoading: true }));
      try {
        const [rawList, statusEntries] = await Promise.all([
          fsService.getWorkspaceDiff(folderPath),
          fsService.getGitStatus(folderPath)
        ]);
        const files: FileDiffItem[] = rawList.map((item) => ({
          path: item.path,
          status: item.status,
          additions: item.additions,
          deletions: item.deletions,
          diff: item.diff
        }));

        const totalAdditions = files.reduce((acc, f) => acc + f.additions, 0);
        const totalDeletions = files.reduce((acc, f) => acc + f.deletions, 0);

        update((s) => {
          let selected = s.selectedFilePath;
          if (files.length === 0) {
            selected = null;
          } else if (!selected || !files.some((f) => f.path === selected)) {
            selected = files[0].path;
          }

          return {
            statusEntries,
            files,
            totalAdditions,
            totalDeletions,
            selectedFilePath: selected,
            isLoading: false,
            lastUpdated: Date.now()
          };
        });

        return files;
      } catch (err) {
        console.error('Erro ao atualizar diff do workspace:', err);
        update((s) => ({ ...s, isLoading: false }));
        return [];
      }
    },

    selectFile: (filePath: string | null) => {
      update((s) => ({ ...s, selectedFilePath: filePath }));
    },

    rollback: async (folderPath: string, filePath: string) => {
      try {
        await fsService.rollbackFileChanges(folderPath, filePath);
        const [rawList, statusEntries] = await Promise.all([
          fsService.getWorkspaceDiff(folderPath),
          fsService.getGitStatus(folderPath)
        ]);
        const files: FileDiffItem[] = rawList.map((item) => ({
          path: item.path,
          status: item.status,
          additions: item.additions,
          deletions: item.deletions,
          diff: item.diff
        }));

        const totalAdditions = files.reduce((acc, f) => acc + f.additions, 0);
        const totalDeletions = files.reduce((acc, f) => acc + f.deletions, 0);

        update((s) => {
          let selected = s.selectedFilePath;
          if (!files.some((f) => f.path === selected)) {
            selected = files[0]?.path || null;
          }
          return {
            ...s,
            statusEntries,
            files,
            totalAdditions,
            totalDeletions,
            selectedFilePath: selected,
            lastUpdated: Date.now()
          };
        });
      } catch (err) {
        console.error('Erro ao fazer rollback de arquivo:', err);
        throw err;
      }
    },

    clear: () => {
      set(initialState);
    }
  };
}

export const diffAuditStore = createDiffAuditStore();

export const gitStatusMap = derived(diffAuditStore, ($s) => {
  const map: Record<string, GitStatusItem> = {};
  for (const item of $s.statusEntries || []) {
    map[item.path] = item;
  }
  return map;
});

export const selectedDiffItem = derived(diffAuditStore, ($s) => {
  return $s.files.find((f) => f.path === $s.selectedFilePath) || null;
});
