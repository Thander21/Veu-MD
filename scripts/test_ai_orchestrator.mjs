import { strict as assert } from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function loadTsModule(relPath, deps = {}) {
  const fullPath = path.join(rootDir, relPath);
  const rawTs = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(rawTs, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;

  const moduleObj = { exports: {} };
  const customRequire = (id) => {
    if (deps[id]) return deps[id];
    return {};
  };
  const fn = new Function('require', 'module', 'exports', transpiled);
  fn(customRequire, moduleObj, moduleObj.exports);
  return moduleObj.exports;
}

function makeNode(name, isDir = false, children = undefined) {
  return { name, path: `/repo/${name}`, is_dir: isDir, children };
}

async function run() {
  const orch = loadTsModule('src/lib/services/aiOrchestratorService.ts', {
    './fsService': { fsService: {} }
  });

  // C1: Stack detection, AI readiness & MCP suggestions
  const emptyTree = [makeNode('package.json'), makeNode('tsconfig.json'), makeNode('.git', true, [])];
  const diagBootstrap = orch.diagnoseWorkspaceForAi('agy', emptyTree);
  assert.equal(diagBootstrap.mode, 'bootstrap', 'Projeto sem AGENTS.md/.specs deve entrar em modo bootstrap');
  assert.equal(diagBootstrap.isReady, false);
  assert.ok(diagBootstrap.stack.tags.includes('TypeScript'), 'Deve detectar TypeScript');
  assert.ok(diagBootstrap.suggestedMcps.some((m) => m.name.includes('playwright')), 'Deve sugerir playwright para projeto TS/Web');
  assert.ok(diagBootstrap.suggestedMcps.some((m) => m.name === 'git'), 'Deve sugerir git quando .git existe');
  assert.ok(diagBootstrap.missingItems.some((m) => m.path === 'AGENTS.md'));
  assert.ok(diagBootstrap.missingItems.some((m) => m.path === '.specs/STATE.md'));
  console.log('✓ diagnoseWorkspaceForAi detects stack, missing artifacts, and MCP suggestions (bootstrap)');

  const readyTree = [
    makeNode('Cargo.toml'),
    makeNode('AGENTS.md'),
    makeNode('CLAUDE.md'),
    makeNode('.agent', true, [makeNode('skills', true, [])]),
    makeNode('.specs', true, [makeNode('STATE.md'), makeNode('features', true, [])])
  ];
  const diagReady = orch.diagnoseWorkspaceForAi('claude', readyTree);
  assert.equal(diagReady.mode, 'recommendation', 'Projeto completo deve entrar em modo recommendation');
  assert.equal(diagReady.isReady, true);
  assert.ok(diagReady.stack.tags.includes('Rust/Tauri'));
  console.log('✓ diagnoseWorkspaceForAi preserves ready workspaces in recommendation mode');

  // C2: Playbook generation (.veu/veu-orchestrator.md) in bootstrap vs recommendation
  const mdBootstrap = orch.buildOrchestratorPlaybookMarkdown(diagBootstrap, 'MeuApp');
  assert.ok(mdBootstrap.includes('Modo Bootstrap Guiado'));
  assert.ok(mdBootstrap.includes('oriente o usuário'));
  assert.ok(mdBootstrap.includes('EARS'));

  const mdRec = orch.buildOrchestratorPlaybookMarkdown(diagReady, 'VeuMD');
  assert.ok(mdRec.includes('Modo Recomendação'));
  assert.ok(mdRec.includes('Nunca sobrescreva'));

  const promptBoot = orch.buildOrchestratorLaunchPrompt('claude', 'bootstrap');
  assert.ok(promptBoot.includes('@.veu/veu-orchestrator.md'));
  console.log('✓ buildOrchestratorPlaybookMarkdown generates bootstrap and recommendation guides');

  // C3: AiLaunchModal & TerminalPanel wiring checks
  const modalSrc = fs.readFileSync(path.join(rootDir, 'src/lib/components/AiLaunchModal.svelte'), 'utf8');
  assert.ok(modalSrc.includes('diagnoseWorkspaceForAi'), 'AiLaunchModal deve usar diagnoseWorkspaceForAi');
  assert.ok(modalSrc.includes('Iniciar com Orquestração Veu'), 'AiLaunchModal deve ter botão Iniciar com Orquestração Veu');
  assert.ok(modalSrc.includes('Copiar Instrução para Outra IA'), 'AiLaunchModal deve ter botão Copiar Instrução para Outra IA');
  console.log('✓ AiLaunchModal integrates Veu Orchestrator diagnosis, launch, and external AI copy');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
