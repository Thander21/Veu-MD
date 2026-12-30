import { strict as assert } from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const vite = await createServer({
  root,
  configFile: false,
  logLevel: 'error',
  server: { middlewareMode: true },
  appType: 'custom'
});

try {
  const modal = await vite.ssrLoadModule('/src/lib/stores/modalStore.ts');
  /** @type {any} */
  let shown;
  modal.modalStore.subscribe((/** @type {any} */ s) => (shown = s));
  const nextDialog = () => new Promise((resolve) => setTimeout(resolve, 20));
  const question = modal.openChoiceModalStore({ title: 'pergunta', message: '', confirmText: 'sim', cancelText: 'depois' });
  const warning = modal.openAlertModalStore({ title: 'aviso', message: '' });
  assert.equal(shown.title, 'pergunta', 'um aviso não ocupa o lugar da pergunta');
  modal.confirmActiveModal();
  assert.equal(await question, 'confirm');
  await nextDialog();
  assert.deepEqual([shown.visible, shown.title], [true, 'aviso'], 'o aviso aparece depois da resposta');
  modal.confirmActiveModal();
  await warning;
  await nextDialog();
  assert.equal(shown.visible, false);
  console.log('✓ SAFE-19 nenhum diálogo substitui outro sem resposta');

  const { unconfirmedShell, applyMarker, noteWrite, isConfirmedIdle } = await vite.ssrLoadModule(
    '/src/lib/utils/shellState.ts'
  );
  const ID = 'term-a';
  /**
   * Aplica marcadores (`A;0`) e gravações (`> texto`) na ordem em que ocorrem.
   * @param {string[]} events
   */
  const idleAfter = (...events) =>
    isConfirmedIdle(
      events.reduce((state, event) => {
        if (event.startsWith('> ')) return noteWrite(state, event.slice(2));
        const [kind, ...rest] = event.split(';');
        return applyMarker(state, [kind, ID, ...rest].join(';'));
      }, unconfirmedShell(ID))
    );

  assert.equal(idleAfter('H', 'A;0'), true, 'shell com ganchos e no prompt está parado');

  assert.equal(idleAfter('H', 'A;0', '> ping\r'), false, 'linha enviada, antes de o shell avisar');
  assert.equal(idleAfter('H', 'A;0', '> ping\r', 'C'), false);
  assert.equal(idleAfter('H', 'A;0', '> a\r', 'C', 'A;0', 'C'), false, 'segundo comando já digitado');
  assert.equal(idleAfter('H', 'A;0', '> ping\r', 'C', 'A;0'), true, 'o comando terminou');
  console.log('✓ TERM-01 comando em execução não é shell parado');

  assert.equal(idleAfter('H', 'A;0', '> a\nb'), false, 'texto colado com quebra de linha');
  assert.equal(idleAfter('H', 'A;0', '> ping\r', 'C', '> \x03', '> \x0c'), false, 'Ctrl+C e Limpar não encerram');
  console.log('✓ TERM-02 colar, Ctrl+C e Limpar não confirmam shell parado');

  assert.equal(idleAfter('H', 'A;1'), false, 'job em segundo plano');
  assert.equal(idleAfter('H', 'A;1', '> \r', 'C', 'A;0'), true, 'o job terminou');
  console.log('✓ TERM-03 job em segundo plano não é shell parado');

  assert.equal(idleAfter(), false);
  assert.equal(idleAfter('H'), false, 'ganchos sem prompt');
  assert.equal(idleAfter('A;0'), false, 'prompt sem o gancho de comando');
  assert.equal(idleAfter('H', 'A'), false, 'contagem de jobs ausente');
  let foreign = applyMarker(unconfirmedShell(ID), `H;${ID}`);
  foreign = applyMarker(foreign, 'A;outra;0');
  foreign = applyMarker(foreign, 'A');
  assert.equal(isConfirmedIdle(foreign), false, 'marcador que não é desta sessão');
  assert.equal(idleAfter('H', 'A;0', '> texto'), true, 'texto ainda não enviado');
  assert.equal(idleAfter('> claude\r', 'H', 'A;0'), false, 'linha enviada antes do primeiro prompt');
  assert.equal(idleAfter('> claude\r', 'H', 'A;0', 'C', 'A;0'), true, 'a linha adiantada já rodou');
  console.log('✓ TERM-04 sem confirmação completa o shell não é tratado como parado');
} finally {
  await vite.close();
}
