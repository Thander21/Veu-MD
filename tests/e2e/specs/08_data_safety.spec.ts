import { test, expect, type Page } from '@playwright/test';
import { setupTauriMock, type MockIpcOptions } from '../fixtures/mockIpc';

const ALPHA = '/workspace/alpha';
const OUTRA = `${ALPHA}/outra.md`;
const NOTAS = `${ALPHA}/notas.md`;
const MAIN = `${ALPHA}/main.rs`;
const EXTRA_FILES = { [OUTRA]: '# Outra\n\nTexto da outra nota.\n' };

const primary = (page: Page) => page.locator('.primary-pane .ProseMirror');
const secondary = (page: Page) => page.locator('.secondary-pane .ProseMirror');
const tree = (page: Page) => page.getByRole('region', { name: 'Árvore de arquivos' });

type OpenOptions = MockIpcOptions & {
  /** Arquivos abertos em abas antes de `notas.md`, que termina ativo. */
  openFirst?: string[];
};

async function openVeu(page: Page, { openFirst = [], ...options }: OpenOptions = {}) {
  await setupTauriMock(page, { files: EXTRA_FILES, ...options });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  for (const path of [...openFirst, NOTAS]) {
    const name = path.split('/').pop()!;
    await tree(page).getByRole('button', { name }).click();
    await expect(page.locator('.tabbar .tab.active', { hasText: name })).toBeVisible();
  }
  await expect(primary(page)).toContainText('Notas Alpha');
}

const fileContent = (page: Page, path: string): Promise<string> =>
  page.evaluate((p) => (window as any).__VEU_E2E__.getFileContent(p), path);
const allFiles = (page: Page): Promise<Record<string, string>> =>
  page.evaluate(() => (window as any).__VEU_E2E__.getFiles());

const callsTo = (page: Page, cmd: string): Promise<number> =>
  page.evaluate((c) => (window as any).__VEU_E2E__.getCalls(c).length, cmd);

/** Digita no fim do título, o que mantém a frase inteira em uma linha do arquivo. */
async function typeInTitle(page: Page, pane: ReturnType<typeof primary>, text: string) {
  await pane.locator('h1').click();
  await page.keyboard.press('End');
  await page.keyboard.type(text);
}

/** Clica sem as esperas do Playwright, para a ação ocorrer antes do debounce do editor. */
const clickNow = (page: Page, target: ReturnType<Page['locator']>) =>
  target.evaluate((el) => (el as HTMLElement).click());

/** O modal cobre o editor, então o texto entra pela view, como a última tecla antes do diálogo. */
const typeWhileModalIsOpen = (page: Page, text: string) =>
  page.evaluate((t) => {
    const view = (window as any).__veuActiveEditorView;
    view.dispatch(view.state.tr.insertText(t, view.state.doc.firstChild.nodeSize - 1));
  }, text);

/** O texto foi para `path` e todos os outros arquivos seguem iguais, mesmo depois do auto-save. */
async function expectOnlyChanged(page: Page, before: Record<string, string>, path: string, text: string) {
  await expect.poll(() => fileContent(page, path), { timeout: 5_000 }).toContain(text);
  await page.waitForTimeout(1_400);
  const after = await allFiles(page);
  expect(after[path]).toContain(text);
  expect({ ...after, [path]: '' }).toEqual({ ...before, [path]: '' });
}

