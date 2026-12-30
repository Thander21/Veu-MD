/**
 * TERM-12: memória privada do exe de release, 30 s depois de iniciar com este
 * repositório, 5 abas e o terminal salvo como aberto. Mediana de 3 medições.
 * Mostra também quem consome: cada processo, o heap da página e os maiores scripts.
 * Requer `npm run build:release` antes. As medições são em sequência porque
 * janelas sobrepostas mudam o que o WebView2 mantém em memória.
 */
import { strict as assert } from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, createProfile, processTree, removeProfile, sleep, startVeu, waitFor } from './lib/live_app.mjs';

const LIMIT_MB = 200;
const RUNS = 3;
const SETTLE_MS = 30_000;
const TABS = ['README.md', 'AGENTS.md', 'Docs/c.md', '.specs/STATE.md', 'package.json'];

const tabs = TABS.map((name) => {
  const file = path.join(ROOT, name);
  assert.ok(fs.existsSync(file), `A medição precisa de ${name}`);
  return { id: file, path: file, title: path.basename(file), isMarkdown: file.endsWith('.md') };
});
const project = {
  id: 'measure',
  name: path.basename(ROOT),
  folderPath: ROOT,
  terminalOrientation: 'horizontal',
  terminalOpen: true,
  terminalMaximized: false,
  tabs,
  activeTabId: tabs[0].id,
  lastOpenedAt: 0
};

/** Grava no perfil a sessão que o usuário teria deixado ao fechar com o terminal aberto. */
async function seedSession(/** @type {string} */ profile) {
  const veu = await startVeu(profile);
  try {
    const evaluate = await veu.connect();
    await waitFor(() => evaluate(`!!document.querySelector('.app-layout')`), 'a interface');
    await evaluate(`(() => {
      localStorage.setItem('veu_open_projects', ${JSON.stringify(JSON.stringify([project]))});
      localStorage.setItem('veu_active_project_id', 'measure');
    })()`);
    // O WebView2 grava o localStorage no disco alguns segundos depois
    await sleep(8_000);
  } finally {
    await veu.stop();
  }
}

const mb = (/** @type {number} */ bytes) => (bytes / 1024 / 1024).toFixed(1);

/** O que a página carregou, para explicar o processo `renderer`. */
const PAGE_REPORT = `(() => {
  const scripts = performance.getEntriesByType('resource')
    .filter((r) => r.name.endsWith('.js'))
    .sort((a, b) => b.decodedBodySize - a.decodedBodySize)
    .slice(0, 5)
    .map((r) => r.name.split('/').pop().replace(/-[^-]{8}\\.js$/, '') + ' ' + Math.round(r.decodedBodySize / 1024) + ' KB');
  return { heap: performance.memory.usedJSHeapSize, nodes: document.querySelectorAll('*').length, scripts };
})()`;

/** @returns {Promise<number>} memória privada total em MB */
async function measure(/** @type {string} */ profile) {
  const veu = await startVeu(profile);
  try {
    await sleep(SETTLE_MS);
    const tree = processTree(veu.pid);
    const evaluate = await veu.connect();
    const openTabs = await evaluate(`document.querySelectorAll('.tabbar .tab').length`);
    assert.equal(openTabs, TABS.length, 'a sessão medida precisa ter as 5 abas');
    const shells = tree.filter((p) => /^(pwsh|powershell|cmd|bash|conhost|OpenConsole)\b/i.test(p.role));
    assert.deepEqual(shells, [], 'nenhum shell pode existir antes de o terminal ser aberto');

    const total = tree.reduce((sum, p) => sum + p.privateBytes, 0);
    const page = await evaluate(PAGE_REPORT);
    tree.sort((a, b) => b.privateBytes - a.privateBytes);
    console.log(`${mb(total)} MB: ${tree.map((p) => `${p.role} ${mb(p.privateBytes)}`).join(', ')}`);
    console.log(`  página: heap ${mb(page.heap)} MB, ${page.nodes} elementos, scripts ${page.scripts.join(', ')}`);
    return total / 1024 / 1024;
  } finally {
    await veu.stop();
  }
}

const seeded = createProfile();
try {
  await seedSession(seeded);
  const totals = [];
  for (let run = 0; run < RUNS; run++) {
    const profile = createProfile();
    try {
      fs.cpSync(seeded, profile, { recursive: true });
      totals.push(await measure(profile));
    } finally {
      removeProfile(profile);
    }
  }
  const median = totals.sort((a, b) => a - b)[Math.floor(RUNS / 2)];
  assert.ok(median <= LIMIT_MB, `TERM-12: mediana de ${median.toFixed(1)} MB passa de ${LIMIT_MB} MB`);
  console.log(`✓ TERM-12 mediana de ${median.toFixed(1)} MB (limite ${LIMIT_MB} MB)`);
} finally {
  removeProfile(seeded);
}
