import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function loadGuardrailsStoreRuntime(mocks) {
  const storePath = path.join(rootDir, 'src', 'lib', 'stores', 'guardrailsStore.ts');
  const rawTs = fs.readFileSync(storePath, 'utf8');
  const transpiled = ts.transpileModule(rawTs, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;

  const moduleObj = { exports: {} };
  const customRequire = (id) => {
    if (id === 'svelte/store') return mocks.svelteStore;
    if (id === '../services/guardrailsService') return { guardrailsService: mocks.guardrailsService };
    if (id === './taskLockStore') return { taskLockStore: mocks.taskLockStore };
    throw new Error(`Unexpected import in guardrailsStore test: ${id}`);
  };

  const fn = new Function('require', 'module', 'exports', transpiled);
  fn(customRequire, moduleObj, moduleObj.exports);
  return moduleObj.exports;
}

function createMiniWritable(initial) {
  let value = initial;
  const subs = new Set();
  return {
    subscribe(cb) {
      subs.add(cb);
      cb(value);
      return () => subs.delete(cb);
    },
    set(v) {
      value = v;
      subs.forEach((cb) => cb(value));
    },
    update(fn) {
      value = fn(value);
      subs.forEach((cb) => cb(value));
    }
  };
}

export async function run() {
  console.log('--- Testando: Guardrails Determinísticos, SPEC-REF & Runner de Testes (BL-004) ---');

  // 1. Testar execução real de formatFailureForCli e guardrailsStore (debounce + cancelProject)
  const calls = [];
  const cancelledCalls = [];
  const lockedTaskStore = createMiniWritable({ id: 'T04', title: 'Test Task' });

  const svelteStoreMock = {
    writable: createMiniWritable,
    get(store) {
      let current;
      const unsub = store.subscribe((v) => (current = v));
      unsub();
      return current;
    }
  };

  const runtime = loadGuardrailsStoreRuntime({
    svelteStore: svelteStoreMock,
    guardrailsService: {
      startVerification: async (params) => {
        calls.push(params);
      },
      cancelVerification: async (projectId) => {
        cancelledCalls.push(projectId);
      }
    },
    taskLockStore: lockedTaskStore
  });

  // 1a. formatFailureForCli: trunca saída para últimas 60 linhas + inclui SPEC-REF apenas em modo enforced
  const eightyLines = Array.from({ length: 80 }, (_, i) => `line-${i + 1}`).join('\n');
  const enforcedPrompt = runtime.formatFailureForCli(
    {
      projectId: 'p1',
      overallStatus: 'failed',
      specRefMode: 'enforced',
      specRefViolations: [{ file_path: 'src/a.ts', line_number: 12, symbol: 'export function foo' }],
      specRefNote: null,
      testStatus: 'failed',
      testCommand: 'npm test',
      testExitCode: 1,
      testOutput: eightyLines,
      durationMs: 120,
      lastRunAt: Date.now()
    },
    'T04'
  );

  assert.ok(enforcedPrompt.includes('T04'), 'Prompt deve incluir ID da tarefa travada');
  assert.ok(enforcedPrompt.includes('src/a.ts:12 (export function foo)'), 'Prompt deve listar violação SPEC-REF em modo enforced');
  assert.ok(enforcedPrompt.includes('line-21'), 'Prompt deve incluir linha 21 (início das últimas 60 linhas)');
  assert.ok(enforcedPrompt.includes('line-80'), 'Prompt deve incluir linha 80 (fim das últimas 60 linhas)');
  assert.ok(!enforcedPrompt.includes('line-20\n'), 'Prompt NÃO deve incluir linhas anteriores às últimas 60');

  const advisoryPrompt = runtime.formatFailureForCli(
    {
      projectId: 'p1',
      overallStatus: 'failed',
      specRefMode: 'advisory',
      specRefViolations: [{ file_path: 'src/a.ts', line_number: 12, symbol: 'export function foo' }],
      specRefNote: null,
      testStatus: 'timeout',
      testCommand: 'cargo test',
      testExitCode: null,
      testOutput: 'timed out',
      durationMs: 120000,
      lastRunAt: Date.now()
    },
    null
  );
  assert.ok(!advisoryPrompt.includes('src/a.ts:12'), 'Modo advisory não deve cobrar SPEC-REF como erro');
  assert.ok(advisoryPrompt.includes('TIMEOUT (>120s)'), 'Prompt deve identificar timeout >120s');

  // 1b. scheduleVerification: debounce de 2000ms coalescendo chamadas rápidas
  runtime.guardrailsStore.scheduleVerification('proj-1', '/tmp/proj-1');
  runtime.guardrailsStore.scheduleVerification('proj-1', '/tmp/proj-1');
  assert.equal(calls.length, 0, 'Não deve disparar antes do debounce de 2000ms');

  await new Promise((r) => setTimeout(r, 2150));
  assert.equal(calls.length, 1, 'Duas chamadas dentro de 2000ms devem coalescer em 1 execução');
  assert.equal(calls[0].hasLockedTask, true);
  assert.equal(calls[0].lockedTaskId, 'T04');

  // 1c. cancelProject: cancela debounce pendente e aciona cancelVerification no IPC
  runtime.guardrailsStore.scheduleVerification('proj-2', '/tmp/proj-2');
  runtime.guardrailsStore.cancelProject('proj-2');
  assert.deepEqual(cancelledCalls, ['proj-2'], 'cancelProject deve invocar cancelVerification para proj-2');
  await new Promise((r) => setTimeout(r, 2100));
  assert.equal(calls.length, 1, 'Debounce cancelado por cancelProject não deve disparar startVerification');

  // 2. Verificar componentes UI & fallback sem PTY ativo
  const modalSource = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'components', 'GuardrailsModal.svelte'), 'utf8');
  assert.ok(modalSource.includes('role="dialog"') && modalSource.includes('tabindex="-1"'));
  assert.ok(modalSource.includes("e.key === 'Escape'"));
  assert.ok(modalSource.includes('Injetar Falha na CLI'));

  const bannerSource = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'components', 'ActiveTaskBanner.svelte'), 'utf8');
  assert.ok(bannerSource.includes('guardrail-badge'));

  const statusBarSource = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'components', 'StatusBar.svelte'), 'utf8');
  assert.ok(statusBarSource.includes('guardrail-status-chip'));

  const appSource = fs.readFileSync(path.join(rootDir, 'src', 'App.svelte'), 'utf8');
  assert.ok(appSource.includes('handleInjectFailureToCli'));
  assert.ok(appSource.includes('Nenhuma sessão de terminal ativa para injetar a falha'));

  console.log('✓ BL-004 frontend store, UI telemetry, and PTY injection verified');
}

run().catch((err) => {
  console.error('Erro no teste BL-004:', err);
  process.exit(1);
});
