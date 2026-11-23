import { test, expect } from '@playwright/test';
import { setupTauriMock } from '../fixtures/mockIpc';

test.describe('05_code_viewer — Leitor CodeMirror 6', () => {
  test('opens .rs, .py, and .yaml files in read-only CodeViewer with Modo Leitura badge', async ({ page }) => {
    await setupTauriMock(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    const tree = page.getByRole('region', { name: 'Árvore de arquivos' });

    for (const fileName of ['main.rs', 'script.py', 'config.yaml']) {
      await tree.getByRole('button', { name: fileName }).click();
      await expect(page.getByText('Modo Leitura')).toBeVisible({ timeout: 10_000 });
      const cmContent = page.locator('.codemirror-mount-area .cm-content').first();
      await expect(cmContent).toBeVisible();
      await expect(cmContent).not.toBeEmpty();
    }
  });
});
