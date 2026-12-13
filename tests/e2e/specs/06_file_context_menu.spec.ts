import { test, expect } from '@playwright/test';
import { setupTauriMock } from '../fixtures/mockIpc';

test.describe('06_file_context_menu — Menu de Contexto do Explorer', () => {
  test('right-clicking a file opens FileContextMenu and menu items trigger actions', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });
    await setupTauriMock(page, { twoProjects: false });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const tree = page.getByRole('region', { name: 'Árvore de arquivos' });
    const fileBtn = tree.getByRole('button', { name: 'notas.md' }).first();
    await expect(fileBtn).toBeVisible({ timeout: 10_000 });

    // Right-click on main.rs and click "Abrir no Editor"
    const mainRsBtn = tree.getByRole('button', { name: 'main.rs' }).first();
    await mainRsBtn.click({ button: 'right' });
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible({ timeout: 5_000 });
    await menu.getByRole('menuitem', { name: /Abrir no Editor/ }).click();
    await expect(page.locator('.cm-editor')).toBeVisible({ timeout: 5_000 });

    // Right-click on notas.md and click "Renomear"
    await fileBtn.click({ button: 'right' });
    await expect(menu).toBeVisible({ timeout: 5_000 });
    const renameItem = menu.getByRole('menuitem', { name: /Renomear/ });
    await expect(renameItem).toBeVisible();
    await renameItem.click();

    // Prompt modal for rename should appear (and no context menu crash)
    expect(errors.filter((e) => e.includes('Cannot read properties of null'))).toEqual([]);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 5_000 });
    await expect(dialog).toContainText('Renomear');
  });
});
