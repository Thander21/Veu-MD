import type { FileNode } from '../types';

export const CONSTITUTION_FILE_CANDIDATES = [
  'AGENTS.md',
  'CLAUDE.md',
  '.rules.md',
  '.veu/rules.md',
  '.specs/rules.md'
];

/**
 * Detecta o arquivo de governança/constituição canônico a partir dos nós do workspace.
 */
export function findConstitutionFile(rootNodes: FileNode[], currentFolderPath: string = ''): string | null {
  if (!rootNodes || rootNodes.length === 0) return null;

  // 1. Checa candidatos na raiz direta
  for (const candidate of ['AGENTS.md', 'CLAUDE.md', '.rules.md']) {
    const found = rootNodes.find(
      (node) => !node.is_dir && node.name.toLowerCase() === candidate.toLowerCase()
    );
    if (found) {
      return candidate;
    }
  }

  // 2. Checa subpastas canônicas: .veu/rules.md e .specs/rules.md
  for (const folderCandidate of ['.veu', '.specs']) {
    const folderNode = rootNodes.find(
      (node) => node.is_dir && node.name.toLowerCase() === folderCandidate.toLowerCase()
    );
    if (folderNode && folderNode.children) {
      const rulesFile = folderNode.children.find(
        (child) => !child.is_dir && child.name.toLowerCase() === 'rules.md'
      );
      if (rulesFile) {
        return `${folderCandidate}/rules.md`;
      }
    }
  }

  return null;
}