test.describe('08_data_safety — Cada edição fica no próprio arquivo', () => {
  const exits: Array<{ name: string; options?: OpenOptions; leave: (page: Page) => Promise<unknown> }> = [
    {
      name: 'abrir outro documento pela árvore',
      leave: (page) => clickNow(page, tree(page).getByRole('button', { name: 'outra.md' })),
    },
    {
      name: 'trocar de aba',
      options: { openFirst: [OUTRA] },
      leave: (page) => clickNow(page, page.locator('.tabbar .tab', { hasText: 'outra.md' })),
    },
    {
      name: 'fechar a aba',
      options: { openFirst: [OUTRA] },
      leave: (page) =>
        clickNow(page, page.locator('.tabbar .tab', { hasText: 'notas.md' }).getByTitle('Fechar aba')),
    },
    {
      name: 'trocar de projeto',
      options: { twoProjects: true },
      leave: (page) => clickNow(page, page.getByRole('button', { name: 'Alternar para o projeto beta' })),
    },
    {
      name: 'abrir um projeto novo',
      options: { dialogResult: '/workspace/gama' },
      leave: (page) => clickNow(page, page.getByRole('button', { name: 'Abrir outro projeto' })),
    },
  ];

  for (const { name, options, leave } of exits) {
    test(`SAFE-01 SAFE-02 ${name} logo após digitar grava só o arquivo digitado`, async ({ page }) => {
      await openVeu(page, options);
      const before = await allFiles(page);
      await typeInTitle(page, primary(page), ' DIGITADO');
      await leave(page);
      await expectOnlyChanged(page, before, NOTAS, '# Notas Alpha DIGITADO');
    });
  }

  test('SAFE-01 SAFE-02 fechar o projeto ativo logo após digitar grava só o arquivo digitado', async ({ page }) => {
    await openVeu(page, { twoProjects: true });
    const before = await allFiles(page);
    await page.getByTitle('Fechar Projeto', { exact: true }).click();
    const confirm = page.locator('.modal-footer').getByRole('button', { name: 'Fechar Projeto' });
    await expect(confirm).toBeVisible();
    await typeWhileModalIsOpen(page, ' DIGITADO');
    await clickNow(page, confirm);
    await expectOnlyChanged(page, before, NOTAS, 'DIGITADO');
  });

  test('SAFE-01 SAFE-02 fechar um projeto em segundo plano não perde a edição do projeto ativo', async ({ page }) => {
    await openVeu(page, { twoProjects: true });
    const before = await allFiles(page);
    await page.getByRole('button', { name: 'Alternar para o projeto beta' }).click({ button: 'right' });
    const confirm = page.locator('.modal-footer').getByRole('button', { name: 'Fechar Projeto' });
    await expect(confirm).toBeVisible();
    await typeWhileModalIsOpen(page, ' DIGITADO');
    await clickNow(page, confirm);
    await expectOnlyChanged(page, before, NOTAS, '# Notas Alpha DIGITADO');
  });

  test('SAFE-01 SAFE-02 trocar o documento do painel secundário grava só o arquivo digitado', async ({ page }) => {
    await openVeu(page, { openFirst: [OUTRA, MAIN] });
    const before = await allFiles(page);
    await page.keyboard.press('Control+\\');
    await expect(secondary(page)).toContainText('Outra');
    await typeInTitle(page, secondary(page), ' DIGITADO');
    await page.locator('.secondary-tab-select').evaluate((el, id) => {
      (el as HTMLSelectElement).value = id;
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }, MAIN);
    await expectOnlyChanged(page, before, OUTRA, '# Outra DIGITADO');
  });

  test('SAFE-02 fechar a janela grava as edições dos dois painéis antes de encerrar', async ({ page }) => {
    await openVeu(page, { openFirst: [OUTRA] });
    await page.keyboard.press('Control+\\');
    await expect(secondary(page)).toContainText('Outra');
    await typeInTitle(page, primary(page), ' UM');
    await typeInTitle(page, secondary(page), ' DOIS');
    await page.evaluate(() => (window as any).__VEU_E2E__.emitEvent('tauri://close-requested', null));
    await expect.poll(() => callsTo(page, 'plugin:window|destroy')).toBe(1);
    expect(await fileContent(page, NOTAS)).toContain('# Notas Alpha UM');
    expect(await fileContent(page, OUTRA)).toContain('# Outra DOIS');
  });

  test('SAFE-01 SAFE-02 editar código e trocar de documento grava só o arquivo digitado', async ({ page }) => {
    await openVeu(page, { openFirst: [MAIN] });
    const before = await allFiles(page);
    await page.locator('.tabbar .tab', { hasText: 'main.rs' }).click();
    await page.locator('.primary-pane .cm-line').first().click();
    await page.keyboard.press('Home');
    await page.keyboard.type('// DIGITADO ');
    await clickNow(page, page.locator('.tabbar .tab', { hasText: 'notas.md' }));
    await expectOnlyChanged(page, before, MAIN, '// DIGITADO fn main()');
  });
});
