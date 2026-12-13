import { test, expect } from '@playwright/test';
import { setupTauriMock } from '../fixtures/mockIpc';

test.describe('07_mermaid_lazy — CLN-18 default renders must not fetch elk', () => {
  test('CLN-18 renders a default diagram without requesting the elk chunk', async ({ page }) => {
    const requested: string[] = [];
    page.on('request', (req) => requested.push(req.url()));
    await setupTauriMock(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await page.getByRole('button', { name: 'notas.md' }).click();
    const editor = page.locator('.ProseMirror').first();
    await expect(editor).toBeVisible({ timeout: 15_000 });

    const mermaidNode = editor.locator('.veu-mermaid-node').first();
    await expect(mermaidNode).toBeVisible();
    await mermaidNode.locator('button', { hasText: /Código/i }).first().click();
    await expect(mermaidNode.locator('.veu-mermaid-textarea').first()).toBeVisible();
    await mermaidNode.getByRole('button', { name: /Aplicar Diagrama/i }).click();
    await expect(mermaidNode.locator('.veu-mermaid-render svg')).toBeVisible({ timeout: 15_000 });

    const elkHits = requested.filter((url) => url.toLowerCase().includes('elk'));
    expect(elkHits).toEqual([]);
  });
});
