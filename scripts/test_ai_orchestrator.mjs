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
  const fsWrites = [];
  let createdDir = null;
  const orch = loadTsModule('src/lib/services/aiOrchestratorService.ts', {
    './fsService': {
      fsService: {
        createEntry: async (dirPath) => {
          createdDir = dirPath;
          if (dirPath.includes('already-exists')) throw new Error('EEXIST');
        },
        writeTextFile: async (filePath, text) => {
          fsWrites.push({ filePath, text });
        }
      }
    }
  });

  // C1: Stack detection, AI readiness (all 5 providers) & MCP suggestions
  const emptyTree = [makeNode('package.json'), makeNode('tsconfig.json'), makeNode('.git', true, [])];
  const diagBootstrap = orch.diagnoseWorkspaceForAi('agy', emptyTree);
  assert.equal(diagBootstrap.mode, 'bootstrap', 'Projeto sem AGENTS.md/.specs deve entrar em modo bootstrap');
  assert.equal(diagBootstrap.isReady, false);
  assert.equal(diagBootstrap.hasMcpConfig, false);
  assert.ok(diagBootstrap.stack.tags.includes('TypeScript'), 'Deve detectar TypeScript');
  assert.ok(diagBootstrap.suggestedMcps.some((m) => m.name.includes('playwright')), 'Deve sugerir playwright para projeto TS/Web');
  assert.ok(diagBootstrap.suggestedMcps.some((m) => m.name === 'git'), 'Deve sugerir git quando .git existe');
  assert.ok(diagBootstrap.missingItems.some((m) => m.path === 'AGENTS.md'));
  assert.ok(diagBootstrap.missingItems.some((m) => m.path === '.specs/STATE.md'));

  const flutterTree = [makeNode('pubspec.yaml'), makeNode('.mcp.json')];
  const diagCodex = orch.diagnoseWorkspaceForAi('codex', flutterTree);
  assert.equal(diagCodex.hasMcpConfig, true);
  assert.ok(diagCodex.stack.tags.includes('Flutter/Dart'));
  assert.ok(diagCodex.suggestedMcps.some((m) => m.name === 'dart-mcp-server'));

  const pyTree = [makeNode('pyproject.toml')];
  const diagMuse = orch.diagnoseWorkspaceForAi('muse', pyTree);
  assert.ok(diagMuse.stack.tags.includes('Python'));
  assert.equal(diagMuse.mode, 'bootstrap');

  const diagEmpty = orch.diagnoseWorkspaceForAi('universal', []);
  assert.equal(diagEmpty.stack.label, 'Projeto Genérico');
  assert.equal(diagEmpty.mode, 'bootstrap');
  assert.ok(diagEmpty.suggestedMcps.some((m) => m.name === 'git'));
  console.log('✓ diagnoseWorkspaceForAi covers all 5 providers, stacks, MCPs, and empty tree');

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

  // C2: Playbook generation & writeOrchestratorPlaybook (.veu/veu-orchestrator.md)
  const mdBootstrap = orch.buildOrchestratorPlaybookMarkdown(diagBootstrap, 'MeuApp');
  assert.ok(mdBootstrap.includes('Modo Bootstrap Guiado'));
  assert.ok(mdBootstrap.includes('oriente o usuário'));
  assert.ok(mdBootstrap.includes('EARS'));

  const mdRec = orch.buildOrchestratorPlaybookMarkdown(diagReady, 'VeuMD');
  assert.ok(mdRec.includes('Modo Recomendação'));
  assert.ok(mdRec.includes('Nunca sobrescreva'));

  const writtenPath = await orch.writeOrchestratorPlaybook('W:\\repo\\already-exists', mdBootstrap);
  assert.equal(createdDir, 'W:\\repo\\already-exists\\.veu');
  assert.equal(writtenPath, 'W:\\repo\\already-exists\\.veu\\veu-orchestrator.md');
  assert.equal(fsWrites.length, 1);
  assert.equal(fsWrites[0].text, mdBootstrap);

  const promptBoot = orch.buildOrchestratorLaunchPrompt('claude', 'bootstrap');
  assert.ok(promptBoot.includes('@.veu/veu-orchestrator.md'));
  console.log('✓ buildOrchestratorPlaybookMarkdown & writeOrchestratorPlaybook verified');

  // C3: AiLaunchModal & TerminalPanel wiring checks
  const modalSrc = fs.readFileSync(path.join(rootDir, 'src/lib/components/AiLaunchModal.svelte'), 'utf8');
  assert.ok(modalSrc.includes('diagnoseWorkspaceForAi'), 'AiLaunchModal deve usar diagnoseWorkspaceForAi');
  assert.ok(modalSrc.includes('Iniciar com Orquestração Veu'), 'AiLaunchModal deve ter botão Iniciar com Orquestração Veu');
  assert.ok(modalSrc.includes('Copiar Instrução para Outra IA'), 'AiLaunchModal deve ter botão Copiar Instrução para Outra IA');
  assert.ok(modalSrc.includes('Projeto Pronto'), 'AiLaunchModal deve exibir badge Projeto Pronto');
  assert.ok(modalSrc.includes('Abra uma pasta de projeto'), 'AiLaunchModal deve avisar quando pasta estiver vazia');
  assert.ok(modalSrc.includes('navigator.clipboard.writeText(prompt)'), 'AiLaunchModal deve copiar prompt para clipboard');
  assert.ok(modalSrc.includes('onSelectMode(command);'), 'AiLaunchModal deve permitir lançamento mesmo se gravação falhar');

  const termSrc = fs.readFileSync(path.join(rootDir, 'src/lib/components/TerminalPanel.svelte'), 'utf8');
  assert.ok(termSrc.includes('handleConfirmAiLaunch(command: string, initialPrompt?: string)') && termSrc.includes('writeTerminalIpc(targetTabId, initialPrompt'), 'TerminalPanel deve despachar initialPrompt após lançar CLI');
  console.log('✓ AiLaunchModal & TerminalPanel orchestrator wiring, fallback, and clipboard verified');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
