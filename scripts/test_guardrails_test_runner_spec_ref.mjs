import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

export async function run() {
  console.log('--- Testando: Guardrails Determinísticos, SPEC-REF & Runner de Testes (BL-004) ---');

  // 1. Verificar backend Rust (guardrails_cmd.rs, state.rs, lib.rs)
  const rustCmdPath = path.join(rootDir, 'src-tauri', 'src', 'commands', 'guardrails_cmd.rs');
  assert.ok(fs.existsSync(rustCmdPath), 'guardrails_cmd.rs deve existir');
  const rustSource = fs.readFileSync(rustCmdPath, 'utf8');

  assert.ok(rustSource.includes('pub fn start_guardrails_verification'), 'Deve expor start_guardrails_verification');
  assert.ok(rustSource.includes('pub fn cancel_guardrails_verification'), 'Deve expor cancel_guardrails_verification');
  assert.ok(rustSource.includes('Duration::from_secs(120)'), 'Deve aplicar timeout rígido de 120 segundos');
  assert.ok(rustSource.includes('kill_process_tree'), 'Deve encerrar árvore de processos sem deixar zumbis');
  assert.ok(rustSource.includes('taskkill') && rustSource.includes('"/T"'), 'Deve usar taskkill /F /T /PID no Windows');
  assert.ok(rustSource.includes('guardrails-result-'), 'Deve emitir evento guardrails-result-{project_id}');
  assert.ok(rustSource.includes('MAX_SCAN_FILE_BYTES: u64 = 512 * 1024'), 'Deve ignorar arquivos maiores que 512 KB');

  const stateSource = fs.readFileSync(path.join(rootDir, 'src-tauri', 'src', 'state.rs'), 'utf8');
  assert.ok(stateSource.includes('guardrail_processes'), 'AppState deve rastrear guardrail_processes');

  const libSource = fs.readFileSync(path.join(rootDir, 'src-tauri', 'src', 'lib.rs'), 'utf8');
  assert.ok(libSource.includes('start_guardrails_verification'), 'lib.rs deve registrar start_guardrails_verification');
  assert.ok(libSource.includes('cancel_guardrails_verification'), 'lib.rs deve registrar cancel_guardrails_verification');

  console.log('✓ BL-004 backend runner isolation, timeout, and cancellation contracts verified');

  // 2. Verificar contratos IPC, guardrailsService e guardrailsStore
  const ipcSource = fs.readFileSync(path.join(rootDir, 'src', 'types', 'ipc.ts'), 'utf8');
  assert.ok(ipcSource.includes('SpecRefViolation'), 'ipc.ts deve exportar SpecRefViolation');
  assert.ok(ipcSource.includes('GuardrailVerificationResult'), 'ipc.ts deve exportar GuardrailVerificationResult');
  assert.ok(ipcSource.includes('start_guardrails_verification'), 'ipc.ts deve tipar start_guardrails_verification');
  assert.ok(ipcSource.includes('cancel_guardrails_verification'), 'ipc.ts deve tipar cancel_guardrails_verification');

  const serviceSource = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'services', 'guardrailsService.ts'), 'utf8');
  assert.ok(serviceSource.includes('startVerification'), 'guardrailsService deve prover startVerification');
  assert.ok(serviceSource.includes('cancelVerification'), 'guardrailsService deve prover cancelVerification');

  const storeSource = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'stores', 'guardrailsStore.ts'), 'utf8');
  assert.ok(storeSource.includes('DEBOUNCE_MS = 2000'), 'guardrailsStore deve usar debounce de 2000ms');
  assert.ok(storeSource.includes('MAX_CLI_OUTPUT_LINES = 60'), 'formatFailureForCli deve limitar saída a 60 linhas');
  assert.ok(storeSource.includes('export function formatFailureForCli'), 'Deve exportar formatFailureForCli');
  assert.ok(storeSource.includes('scheduleVerification'), 'Deve exportar scheduleVerification');
  assert.ok(storeSource.includes('cancelProject'), 'Deve exportar cancelProject');

  // 3. Verificar UI (GuardrailsModal, ActiveTaskBanner, StatusBar) e wiring em App.svelte
  const modalSource = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'components', 'GuardrailsModal.svelte'), 'utf8');
  assert.ok(modalSource.includes('role="dialog"'), 'GuardrailsModal deve declarar role="dialog"');
  assert.ok(modalSource.includes('tabindex="-1"'), 'GuardrailsModal deve declarar tabindex="-1"');
  assert.ok(modalSource.includes("e.key === 'Escape'"), 'GuardrailsModal deve fechar com Escape');
  assert.ok(modalSource.includes('Verificar Agora'), 'GuardrailsModal deve ter botão Verificar Agora');
  assert.ok(modalSource.includes('Injetar Falha na CLI'), 'GuardrailsModal deve ter botão Injetar Falha na CLI');

  const bannerSource = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'components', 'ActiveTaskBanner.svelte'), 'utf8');
  assert.ok(bannerSource.includes('guardrail-badge'), 'ActiveTaskBanner deve renderizar guardrail-badge');

  const statusBarSource = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'components', 'StatusBar.svelte'), 'utf8');
  assert.ok(statusBarSource.includes('guardrail-status-chip'), 'StatusBar deve renderizar guardrail-status-chip');

  const appSource = fs.readFileSync(path.join(rootDir, 'src', 'App.svelte'), 'utf8');
  assert.ok(appSource.includes('guardrailsStore.scheduleVerification'), 'App.svelte deve agendar verificação em file-changed-externally');
  assert.ok(appSource.includes('guardrailsStore.cancelProject'), 'App.svelte deve cancelar verificação em closeProject');
  assert.ok(appSource.includes('handleInjectFailureToCli'), 'App.svelte deve implementar handleInjectFailureToCli');
  assert.ok(appSource.includes('Nenhuma sessão de terminal ativa para injetar a falha'), 'App.svelte deve exibir aviso claro quando não há PTY ativo');
  assert.ok(appSource.includes('injectToActiveTerminal'), 'App.svelte deve escrever relatório no stdin do terminal ativo');

  console.log('✓ BL-004 frontend store, UI telemetry, and PTY injection verified');
}

run().catch((err) => {
  console.error('Erro no teste BL-004:', err);
  process.exit(1);
});
