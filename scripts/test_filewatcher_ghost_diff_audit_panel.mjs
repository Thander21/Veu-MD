import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

export async function run() {
  console.log('--- Testando: File Watcher, Snapshots & Painel de Ghost Diff (BL-003) ---');

  // 1. Validar comandos Rust no fs_cmd.rs e lib.rs
  const fsCmdPath = path.join(rootDir, 'src-tauri', 'src', 'commands', 'fs_cmd.rs');
  assert.ok(fs.existsSync(fsCmdPath), 'fs_cmd.rs deve existir');
  const fsCmdSource = fs.readFileSync(fsCmdPath, 'utf8');

  assert.ok(fsCmdSource.includes('pub struct FileDiffEntry'), 'fs_cmd.rs deve definir struct FileDiffEntry');
  assert.ok(fsCmdSource.includes('pub struct GitFileStatusEntry'), 'fs_cmd.rs deve definir struct GitFileStatusEntry');
  assert.ok(fsCmdSource.includes('pub async fn get_git_status'), 'fs_cmd.rs deve implementar get_git_status');
  assert.ok(fsCmdSource.includes('pub async fn get_workspace_diff') || fsCmdSource.includes('pub fn get_workspace_diff'), 'fs_cmd.rs deve implementar get_workspace_diff');
  assert.ok(fsCmdSource.includes('pub fn rollback_file_changes'), 'fs_cmd.rs deve implementar rollback_file_changes');

  const libRsPath = path.join(rootDir, 'src-tauri', 'src', 'lib.rs');
  const libRsSource = fs.readFileSync(libRsPath, 'utf8');
  assert.ok(libRsSource.includes('get_git_status'), 'lib.rs deve registrar get_git_status no invoke_handler');
  assert.ok(libRsSource.includes('get_workspace_diff'), 'lib.rs deve registrar get_workspace_diff no invoke_handler');
  assert.ok(libRsSource.includes('rollback_file_changes'), 'lib.rs deve registrar rollback_file_changes no invoke_handler');

  // 2. Validar serviço fsService.ts
  const fsServicePath = path.join(rootDir, 'src', 'lib', 'services', 'fsService.ts');
  const fsServiceSource = fs.readFileSync(fsServicePath, 'utf8');
  assert.ok(fsServiceSource.includes('getGitStatus'), 'fsService deve expor getGitStatus');
  assert.ok(fsServiceSource.includes('getWorkspaceDiff'), 'fsService deve expor getWorkspaceDiff');
  assert.ok(fsServiceSource.includes('rollbackFileChanges'), 'fsService deve expor rollbackFileChanges');

  // 3. Validar diffAuditStore.ts
  const diffStorePath = path.join(rootDir, 'src', 'lib', 'stores', 'diffAuditStore.ts');
  assert.ok(fs.existsSync(diffStorePath), 'diffAuditStore.ts deve existir');
  const diffStoreSource = fs.readFileSync(diffStorePath, 'utf8');

  assert.ok(diffStoreSource.includes('export const diffAuditStore'), 'diffAuditStore deve ser exportado');
  assert.ok(diffStoreSource.includes('export const gitStatusMap'), 'gitStatusMap derivado deve ser exportado');
  assert.ok(diffStoreSource.includes('refreshStatus:'), 'diffAuditStore deve prover refreshStatus');
  assert.ok(diffStoreSource.includes('export const selectedDiffItem'), 'selectedDiffItem derivado deve ser exportado');
  assert.ok(diffStoreSource.includes('refresh:'), 'diffAuditStore deve prover refresh');
  assert.ok(diffStoreSource.includes('rollback:'), 'diffAuditStore deve prover rollback');
  assert.ok(diffStoreSource.includes('selectFile:'), 'diffAuditStore deve prover selectFile');

  // 4. Validar GhostDiffViewer.svelte
  const ghostDiffPath = path.join(rootDir, 'src', 'lib', 'components', 'GhostDiffViewer.svelte');
  assert.ok(fs.existsSync(ghostDiffPath), 'GhostDiffViewer.svelte deve existir');
  const ghostDiffSource = fs.readFileSync(ghostDiffPath, 'utf8');

  assert.ok(ghostDiffSource.includes('parseUnifiedDiff'), 'GhostDiffViewer deve conter função parseUnifiedDiff');
  assert.ok(ghostDiffSource.includes('add-row'), 'GhostDiffViewer deve estilizar linhas de adição');
  assert.ok(ghostDiffSource.includes('del-row'), 'GhostDiffViewer deve estilizar linhas de deleção');
  assert.ok(ghostDiffSource.includes('hunk-row'), 'GhostDiffViewer deve estilizar cabeçalhos de hunk');

  // 5. Validar AuditDiffModal.svelte
  const auditModalPath = path.join(rootDir, 'src', 'lib', 'components', 'AuditDiffModal.svelte');
  assert.ok(fs.existsSync(auditModalPath), 'AuditDiffModal.svelte deve existir');
  const auditModalSource = fs.readFileSync(auditModalPath, 'utf8');

  assert.ok(auditModalSource.includes('Cockpit de Auditoria SDD'), 'AuditDiffModal deve exibir título canônico');
  assert.ok(auditModalSource.includes('GhostDiffViewer'), 'AuditDiffModal deve embutir GhostDiffViewer');
  assert.ok(auditModalSource.includes('confirmRollback'), 'AuditDiffModal deve permitir rollback com confirmação inline');
  assert.ok(!auditModalSource.includes('window.confirm'), 'AuditDiffModal não deve usar window.confirm nativo');

  // 6. Validar integração na Sidebar, FileTreeNode e App.svelte (sem botões duplicados na TopBar/StatusBar)
  const topBarPath = path.join(rootDir, 'src', 'lib', 'components', 'TopBar.svelte');
  const topBarSource = fs.readFileSync(topBarPath, 'utf8');
  assert.ok(!topBarSource.includes('audit-diff-btn'), 'TopBar não deve renderizar audit-diff-btn');

  const statusBarPath = path.join(rootDir, 'src', 'lib', 'components', 'StatusBar.svelte');
  const statusBarSource = fs.readFileSync(statusBarPath, 'utf8');
  assert.ok(!statusBarSource.includes('audit-peek-chip'), 'StatusBar não deve renderizar audit-peek-chip');

  const appPath = path.join(rootDir, 'src', 'App.svelte');
  const appSource = fs.readFileSync(appPath, 'utf8');
  assert.ok(appSource.includes('AuditDiffModal'), 'App.svelte deve importar e renderizar AuditDiffModal');
  assert.ok(appSource.includes('diffAuditStore'), 'App.svelte deve gerenciar diffAuditStore');

  const sidebarPath = path.join(rootDir, 'src', 'lib', 'components', 'Sidebar.svelte');
  const sidebarSource = fs.readFileSync(sidebarPath, 'utf8');
  assert.ok(sidebarSource.includes('sidebar-git-footer'), 'Sidebar deve renderizar rodapé de resumo Git');

  const fileTreeNodePath = path.join(rootDir, 'src', 'lib', 'components', 'FileTreeNode.svelte');
  const fileTreeNodeSource = fs.readFileSync(fileTreeNodePath, 'utf8');
  assert.ok(fileTreeNodeSource.includes('git-status-badge'), 'FileTreeNode deve renderizar badge de status Git');

  console.log('✓ Todas as verificações de File Watcher, Snapshots & Ghost Diff passaram com sucesso!');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  run().catch((err) => {
    console.error('Falha no teste:', err);
    process.exit(1);
  });
}
