/**
 * TERM-01 a TERM-04 e TERM-06 no exe de release, com shells de verdade: abre uma sessão por
 * situação, oculta o terminal uma vez e confere quais processos continuam vivos.
 * Requer `npm run build:release` antes.
 */
import { strict as assert } from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { createProfile, removeProfile, sleep, startVeu, waitFor } from './lib/live_app.mjs';

const CTRL_C = '\x03';
const LINGERS = 'try { Start-Sleep 90 } finally { Start-Sleep 90 }';

// Fora da pasta temporária, que ele prenderia até terminar: sem pai, não é encerrado junto com o Veu
const ORPHAN = 'cmd /c "cd /d C:\\ & start /b ping -n 90 127.0.0.1"';

/** @type {Array<{ name: string, id: string, keys: string[], survives: boolean }>} */
const SITUATIONS = [
  { name: 'parado no prompt', id: 'TERM-06', keys: [], survives: false },
  { name: 'de volta ao prompt depois de um comando que falhou', id: 'TERM-06', keys: ['cmd /c exit 1'], survives: false },
  { name: 'comando interno com saída 45%', id: 'TERM-01', keys: [`Write-Host -NoNewline '45%'; Start-Sleep 90`], survives: true },
  { name: 'comando que continua depois de Ctrl+C', id: 'TERM-02', keys: [LINGERS, CTRL_C], survives: true },
  { name: 'programa aguardando entrada', id: 'TERM-03', keys: ['cmd'], survives: true },
  { name: 'programa cujo processo pai já terminou', id: 'TERM-04', keys: [ORPHAN], survives: true },
  { name: 'job em segundo plano', id: 'TERM-03', keys: ['$null = Start-Job { Start-Sleep 90 }'], survives: true },
  { name: 'prompt trocado, sem os marcadores', id: 'TERM-04', keys: [`function prompt { 'PS C:\\> ' }`], survives: true }
];

const profile = createProfile();
const workspace = path.join(profile, 'projeto');
fs.mkdirSync(path.join(workspace, 'pasta'), { recursive: true });
fs.writeFileSync(path.join(workspace, 'pasta', 'nota.md'), '# Nota\n');

/** @param {number} pid */
function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

const veu = await startVeu(path.join(profile, 'webview'));
try {
  const evaluate = await veu.connect();
  const click = (/** @type {string} */ selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const sessionCount = () => evaluate(`document.querySelectorAll('.xterm').length`);

  /** Cola o texto no xterm da sessão ativa, como o usuário faria. */
  const paste = (/** @type {string} */ text) =>
    evaluate(`(() => {
      const input = document.querySelector('.term-wrapper:not(.hidden) .xterm-helper-textarea');
      const clipboardData = new DataTransfer();
      clipboardData.setData('text/plain', ${JSON.stringify(text)});
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
    })()`);
  /** @param {string} key @param {number} keyCode @param {boolean} [ctrlKey] */
  const press = (key, keyCode, ctrlKey = false) =>
    evaluate(`document.querySelector('.term-wrapper:not(.hidden) .xterm-helper-textarea').dispatchEvent(
      new KeyboardEvent('keydown', { key: '${key}', keyCode: ${keyCode}, ctrlKey: ${ctrlKey}, bubbles: true, cancelable: true }))`);

  await waitFor(() => evaluate(`!!document.querySelector('.app-layout')`), 'a interface');
  const project = { id: 'live', name: 'projeto', folderPath: workspace, terminalOrientation: 'horizontal', tabs: [], activeTabId: null };
  await evaluate(`localStorage.setItem('veu_open_projects', ${JSON.stringify(JSON.stringify([project]))});
    localStorage.setItem('veu_active_project_id', 'live');
    setTimeout(() => location.reload())`);
  await waitFor(() => evaluate(`!!document.querySelector('[title="Abrir terminal aqui"]')`).catch(() => false), 'o projeto');

  const TOGGLE = `[title="Alternar Terminal (Ctrl+')"]`;
  /** O botão abre o shell padrão; a pasta do Explorer abre sempre o Windows PowerShell. */
  const shells = [
    { shell: 'shell padrão', open: async () => click((await sessionCount()) ? '[title="Nova Sessão do Terminal"]' : TOGGLE) },
    { shell: 'Windows PowerShell', open: () => click('[title="Abrir terminal aqui"]') }
  ];

  const sessions = [];
  for (const { shell, open } of shells) {
    for (const situation of SITUATIONS) {
      const expected = (await sessionCount()) + 1;
      await open();
      await waitFor(async () => (await sessionCount()) === expected, 'a sessão nova');
      const report = path.join(workspace, `${expected}.txt`);
      await sleep(2_500);
      await paste(`[IO.File]::WriteAllText('${report}', "$PID $($PSVersionTable.PSVersion)")`);
      await press('Enter', 13);
      const [pid, version] = (await waitFor(async () => fs.existsSync(report) ? fs.readFileSync(report, 'utf8') : '', `o shell ${expected}`)).split(' ');
      for (const keys of situation.keys) {
        await sleep(700);
        if (keys === CTRL_C) {
          await press('c', 67, true);
        } else {
          await paste(keys);
          await press('Enter', 13);
        }
      }
      sessions.push({ ...situation, shell: `${shell} ${version}`, pid: Number(pid) });
    }
  }
  await sleep(3_000);
  for (const s of sessions) assert.ok(isAlive(s.pid), `${s.shell}, ${s.name}: morreu antes de ocultar`);

  await click(TOGGLE);
  await sleep(4_000);
  const wrong = sessions.filter((s) => isAlive(s.pid) !== s.survives);
  for (const s of sessions) {
    const outcome = isAlive(s.pid) ? 'mantido' : 'encerrado';
    console.log(`${wrong.includes(s) ? '✗' : '✓'} ${s.id} ${s.shell}: ${s.name} → ${outcome}`);
  }
  assert.equal(wrong.length, 0, `${wrong.length} sessões com o desfecho errado`);
} finally {
  await veu.stop();
  removeProfile(profile);
}
