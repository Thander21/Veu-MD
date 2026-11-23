import type { FileNode } from '../../../src/types/ipc';
import type { ProjectWorkspace } from '../../../src/lib/types';

export const SAMPLE_FILES: Record<string, string> = {
  '/workspace/alpha/notas.md': [
    '# Notas Alpha',
    '',
    'Fórmula inline: $E = mc^2$',
    '',
    '```mermaid',
    'graph TD',
    '  A[Inicio] --> B[Fim]',
    '```',
    '',
  ].join('\n'),
  '/workspace/alpha/main.rs': 'fn main() {\n    println!("Hello Veu MD");\n}\n',
  '/workspace/alpha/script.py': 'def greet(name: str) -> str:\n    return f"Hello {name}"\n',
  '/workspace/alpha/config.yaml': 'app: veu-md\nmode: desktop\n',
  '/workspace/beta/readme.md': '# Projeto Beta\n\nConteúdo do segundo projeto.\n',
};

export const SAMPLE_TREES: Record<string, FileNode[]> = {
  '/workspace/alpha': [
    { name: 'notas.md', path: '/workspace/alpha/notas.md', is_dir: false, extension: 'md', children: null },
    { name: 'main.rs', path: '/workspace/alpha/main.rs', is_dir: false, extension: 'rs', children: null },
    { name: 'script.py', path: '/workspace/alpha/script.py', is_dir: false, extension: 'py', children: null },
    { name: 'config.yaml', path: '/workspace/alpha/config.yaml', is_dir: false, extension: 'yaml', children: null },
  ],
  '/workspace/beta': [
    { name: 'readme.md', path: '/workspace/beta/readme.md', is_dir: false, extension: 'md', children: null },
  ],
};

export function createSampleProjects(twoProjects = false): ProjectWorkspace[] {
  const alpha: ProjectWorkspace = {
    id: 'proj-alpha',
    name: 'alpha',
    folderPath: '/workspace/alpha',
    terminalOrientation: 'horizontal',
    terminalOpen: false,
    terminalMaximized: false,
    tabs: [
      {
        id: '/workspace/alpha/notas.md',
        path: '/workspace/alpha/notas.md',
        title: 'notas.md',
        content: SAMPLE_FILES['/workspace/alpha/notas.md'],
        isDirty: false,
        isMarkdown: true,
      },
    ],
    activeTabId: '/workspace/alpha/notas.md',
    lastOpenedAt: Date.now(),
  };

  if (!twoProjects) return [alpha];

  const beta: ProjectWorkspace = {
    id: 'proj-beta',
    name: 'beta',
    folderPath: '/workspace/beta',
    terminalOrientation: 'horizontal',
    terminalOpen: false,
    terminalMaximized: false,
    tabs: [
      {
        id: '/workspace/beta/readme.md',
        path: '/workspace/beta/readme.md',
        title: 'readme.md',
        content: SAMPLE_FILES['/workspace/beta/readme.md'],
        isDirty: false,
        isMarkdown: true,
      },
    ],
    activeTabId: '/workspace/beta/readme.md',
    lastOpenedAt: Date.now(),
  };

  return [alpha, beta];
}
