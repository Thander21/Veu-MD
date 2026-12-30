import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const testSuites = [
  { name: 'Multi-Project Manager & Workspaces', script: 'scripts/test_project_manager.mjs' },
  { name: 'Code Formatter & Standards', script: 'scripts/test_formatter_and_features.mjs' },
  { name: 'Sidebar Layout & Splash Screen', script: 'scripts/test_sidebar_splash.mjs' },
  { name: 'Theme System & Known Files Support', script: 'scripts/test_theme_and_file_support.mjs' },
  { name: 'Architecture Resilience & Lifecycle', script: 'scripts/test_architecture_resilience.mjs' },
  { name: 'YAML Frontmatter Handling', script: 'scripts/test_yaml_frontmatter.mjs' },
  { name: 'Workspace Global Search', script: 'scripts/test_workspace_search.mjs' },
  { name: 'Split View Editor', script: 'scripts/test_split_view.mjs' },
  { name: 'Document Templates & Snippets', script: 'scripts/test_templates.mjs' },
  { name: 'Wiki-Links & Backlinks', script: 'scripts/test_wiki_links.mjs' },
  { name: 'Zen Mode / Distraction-Free', script: 'scripts/test_zen_mode.mjs' },
  { name: 'Code Files Formatted Viewer', script: 'scripts/test_code_viewer.mjs' },
  { name: 'Typewriter Scrolling & Focus Mode', script: 'scripts/test_typewriter_and_focus.mjs' },
  { name: 'LaTeX Math Formulas with KaTeX', script: 'scripts/test_math_katex.mjs' },
  { name: 'Inline Mermaid Diagrams Rendering', script: 'scripts/test_mermaid_diagrams.mjs' },
  { name: 'Sidebar Refinement & Explorer', script: 'scripts/test_sidebar_refinement.mjs' },
  { name: 'Terminal Camaleão, Command Deck & Idle Hook', script: 'scripts/test_terminal_camaleao_command_deck.mjs' },
  { name: 'File Watcher, Snapshots & Ghost Diff', script: 'scripts/test_filewatcher_ghost_diff_audit_panel.mjs' },
  { name: 'Terminal UX & Legacy Cleanup', script: 'scripts/test_terminal_ux_and_cleanup.mjs' },
  { name: 'Architecture Structural Hardening', script: 'scripts/test_arch_hardening.mjs' },
  { name: 'Performance Refactoring', script: 'scripts/test_performance_refactoring.mjs' },
  { name: 'Escopo Fixes, Limpeza e Essenciais Core', script: 'scripts/test_escopo_fixes_e_essenciais.mjs' },
  { name: 'Terminal Lazy Suspend & Memory', script: 'scripts/test_terminal_lazy_suspend.mjs' },
  { name: 'Codebase Cleanup 1.0.1', script: 'scripts/test_cleanup_101.mjs' },
  { name: 'Data Safety & Terminal On Demand', script: 'scripts/test_data_safety_terminal.mjs' }
];

console.log('🚀 Executando Suíte Completa de Testes Automatizados (Modo Fail-Fast)\n');

let passedCount = 0;
const startTime = Date.now();

for (const suite of testSuites) {
  process.stdout.write(`▶ Testando: ${suite.name}... `);
  try {
    execSync(`node "${path.join(rootDir, suite.script)}"`, {
      stdio: 'pipe',
      cwd: rootDir
    });
    console.log('✓ PASSOU');
    passedCount++;
  } catch (err) {
    const execErr = /** @type {{ stdout?: { toString(): string }, stderr?: { toString(): string } }} */ (err);
    console.log('✗ FALHOU!\n');
    console.error(`[FAIL-FAST] Falha detectada na suíte "${suite.name}":`);
    if (execErr.stdout) console.error(execErr.stdout.toString());
    if (execErr.stderr) console.error(execErr.stderr.toString());
    process.exit(1);
  }
}

const duration = ((Date.now() - startTime) / 1000).toFixed(2);
console.log(`\n🎉 TODOS OS TESTES PASSARAM COM SUCESSO! (${passedCount}/${testSuites.length} suítes em ${duration}s)\n`);
