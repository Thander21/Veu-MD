import { strict as assert } from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import ts from 'typescript';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function loadTsModule(relPath, customRequire = () => ({})) {
  const fullPath = path.join(rootDir, relPath);
  const rawTs = fs.readFileSync(fullPath, 'utf8');
  const transpiled = ts.transpileModule(rawTs, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;

  const moduleObj = { exports: {} };
  const fn = new Function('require', 'module', 'exports', transpiled);
  fn(customRequire, moduleObj, moduleObj.exports);
  return moduleObj.exports;
}

export async function run() {
  console.log('--- Testando: Captura de Decisões (ADR) & Sincronização de Checklists (BL-005) ---');

  const adrUtils = loadTsModule('src/lib/utils/adrAndChecklist.ts');

  // 1. Parser de perguntas no terminal (opções numeradas + ANSI + confirmações)
  const numberedAnsi =
    '\x1b[36mQual banco de dados devemos usar?\x1b[0m\n1. SQLite local\n2. PostgreSQL\n';
  const parsedNum = adrUtils.parseTerminalDecisionPrompt(numberedAnsi);
  assert.ok(parsedNum, 'Deve detectar opções numeradas');
  assert.equal(parsedNum.question, 'Qual banco de dados devemos usar?');
  assert.equal(parsedNum.options.length, 2);
  assert.equal(parsedNum.options[0].value, '1');
  assert.equal(parsedNum.options[1].value, '2');

  const confirmParsed = adrUtils.parseTerminalDecisionPrompt('Deseja aplicar a migração? [y/N]');
  assert.ok(confirmParsed, 'Deve detectar prompt [y/N]');
  assert.equal(confirmParsed.options[0].value, 'y');
  assert.equal(confirmParsed.options[1].value, 'n');

  const questionParsed = adrUtils.parseTerminalDecisionPrompt('Qual prefixo de rota prefere?');
  assert.ok(questionParsed, 'Deve detectar pergunta terminada com ?');
  assert.equal(questionParsed.options.length, 0);

  const nonQuestion = adrUtils.parseTerminalDecisionPrompt('Compiling veu-md v1.0.0\nFinished dev target');
  assert.equal(nonQuestion, null, 'Logs comuns não devem disparar cartão de decisão');

  console.log('✓ BL-005 terminal decision prompt parser verified');

  // 2. Card UI e envio ao PTY stdin / dismiss sem tocar PTY
  const cardSource = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'components', 'TerminalDecisionCard.svelte'), 'utf8');
  assert.ok(cardSource.includes('onSubmit') && cardSource.includes('onDismiss'));
  assert.ok(cardSource.includes('Enviar &amp; ADR') || cardSource.includes('Enviar & ADR'));

  const termSource = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'components', 'TerminalPanel.svelte'), 'utf8');
  assert.ok(termSource.includes('<TerminalDecisionCard'));
  assert.ok(termSource.includes("writeTerminalIpc(sessionId, payload.choice + '\\r')"));
  assert.ok(termSource.includes('handleDecisionDismiss'));

  console.log('✓ BL-005 decision card UI and PTY stdin submit verified');

  // 3. Escritor ADR em spec.md (sem duplicar cabeçalho, preservando GFM) + resolveSiblingSpecPath + isDirty guard
  const baseSpec = '# Feature Spec\n\n## Goals\n- Goal 1\n\n## Sources\n- BL-005\n';
  const withFirstAdr = adrUtils.appendAdrToSpecMarkdown(baseSpec, {
    question: 'Qual banco usar?',
    choice: '1',
    rationale: 'Zero configuração externa',
    timestamp: '2026-11-23 10:00'
  });
  assert.ok(withFirstAdr.includes('## Decisões Tomadas'));
  assert.ok(withFirstAdr.includes('- **Decisão**: 1'));
  assert.ok(withFirstAdr.includes('## Sources'));

  const withSecondAdr = adrUtils.appendAdrToSpecMarkdown(withFirstAdr, {
    question: 'Habilitar cache?',
    choice: 'y',
    rationale: 'Reduz latência',
    timestamp: '2026-11-23 10:05'
  });
  const headingMatches = withSecondAdr.match(/^## Decisões Tomadas/gm) || [];
  assert.equal(headingMatches.length, 1, 'Não deve duplicar seção ## Decisões Tomadas');
  assert.ok(withSecondAdr.includes('- **Decisão**: y'));

  assert.equal(
    adrUtils.resolveSiblingSpecPath('W:\\proj\\.specs\\features\\f1\\tasks.md', []),
    'W:\\proj\\.specs\\features\\f1\\spec.md'
  );
  assert.equal(
    adrUtils.resolveSiblingSpecPath(null, ['a.md', 'W:/proj/spec.md']),
    'W:/proj/spec.md'
  );

  const appSource = fs.readFileSync(path.join(rootDir, 'src', 'App.svelte'), 'utf8');
  assert.ok(appSource.includes('handleTerminalDecisionSubmit'));
  assert.ok(appSource.includes('openTab && openTab.isDirty'));
  assert.ok(appSource.includes('ADR não gravado automaticamente para evitar sobrescrita'));

  console.log('✓ BL-005 ADR markdown writer and isDirty guard verified');

  // 4. Sincronização bidirecional de checklists (- [ ] -> - [x]) e próxima tarefa
  const tasksMd = [
    '# Tasks',
    '- [ ] **T1**: Criar parser de decisão',
    '- [ ] T2 - Integrar no TerminalPanel',
    '- [x] T0: Já concluída'
  ].join('\n');

  const synced = adrUtils.markTaskCompletedInMarkdown(tasksMd, 'T1', 'Criar parser de decisão');
  assert.equal(synced.changed, true);
  assert.ok(synced.updated.includes('- [x] **T1**: Criar parser de decisão'));
  assert.ok(synced.updated.includes('- [ ] T2 - Integrar no TerminalPanel'));

  const taskLockMod = loadTsModule('src/lib/stores/taskLockStore.ts', (id) => {
    if (id === 'svelte/store') {
      return {
        writable: (v) => ({ subscribe: () => () => {}, set: () => {}, update: () => {} })
      };
    }
    return {};
  });
  const remaining = taskLockMod.extractTasksFromMarkdown(synced.updated, 'tasks.md');
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, 'T2');

  assert.ok(appSource.includes('handleCompleteLockedTask'));
  assert.ok(appSource.includes('Próxima tarefa preparada:'));
  assert.ok(appSource.includes('salve o arquivo antes de sincronizar [x]'));

  console.log('✓ BL-005 bidirectional checklist sync and next-task prep verified');
}

run().catch((err) => {
  console.error('Erro no teste BL-005:', err);
  process.exit(1);
});
