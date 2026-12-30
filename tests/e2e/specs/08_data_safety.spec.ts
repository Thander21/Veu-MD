import { test, expect, type Page } from '@playwright/test';
import { setupTauriMock, type MockIpcOptions } from '../fixtures/mockIpc';

const ALPHA = '/workspace/alpha';
const OUTRA = `${ALPHA}/outra.md`;
const NOTAS = `${ALPHA}/notas.md`;
const MAIN = `${ALPHA}/main.rs`;
const TXT = `${ALPHA}/lista.txt`;
const EXTRA_FILES = { [OUTRA]: '# Outra\n\nTexto da outra nota.\n', [TXT]: 'item um\n' };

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

async function revertInAudit(page: Page) {
  await page.getByTitle('Abrir resumo de alterações Git e Diff').click();
  await page.getByTitle('Reverter alterações deste arquivo (Rollback)').click();
  await page.getByRole('button', { name: 'Confirmar' }).click();
  await page.getByRole('button', { name: 'Fechar (Esc)' }).or(page.getByTitle('Fechar (Esc)')).first().click();
}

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

  test('SAFE-03 ir para um .txt com a gravação ainda em curso mantém o Markdown do .md', async ({ page }) => {
    await openVeu(page, { openFirst: [TXT] });
    const before = await allFiles(page);
    await typeInTitle(page, primary(page), ' UM');
    await page.evaluate(() => (window as any).__VEU_E2E__.holdWrites());
    await clickNow(page, page.locator('.tabbar .tab', { hasText: 'lista.txt' }));
    await page.keyboard.type(' DOIS');
    await page.evaluate(() => (window as any).__VEU_E2E__.releaseWrites());
    await expect(page.locator('.primary-pane .cm-content')).toContainText('item um');
    await expectOnlyChanged(page, before, NOTAS, '# Notas Alpha UM DOIS\n');
    expect(await fileContent(page, NOTAS)).toContain('```mermaid\ngraph TD');
    expect(await fileContent(page, NOTAS)).toContain('$E = mc^2$');
  });

  test('SAFE-04 editar o mesmo documento nos dois painéis mantém todas as edições', async ({ page }) => {
    await openVeu(page, { openFirst: [OUTRA] });
    const before = await allFiles(page);
    await page.keyboard.press('Control+\\');
    await page.locator('.secondary-tab-select').selectOption({ label: 'notas.md' });
    await expect(secondary(page)).toContainText('Notas Alpha');
    await typeInTitle(page, primary(page), ' UM');
    await typeInTitle(page, secondary(page), ' DOIS');
    await typeInTitle(page, primary(page), ' TRES');
    await expect(secondary(page).locator('h1')).toHaveText('Notas Alpha UM DOIS TRES');
    await expect(primary(page).locator('h1')).toHaveText('Notas Alpha UM DOIS TRES');
    await expectOnlyChanged(page, before, NOTAS, '# Notas Alpha UM DOIS TRES\n');
  });

  for (const pane of ['primário', 'secundário'] as const) {
    test(`SAFE-05 colar imagem no painel ${pane} insere só no documento desse painel`, async ({ page }) => {
      await openVeu(page, { openFirst: [OUTRA] });
      await page.keyboard.press('Control+\\');
      await expect(secondary(page)).toContainText('Outra');
      const before = await allFiles(page);
      const [target, other, path] =
        pane === 'primário' ? [primary(page), secondary(page), NOTAS] : [secondary(page), primary(page), OUTRA];
      await typeInTitle(page, target, ' ');
      await target.evaluate((el) => {
        const clipboardData = new DataTransfer();
        clipboardData.items.add(new File([new Uint8Array([1, 2, 3])], 'x.png', { type: 'image/png' }));
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
      });
      await expect(target.locator('img[title^="img_"]')).toHaveCount(1);
      await expect(other.locator('img[title^="img_"]')).toHaveCount(0);
      await expectOnlyChanged(page, before, path, '](./assets/img_');
    });
  }

  test('SAFE-04 editar o mesmo código nos dois painéis mantém todas as edições', async ({ page }) => {
    await openVeu(page, { openFirst: [MAIN] });
    const before = await allFiles(page);
    await page.locator('.tabbar .tab', { hasText: 'main.rs' }).click();
    await page.keyboard.press('Control+\\');
    await page.locator('.secondary-tab-select').selectOption({ label: 'main.rs' });
    for (const [pane, text] of [['primary', '// UM '], ['secondary', '// DOIS '], ['primary', '// TRES ']]) {
      await page.locator(`.${pane}-pane .cm-line`).first().click();
      await page.keyboard.press('Home');
      await page.keyboard.type(text);
    }
    await expect(page.locator('.secondary-pane .cm-line').first()).toHaveText('// TRES // DOIS // UM fn main() {');
    await expectOnlyChanged(page, before, MAIN, '// TRES // DOIS // UM fn main()');
  });

  const NEW_NOTES = '# Notas Alpha\n\nTrecho de outro programa.\n';

  /** O editor mostra o texto novo e a edição seguinte o mantém no arquivo. */
  async function expectShownAndKept(page: Page, pane: ReturnType<typeof primary>, path: string, title: string) {
    await expect(pane).toContainText('Trecho de outro programa.');
    await typeInTitle(page, pane, ' DIGITADO');
    await expect.poll(() => fileContent(page, path)).toBe(`# ${title} DIGITADO\n\nTrecho de outro programa.`);
  }

  const changeOnDisk = (page: Page, path: string, content: string, notify = false) =>
    page.evaluate(
      ([p, c, n]) => {
        const veu = (window as any).__VEU_E2E__;
        veu.setFile(p, c);
        if (n) veu.emitEvent('file-changed-externally', p);
      },
      [path, content, notify] as const
    );

  test('SAFE-07 SAFE-22 mudança externa aparece no painel ativo sem trocar de aba', async ({ page }) => {
    await openVeu(page);
    await changeOnDisk(page, NOTAS, NEW_NOTES, true);
    await expectShownAndKept(page, primary(page), NOTAS, 'Notas Alpha');
  });

  test('SAFE-07 SAFE-22 mudança externa aparece no painel secundário sem trocar de aba', async ({ page }) => {
    await openVeu(page, { openFirst: [OUTRA] });
    await page.keyboard.press('Control+\\');
    await expect(secondary(page)).toContainText('Outra');
    await expect
      .poll(() => page.evaluate(() => (window as any).__VEU_E2E__.getCalls('watch_file').at(-1)))
      .toEqual({ path: NOTAS, secondary: OUTRA });
    await changeOnDisk(page, OUTRA, '# Outra\n\nTrecho de outro programa.\n', true);
    await expectShownAndKept(page, secondary(page), OUTRA, 'Outra');
  });

  test('SAFE-07 mudança feita com outra aba ativa aparece ao voltar para o documento', async ({ page }) => {
    await openVeu(page, { openFirst: [OUTRA] });
    await page.locator('.tabbar .tab', { hasText: 'outra.md' }).click();
    await changeOnDisk(page, NOTAS, NEW_NOTES);
    await page.locator('.tabbar .tab', { hasText: 'notas.md' }).click();
    await expectShownAndKept(page, primary(page), NOTAS, 'Notas Alpha');
  });

  test('SAFE-07 mudança feita com outra aba ativa aparece ao fechar essa aba', async ({ page }) => {
    await openVeu(page, { openFirst: [OUTRA] });
    await page.locator('.tabbar .tab', { hasText: 'outra.md' }).click();
    await changeOnDisk(page, NOTAS, NEW_NOTES);
    await page.locator('.tabbar .tab', { hasText: 'outra.md' }).getByTitle('Fechar aba').click();
    await expectShownAndKept(page, primary(page), NOTAS, 'Notas Alpha');
  });

  test('SAFE-07 mudança feita com outro projeto ativo aparece ao voltar para o projeto', async ({ page }) => {
    await openVeu(page, { twoProjects: true });
    await page.getByRole('button', { name: 'Alternar para o projeto beta' }).click();
    await expect(primary(page)).toContainText('Projeto Beta');
    await changeOnDisk(page, NOTAS, NEW_NOTES);
    await page.getByRole('button', { name: 'Alternar para o projeto alpha' }).click();
    await expectShownAndKept(page, primary(page), NOTAS, 'Notas Alpha');
  });

  const keepMine = (page: Page) => page.getByRole('button', { name: 'Manter meu texto' });
  const loadDisk = (page: Page) => page.getByRole('button', { name: 'Carregar do disco' });

  /** Digita e, antes do auto-save, outro programa grava o mesmo arquivo. */
  async function openConflict(page: Page, notify = true) {
    await openVeu(page);
    await typeInTitle(page, primary(page), ' MEU');
    await changeOnDisk(page, NOTAS, NEW_NOTES, notify);
    await expect(page.locator('.modal-message')).toContainText('"notas.md"');
  }

  for (const [how, notify] of [['avisada pelo watcher', true], ['percebida só ao gravar', false]] as const) {
    test(`SAFE-19 mudança no disco ${how} com edição pendente pausa a gravação e pergunta`, async ({ page }) => {
      await openConflict(page, notify);
      await expect(keepMine(page)).toBeVisible();
      await expect(loadDisk(page)).toBeVisible();
      // Um Enter já a caminho do editor não pode escolher por engano
      await page.keyboard.press('Enter');
      await page.waitForTimeout(1_400);
      await expect(keepMine(page)).toBeVisible();
      expect(await fileContent(page, NOTAS)).toBe(NEW_NOTES);
    });
  }

  test('SAFE-19 adiar a decisão mantém a gravação pausada e a pergunta volta no Ctrl+S', async ({ page }) => {
    await openConflict(page);
    await page.keyboard.press('Escape');
    await expect(keepMine(page)).toBeHidden();
    await typeInTitle(page, primary(page), ' MAIS');
    await page.waitForTimeout(1_400);
    expect(await fileContent(page, NOTAS)).toBe(NEW_NOTES);
    await expect(primary(page).locator('h1')).toHaveText('Notas Alpha MEU MAIS');
    await page.keyboard.press('Control+s');
    await expect(keepMine(page)).toBeVisible();
    expect(await fileContent(page, NOTAS)).toBe(NEW_NOTES);
  });

  test('SAFE-19 SAFE-06 a pergunta espera outro diálogo e um aviso não a substitui', async ({ page }) => {
    await openVeu(page);
    await typeInTitle(page, primary(page), ' MEU');
    await page.evaluate(() => (window as any).__VEU_E2E__.setFailure('create_entry', 'Já existe "outra.md"'));
    await clickNow(page, page.getByTitle('Novo Arquivo').first());
    await page.locator('.modal-input').fill('outra.md');
    await changeOnDisk(page, NOTAS, NEW_NOTES);
    await page.waitForTimeout(1_400);
    // O nome digitado continua na tela, e o erro da criação entra na fila
    await expect(page.locator('.modal-input')).toHaveValue('outra.md');
    await page.locator('.modal-footer .btn-primary').click();
    for (const _ of [1, 2]) {
      const question = keepMine(page);
      const warning = page.locator('.modal-footer').getByRole('button', { name: 'OK' });
      await expect(question.or(warning)).toBeVisible();
      await (await question.isVisible() ? question : warning).click();
      await page.waitForTimeout(300);
    }
    await expect.poll(() => fileContent(page, NOTAS)).toContain('# Notas Alpha MEU');
    await page.evaluate(() => (window as any).__VEU_E2E__.emitEvent('tauri://close-requested', null));
    await expect.poll(() => callsTo(page, 'plugin:window|destroy')).toBe(1);
  });

  test('SAFE-19 a pergunta adiada volta ao reativar a aba', async ({ page }) => {
    await openVeu(page, { openFirst: [OUTRA] });
    await typeInTitle(page, primary(page), ' MEU');
    await changeOnDisk(page, NOTAS, NEW_NOTES, true);
    await expect(keepMine(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('.tabbar .tab', { hasText: 'outra.md' }).click();
    await expect(primary(page)).toContainText('Texto da outra nota.');
    await page.locator('.tabbar .tab', { hasText: 'notas.md' }).click();
    await expect(keepMine(page)).toBeVisible();
    expect(await fileContent(page, NOTAS)).toBe(NEW_NOTES);
  });

  test('SAFE-20 manter o texto do editor grava esse texto no arquivo', async ({ page }) => {
    await openConflict(page);
    await keepMine(page).click();
    await expect.poll(() => fileContent(page, NOTAS)).toContain('# Notas Alpha MEU');
    expect(await fileContent(page, NOTAS)).not.toContain('Trecho de outro programa.');
    // A gravação volta ao normal
    await typeInTitle(page, primary(page), ' MAIS');
    await expect.poll(() => fileContent(page, NOTAS)).toContain('# Notas Alpha MEU MAIS');
  });

  test('SAFE-21 carregar o do disco mostra esse conteúdo sem gravar o arquivo', async ({ page }) => {
    await openConflict(page);
    const writes = await callsTo(page, 'write_text_file');
    await loadDisk(page).click();
    await expect(primary(page)).toContainText('Trecho de outro programa.');
    await expect(primary(page).locator('h1')).toHaveText('Notas Alpha');
    await page.waitForTimeout(1_400);
    expect(await callsTo(page, 'write_text_file')).toBe(writes);
    expect(await fileContent(page, NOTAS)).toBe(NEW_NOTES);
    await expectShownAndKept(page, primary(page), NOTAS, 'Notas Alpha');
  });

  test('SAFE-07 reverter um arquivo aberto mostra o conteúdo revertido no editor', async ({ page }) => {
    await openVeu(page, {
      gitChanges: [{ path: 'notas.md', status: 'modified' }],
      committed: { [NOTAS]: NEW_NOTES },
    });
    await typeInTitle(page, primary(page), ' APAGAR');
    await revertInAudit(page);
    await expectShownAndKept(page, primary(page), NOTAS, 'Notas Alpha');
  });

  test('SAFE-07 reverter um arquivo que a reversão remove fecha a aba sem recriá-lo', async ({ page }) => {
    await openVeu(page, {
      openFirst: [OUTRA],
      gitChanges: [{ path: 'notas.md', status: 'untracked' }],
      committed: { [NOTAS]: null },
    });
    await typeInTitle(page, primary(page), ' APAGAR');
    await revertInAudit(page);
    await expect(page.locator('.tabbar .tab')).toHaveText(['outra.md']);
    await page.waitForTimeout(1_400);
    expect(Object.keys(await allFiles(page))).not.toContain(NOTAS);
  });

  test('SAFE-11 reversão que falha mostra a mensagem do git na auditoria', async ({ page }) => {
    await openVeu(page, { gitChanges: [{ path: 'notas.md', status: 'modified' }] });
    await page.evaluate(() =>
      (window as any).__VEU_E2E__.setFailure('rollback_file_changes', "fatal: Unable to create '.git/index.lock'")
    );
    await page.getByTitle('Abrir resumo de alterações Git e Diff').click();
    await page.getByTitle('Reverter alterações deste arquivo (Rollback)').click();
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.getByText("fatal: Unable to create '.git/index.lock'")).toBeVisible();
  });

  test('SAFE-17 abrir arquivo que não é UTF-8 avisa citando o nome e não abre aba', async ({ page }) => {
    await openVeu(page, { notUtf8: [OUTRA] });
    await tree(page).getByRole('button', { name: 'outra.md' }).click();
    await expect(page.locator('.modal-message')).toContainText('"outra.md"');
    await expect(page.locator('.tabbar .tab')).toHaveText(['notas.md']);
  });

  test('SAFE-17 restaurar no boot avisa o que não é UTF-8 e reabre as outras abas', async ({ page }) => {
    await setupTauriMock(page, { files: EXTRA_FILES, savedTabs: [NOTAS, OUTRA, TXT], notUtf8: [OUTRA] });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.modal-message')).toContainText('"outra.md"');
    await expect(page.locator('.tabbar .tab')).toHaveText(['notas.md', 'lista.txt']);
    await expect(primary(page)).toContainText('Notas Alpha');
  });

  const failWrites = (page: Page, message: string | null) =>
    page.evaluate((m) => (window as any).__VEU_E2E__.setFailure('write_text_file', m), message);

  const closers: Array<{ what: string; close: (page: Page) => Promise<unknown>; closed: (page: Page) => Promise<unknown> }> = [
    {
      what: 'a aba',
      close: (page) => page.locator('.tabbar .tab', { hasText: 'notas.md' }).getByTitle('Fechar aba').click(),
      closed: (page) => expect(page.locator('.tabbar .tab')).toHaveCount(0),
    },
    {
      what: 'o projeto',
      close: async (page) => {
        await page.getByTitle('Fechar Projeto', { exact: true }).click();
        await page.locator('.modal-footer').getByRole('button', { name: 'Fechar Projeto' }).click();
      },
      closed: (page) => expect(primary(page)).toContainText('Projeto Beta'),
    },
    {
      what: 'a janela',
      close: (page) => page.evaluate(() => (window as any).__VEU_E2E__.emitEvent('tauri://close-requested', null)),
      closed: (page) => expect.poll(() => callsTo(page, 'plugin:window|destroy')).toBe(1),
    },
  ];

  for (const { what, close, closed } of closers) {
    test(`SAFE-06 falha ao gravar ao fechar ${what} mostra o erro e só descarta com confirmação`, async ({ page }) => {
      await openVeu(page, { twoProjects: true });
      const before = await allFiles(page);
      await failWrites(page, 'Erro ao salvar arquivo: disco cheio');
      await typeInTitle(page, primary(page), ' DIGITADO');

      await close(page);
      await expect(page.locator('.modal-message')).toContainText('disco cheio');
      await expect(page.locator('.modal-message')).toContainText('"notas.md"');
      await page.getByRole('button', { name: 'Continuar editando' }).click();
      await expect(primary(page).locator('h1')).toHaveText('Notas Alpha DIGITADO');
      expect(await callsTo(page, 'plugin:window|destroy')).toBe(0);

      await close(page);
      await page.getByRole('button', { name: 'Descartar texto' }).click();
      await closed(page);
      expect(await allFiles(page)).toEqual(before);
    });
  }

  test('SAFE-06 apagar todo o texto e falhar ao gravar mantém a edição ao trocar de projeto', async ({ page }) => {
    await openVeu(page, { twoProjects: true });
    await failWrites(page, 'Erro ao salvar arquivo: disco cheio');
    await primary(page).locator('h1').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    await page.getByRole('button', { name: 'Alternar para o projeto beta' }).click();
    await expect(primary(page)).toContainText('Projeto Beta');
    await page.getByRole('button', { name: 'Alternar para o projeto alpha' }).click();
    await expect(page.locator('.tabbar .tab .dirty-indicator')).toBeVisible();
    await expect(primary(page)).toHaveText('');
  });

  const DENTRO = `${ALPHA}/pasta/dentro.md`;
  const WITH_FOLDER = { ...EXTRA_FILES, [DENTRO]: '# Dentro\n' };

  async function openInFolder(page: Page) {
    await openVeu(page, { files: WITH_FOLDER });
    // Na seta: com o mouse sobre a linha, os botões de ação da pasta cobrem o nome
    await tree(page).locator('.node.folder .chevron').click();
    await tree(page).getByRole('button', { name: 'dentro.md' }).click();
    await expect(primary(page)).toContainText('Dentro');
  }

  async function chooseInTree(page: Page, item: string, action: RegExp) {
    await tree(page).locator('.node', { hasText: item }).click({ button: 'right', position: { x: 12, y: 8 } });
    await page.getByRole('menu').getByRole('menuitem', { name: action }).click();
    await expect(page.locator('.modal-footer')).toBeVisible();
  }

  /** O disco fica lento durante `confirm`; o texto digitado nesse meio tempo passa do auto-save. */
  async function typeDuringSlowDisk(page: Page, confirm: () => Promise<unknown>) {
    await page.evaluate(() => (window as any).__VEU_E2E__.holdWrites());
    await confirm();
    await typeInTitle(page, primary(page), ' DURANTE');
    await page.waitForTimeout(1_300);
    await page.evaluate(() => (window as any).__VEU_E2E__.releaseWrites());
  }

  /** O texto só existe no caminho novo, mesmo depois do auto-save. */
  async function expectMoved(page: Page, from: string, to: string, text: string) {
    await expect.poll(() => fileContent(page, to)).toContain(text);
    await page.waitForTimeout(1_400);
    expect(Object.keys(await allFiles(page))).not.toContain(from);
    expect(await fileContent(page, to)).toContain(text);
  }

  test('SAFE-08 renomear um arquivo aberto grava as edições só no nome novo', async ({ page }) => {
    await openVeu(page);
    await chooseInTree(page, 'notas.md', /Renomear/);
    await page.locator('.modal-input').fill('diario.md');
    await typeWhileModalIsOpen(page, ' ANTES');
    await clickNow(page, page.locator('.modal-footer .btn-primary'));
    await expectMoved(page, NOTAS, `${ALPHA}/diario.md`, '# Notas Alpha ANTES');
    await expect(page.locator('.tabbar .tab')).toHaveText(['diario.md']);
  });

  test('SAFE-08 digitar enquanto a pasta é renomeada grava só no caminho novo', async ({ page }) => {
    await openInFolder(page);
    await chooseInTree(page, 'pasta', /Renomear/);
    await page.locator('.modal-input').fill('arquivo');
    await typeDuringSlowDisk(page, () => page.locator('.modal-footer .btn-primary').click());
    await expectMoved(page, DENTRO, `${ALPHA}/arquivo/dentro.md`, '# Dentro DURANTE');
  });

  test('SAFE-08 mover um arquivo aberto grava as edições só na pasta nova', async ({ page }) => {
    await openVeu(page, { files: WITH_FOLDER });
    await typeInTitle(page, primary(page), ' MOVIDO');
    await tree(page)
      .getByRole('button', { name: 'notas.md' })
      .dragTo(tree(page).getByRole('button', { name: 'pasta' }).first());
    await expectMoved(page, NOTAS, `${ALPHA}/pasta/notas.md`, '# Notas Alpha MOVIDO');
  });

  test('SAFE-08 renomear é cancelado quando as edições não podem ser gravadas', async ({ page }) => {
    await openVeu(page);
    await failWrites(page, 'Erro ao salvar arquivo: disco cheio');
    await typeInTitle(page, primary(page), ' DIGITADO');
    await chooseInTree(page, 'notas.md', /Renomear/);
    await page.locator('.modal-input').fill('diario.md');
    await page.locator('.modal-footer .btn-primary').click();
    await expect(page.locator('.modal-message')).toContainText('disco cheio');
    expect(await callsTo(page, 'rename_entry')).toBe(0);
    await expect(page.locator('.tabbar .tab')).toHaveText(['notas.md']);
  });

  for (const { item, path, open } of [
    { item: 'notas.md', path: NOTAS, open: (page: Page) => openVeu(page) },
    { item: 'pasta', path: DENTRO, open: openInFolder },
  ]) {
    test(`SAFE-09 excluir "${item}" com edição pendente não recria o arquivo`, async ({ page }) => {
      await open(page);
      await chooseInTree(page, item, /Excluir/);
      await typeWhileModalIsOpen(page, ' ANTES');
      await typeDuringSlowDisk(page, () => clickNow(page, page.locator('.modal-footer .btn-primary')));
      await expect(page.locator('.tabbar .tab', { hasText: path.split('/').pop()! })).toHaveCount(0);
      await page.waitForTimeout(1_400);
      expect(Object.keys(await allFiles(page))).not.toContain(path);
    });
  }

  test('SAFE-09 fechar a aba durante a exclusão não recria o arquivo', async ({ page }) => {
    await openVeu(page);
    await chooseInTree(page, 'notas.md', /Excluir/);
    await page.evaluate(() => (window as any).__VEU_E2E__.holdWrites());
    await clickNow(page, page.locator('.modal-footer .btn-primary'));
    await typeInTitle(page, primary(page), ' DURANTE');
    await clickNow(page, page.locator('.tabbar .tab', { hasText: 'notas.md' }).getByTitle('Fechar aba'));
    await page.evaluate(() => (window as any).__VEU_E2E__.releaseWrites());
    await expect(page.locator('.tabbar .tab', { hasText: 'notas.md' })).toHaveCount(0);
    await page.waitForTimeout(1_400);
    expect(Object.keys(await allFiles(page))).not.toContain(NOTAS);
  });

  test('SAFE-16 criar por modelo com nome existente mostra o erro e mantém o arquivo', async ({ page }) => {
    await openVeu(page);
    const before = await allFiles(page);
    await page.getByTitle('Novo a partir de Modelo (Template)').click();
    await page.locator('#template-file-name').fill('outra.md');
    await page.getByRole('button', { name: 'Criar Documento' }).click();
    await expect(page.locator('.modal-message')).toContainText('"outra.md"');
    expect(await allFiles(page)).toEqual(before);
  });

  test('SAFE-16 criar por wiki-link com nome existente mostra o erro e mantém o arquivo', async ({ page }) => {
    await openVeu(page, { files: { ...EXTRA_FILES, [OUTRA]: '# Outra\n\nVer [[ata]]\n' } });
    await tree(page).getByRole('button', { name: 'outra.md' }).click();
    // Criado por outro programa depois que a árvore foi lida
    await page.evaluate(
      (path) => (window as any).__VEU_E2E__.setFile(path, 'original'),
      `${ALPHA}/ata.md`
    );
    const before = await allFiles(page);
    await primary(page).locator('a[data-wiki-link]').click({ modifiers: ['ControlOrMeta'] });
    await page.locator('.modal-footer').getByRole('button', { name: 'Criar Nota' }).click();
    await expect(page.locator('.modal-message')).toContainText('"ata.md"');
    expect(await allFiles(page)).toEqual(before);
  });
});
