import { test, expect } from '@playwright/test';
import { setupTauriMock } from '../fixtures/mockIpc';

test.describe('03_split_and_zen — Split View e Modo Zen', () => {
  test('toggles Split View with Ctrl+\\ and Zen Mode with F11 / Escape', async ({ page }) => {
    await setupTauriMock(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await page.getByRole('region', { name: 'Árvore de arquivos' }).getByRole('button', { name: 'notas.md' }).click();
    await expect(page.locator('.ProseMirror').first()).toBeVisible({ timeout: 15_000 });

    // 1. Split View via Ctrl+\
    await page.keyboard.press('Control+Backslash');
    await expect(page.locator('.split-active')).toBeVisible({ timeout: 5_000 });
    expect(await page.locator('.ProseMirror').count()).toBe(2);

    // 2. Modo Zen via F11
    await page.keyboard.press('F11');
    const appLayout = page.locator('.app-layout');
    await expect(appLayout).toHaveClass(/zen-mode-active/);
    await expect(page.locator('.zen-word-count')).toBeVisible();

    // 3. Restaurar layout com Escape
    await page.keyboard.press('Escape');
    await expect(appLayout).not.toHaveClass(/zen-mode-active/);
  });
});
