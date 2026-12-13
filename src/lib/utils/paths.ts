export function normalizeSlashes(filePath: string): string {
  return filePath.replace(/\\/g, '/');
}

export function toRelativeGitPath(fullPath: string, rootPath: string): string {
  if (!rootPath) return '';
  const normFull = normalizeSlashes(fullPath);
  const normRoot = normalizeSlashes(rootPath).replace(/\/+$/, '');
  if (normFull.toLowerCase().startsWith(normRoot.toLowerCase() + '/')) {
    return normFull.slice(normRoot.length + 1);
  }
  return '';
}
