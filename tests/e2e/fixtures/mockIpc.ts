import type { Page } from '@playwright/test';
import type { TabItem } from '../../../src/lib/types';
import { createSampleProjects, SAMPLE_FILES } from './sampleWorkspace';

export interface MockIpcOptions {
  twoProjects?: boolean;
  /** Arquivos extras de `/workspace/alpha` (caminho e conteúdo), também listados na árvore. */
  files?: Record<string, string>;
  /** Abas do projeto alpha salvas na sessão anterior, sem conteúdo, como o app as grava. */
  savedTabs?: string[];
  /** Os projetos foram salvos com o terminal aberto na sessão anterior. */
  terminalSavedOpen?: boolean;
  /** Arquivos que não são UTF-8 no disco. */
  notUtf8?: string[];
  /** Arquivos alterados que o git lista na auditoria. */
  gitChanges?: Array<{ path: string; status: string }>;
  /** Conteúdo de cada arquivo depois de revertido; `null` quando a reversão o remove. */
  committed?: Record<string, string | null>;
  /** Resposta do seletor de pasta ou arquivo. */
  dialogResult?: string;
}

export async function setupTauriMock(page: Page, options: MockIpcOptions = {}) {
  const projects = createSampleProjects(Boolean(options.twoProjects));
  const initialFiles = { ...SAMPLE_FILES, ...options.files };
  projects[0].tabs = (options.savedTabs ?? []).map(
    (path) => ({ id: path, path, title: path.split('/').pop()!, isMarkdown: path.endsWith('.md') }) as TabItem
  );

  for (const project of projects) project.terminalOpen = Boolean(options.terminalSavedOpen);

  await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
  await page.route('https://fonts.gstatic.com/**', (route) => route.abort());

  await page.addInitScript(
    ({ initialProjects, initialFiles, dialogResult, gitChanges, notUtf8, committed }) => {
      localStorage.setItem('veu_open_projects', JSON.stringify(initialProjects));
      localStorage.setItem('veu_active_project_id', initialProjects[0].id);
      localStorage.setItem('veu_recent_projects', JSON.stringify([]));

      const files: Record<string, string> = { ...initialFiles };
      const callbacks = new Map<number, (payload: any) => void>();
      const eventListeners: Record<string, number[]> = {};
      const writtenTerminalInputs: Array<{ termId: string; data: string }> = [];
      const spawnedTerminals: string[] = [];
      const failures: Record<string, string | undefined> = {};
      const calls: Array<{ cmd: string; args: any }> = [];
      let hasChildren = false;
      let nextCallbackId = 1;
      let writeGate: Promise<void> = Promise.resolve();
      let openWriteGate = () => {};

      /** Árvore da pasta, derivada dos arquivos que existem agora. */
      function treeOf(folder: string): any[] {
        const nodes = new Map<string, any>();
        for (const filePath of Object.keys(files)) {
          if (!filePath.startsWith(`${folder}/`)) continue;
          const [name, ...rest] = filePath.slice(folder.length + 1).split('/');
          const path = `${folder}/${name}`;
          if (nodes.has(name)) continue;
          nodes.set(
            name,
            rest.length > 0
              ? { name, path, is_dir: true, extension: null, children: treeOf(path) }
              : { name, path, is_dir: false, extension: name.split('.').pop()!, children: null }
          );
        }
        return [...nodes.values()];
      }

      /** Leva o arquivo ou a pasta para `to`; sem `to`, remove. */
      function relocate(from: string, to: string | null) {
        for (const filePath of Object.keys(files)) {
          if (filePath !== from && !filePath.startsWith(`${from}/`)) continue;
          if (to) files[to + filePath.slice(from.length)] = files[filePath];
          delete files[filePath];
        }
      }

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
        getFiles: () => ({ ...files }),
        /** Outro programa grava no disco, sem evento do watcher. */
        setFile: (filePath: string, content: string) => {
          files[filePath] = content;
        },
        /** O comando passa a falhar com `message`, ou volta ao normal com `null`. */
        setFailure: (cmd: string, message: string | null) => {
          failures[cmd] = message ?? undefined;
        },
        /** Os shells passam a ter, ou não, um processo iniciado por eles. */
        setHasChildren: (value: boolean) => {
          hasChildren = value;
        },
        /** Segura toda mudança no disco, como um disco lento, até `releaseWrites`. */
        holdWrites: () => {
          writeGate = new Promise((resolve) => (openWriteGate = resolve));
        },
        releaseWrites: () => openWriteGate(),
        getCalls: (cmd: string) => calls.filter((c) => c.cmd === cmd).map((c) => c.args),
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
          calls.push({ cmd, args });
          if (failures[cmd]) throw failures[cmd];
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
            return treeOf(args.path);
          }
          if (cmd === 'read_text_file') {
            if (notUtf8.includes(args.path)) throw 'NOT_UTF8: o arquivo não está em UTF-8';
            if (!(args.path in files)) throw 'Erro ao ler arquivo: não encontrado';
            return files[args.path];
          }
          if (cmd === 'write_text_file') {
            await writeGate;
            if (args.createNew && args.path in files) {
              throw `Já existe um arquivo com o nome "${args.path.split('/').pop()}"`;
            }
            const onDisk = files[args.path];
            if (args.expected !== undefined && onDisk !== undefined && ![args.expected, args.content].includes(onDisk)) {
              throw 'CHANGED_ON_DISK: o arquivo mudou no disco';
            }
            files[args.path] = args.content;
            return null;
          }
          if (cmd === 'get_git_status') {
            return gitChanges.map((c) => ({ ...c, staged: false }));
          }
          if (cmd === 'get_workspace_diff') {
            return gitChanges.map((c) => ({ ...c, additions: 1, deletions: 0, diff: '+x' }));
          }
          if (cmd === 'rollback_file_changes') {
            const path = `${args.folderPath}/${args.filePath}`;
            const content = committed[path];
            if (typeof content === 'string') files[path] = content;
            else delete files[path];
            return null;
          }
          if (cmd === 'save_image_asset') {
            return `./assets/${args.filename}`;
          }
          if (cmd === 'rename_entry') {
            await writeGate;
            relocate(args.oldPath, args.newPath);
            return null;
          }
          if (cmd === 'move_entry') {
            await writeGate;
            const moved = `${args.destinationFolder}/${args.sourcePath.split('/').pop()}`;
            relocate(args.sourcePath, moved);
            return moved;
          }
          if (cmd === 'delete_entry') {
            await writeGate;
            relocate(args.path, null);
            return null;
          }
          if (cmd === 'plugin:dialog|open') {
            return dialogResult;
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
          if (cmd === 'terminal_has_children') {
            return hasChildren;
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
    {
      initialProjects: projects,
      initialFiles,
      dialogResult: options.dialogResult ?? null,
      gitChanges: options.gitChanges ?? [],
      notUtf8: options.notUtf8 ?? [],
      committed: options.committed ?? {},
    }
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
