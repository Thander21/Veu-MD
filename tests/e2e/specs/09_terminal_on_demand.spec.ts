import { test, expect, type Page } from '@playwright/test';
import { setupTauriMock, type MockIpcOptions } from '../fixtures/mockIpc';

const ALPHA = '/workspace/alpha';
const DOCS = `${ALPHA}/docs`;

const panel = (page: Page) => page.locator('.terminal-root');
const terminalInput = (page: Page) => page.getByRole('textbox', { name: 'Terminal input' });
const toggleButton = (page: Page) => page.getByTitle("Alternar Terminal (Ctrl+')");
const projectButton = (page: Page, name: string) =>
  page.getByRole('button', { name: `Alternar para o projeto ${name}` });
const inTree = (page: Page, name: string) =>
  page.getByRole('region', { name: 'Árvore de arquivos' }).getByRole('button', { name });

async function openVeu(page: Page, options: MockIpcOptions = {}) {
  await setupTauriMock(page, options);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(inTree(page, 'notas.md')).toBeVisible();
}

const spawns = (page: Page): Promise<Array<{ termId: string; cwd?: string }>> =>
  page.evaluate(() => (window as any).__VEU_E2E__.getCalls('spawn_terminal'));

/** Tempo para uma segunda sessão indevida aparecer: a última etapa da criação ocorre em 450 ms. */
const settle = (page: Page) => page.waitForTimeout(900);

test.describe('09_terminal_on_demand — O terminal só existe depois de aberto', () => {
  test('TERM-08 boot shows the terminal closed in every project, even those saved with it open', async ({ page }) => {
    await openVeu(page, { twoProjects: true, terminalSavedOpen: true });
    await settle(page);
    await expect(panel(page)).toBeHidden();

    await projectButton(page, 'beta').click();
    await expect(inTree(page, 'readme.md')).toBeVisible();
    await settle(page);
    await expect(panel(page)).toBeHidden();
    expect(await spawns(page)).toEqual([]);
  });

  test('TERM-09 no shell and no terminal module until the terminal is opened', async ({ page }) => {
    const terminalModules: string[] = [];
    page.on('request', (request) => {
      if (/TerminalPanel|xterm/i.test(request.url())) terminalModules.push(request.url());
    });
    await openVeu(page, { twoProjects: true, terminalSavedOpen: true });
    await inTree(page, 'notas.md').click();
    await projectButton(page, 'beta').click();
    await expect(inTree(page, 'readme.md')).toBeVisible();
    await settle(page);
    expect(await spawns(page)).toEqual([]);
    expect(terminalModules).toEqual([]);

    await toggleButton(page).click();
    await expect(terminalInput(page)).toBeVisible();
    expect(terminalModules.length).toBeGreaterThan(0);
  });

  test('TERM-10 first opening by the button creates one session in the project folder', async ({ page }) => {
    await openVeu(page);
    await toggleButton(page).click();
    await expect(terminalInput(page)).toBeVisible();
    await settle(page);
    expect((await spawns(page)).map((s) => s.cwd)).toEqual([ALPHA]);
  });

  test('TERM-10 first opening from an Explorer folder creates one session in that folder', async ({ page }) => {
    await openVeu(page, { files: { [`${DOCS}/guia.md`]: '# Guia\n' } });
    await page.getByTitle('Abrir terminal aqui').evaluate((el) => (el as HTMLElement).click());
    await expect(terminalInput(page)).toBeVisible();
    await settle(page);
    expect((await spawns(page)).map((s) => s.cwd)).toEqual([DOCS]);
  });

  test('TERM-11 a module that fails to load warns the user and loads on the next opening', async ({ page }) => {
    await openVeu(page);
    await page.route('**/TerminalPanel.svelte*', (route) => route.abort());
    await toggleButton(page).click();
    const warning = page.getByRole('dialog');
    await expect(warning).toContainText('terminal');
    await warning.getByRole('button', { name: 'OK' }).click();
    await expect(warning).toBeHidden();
    await expect(toggleButton(page)).not.toHaveClass(/active/);
    expect(await spawns(page)).toEqual([]);

    await page.unroute('**/TerminalPanel.svelte*');
    await toggleButton(page).click();
    await expect(terminalInput(page)).toBeVisible();
    await settle(page);
    expect(await spawns(page)).toHaveLength(1);
  });
});
