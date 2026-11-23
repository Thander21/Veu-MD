import type { Page } from '@playwright/test';
import { createSampleProjects, SAMPLE_FILES, SAMPLE_TREES } from './sampleWorkspace';

export interface MockIpcOptions {
  twoProjects?: boolean;
}

export async function setupTauriMock(page: Page, options: MockIpcOptions = {}) {
  const projects = createSampleProjects(Boolean(options.twoProjects));

  await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
  await page.route('https://fonts.gstatic.com/**', (route) => route.abort());

  await page.addInitScript(
    ({ initialProjects, initialTrees, initialFiles }) => {
      localStorage.setItem('veu_open_projects', JSON.stringify(initialProjects));
      localStorage.setItem('veu_active_project_id', initialProjects[0].id);
      localStorage.setItem('veu_recent_projects', JSON.stringify([]));

      const files: Record<string, string> = { ...initialFiles };
      const trees: Record<string, any[]> = { ...initialTrees };
      const callbacks = new Map<number, (payload: any) => void>();
      const eventListeners: Record<string, number[]> = {};
      const writtenTerminalInputs: Array<{ termId: string; data: string }> = [];
      const spawnedTerminals: string[] = [];
      let nextCallbackId = 1;

      function dispatchEvent(eventName: string, payload: any) {
        const ids = eventListeners[eventName] || [];
        for (const cbId of ids) {
          const cb = callbacks.get(cbId);
          if (cb) {
            cb({ event: eventName, id: cbId, payload });
          }
        }
      }

      (window as any).__VEU_E2E__ = {
        emitEvent: dispatchEvent,
        getWrittenInputs: () => [...writtenTerminalInputs],
        getSpawnedTerminals: () => [...spawnedTerminals],
        getFileContent: (filePath: string) => files[filePath],
      };

      (window as any).__TAURI_INTERNALS__ = {
        metadata: {
          currentWindow: { label: 'main' },
          currentWebview: { label: 'main' },
        },
        convertFileSrc: (filePath: string) => filePath,
        transformCallback: (callback: (payload: any) => void, once = false) => {
          const id = nextCallbackId++;
          callbacks.set(id, (data: any) => {
            if (once) callbacks.delete(id);
            callback(data);
          });
          return id;
        },
        unregisterCallback: (id: number) => {
          callbacks.delete(id);
        },
        invoke: async (cmd: string, args: any = {}) => {
          if (cmd === 'plugin:event|listen') {
            const eventName = args.event;
            const handlerId = args.handler;
            if (!eventListeners[eventName]) eventListeners[eventName] = [];
            eventListeners[eventName].push(handlerId);
            return handlerId;
          }
          if (cmd === 'plugin:event|unlisten') {
            const eventName = args.event;
            if (eventListeners[eventName]) {
              eventListeners[eventName] = eventListeners[eventName].filter((id) => id !== args.eventId);
            }
            return null;
          }
          if (cmd === 'read_dir_tree') {
            return trees[args.path] || [];
          }
          if (cmd === 'read_text_file') {
            return files[args.path] ?? '';
          }
          if (cmd === 'write_text_file') {
            files[args.path] = args.content;
            return null;
          }
          if (cmd === 'file_exists') {
            return Object.prototype.hasOwnProperty.call(files, args.path);
          }
          if (cmd === 'spawn_terminal') {
            const termId = args.termId;
            spawnedTerminals.push(termId);
            setTimeout(() => {
              dispatchEvent(`term-output-${termId}`, `\x1b[32mPS ${args.cwd || 'C:\\workspace\\alpha'}>\x1b[0m `);
            }, 35);
            return null;
          }
          if (cmd === 'write_terminal') {
            writtenTerminalInputs.push({ termId: args.termId, data: args.data });
            return null;
          }
          if (cmd === 'resize_terminal' || cmd === 'kill_terminal') {
            return null;
          }
          if (cmd === 'load_custom_themes') {
            return [];
          }
          if (cmd === 'watch_directory' || cmd === 'unwatch_directory') {
            return null;
          }
          return null;
        },
      };
    },
    { initialProjects: projects, initialTrees: SAMPLE_TREES, initialFiles: SAMPLE_FILES }
  );
}

export async function emitMockTerminalOutput(page: Page, termId: string, payload: string) {
  await page.evaluate(
    ({ id, text }) => {
      (window as any).__VEU_E2E__?.emitEvent(`term-output-${id}`, text);
    },
    { id: termId, text: payload }
  );
}
