import { test, expect } from '@playwright/test';
import { setupTauriMock } from '../fixtures/mockIpc';

test.describe('01_wysiwyg_editor — Editor ProseMirror WYSIWYG', () => {
  test('renders # heading as <h1> without literal #, edits KaTeX on dblclick, and toggles Mermaid code/SVG', async ({ page }) => {
    await setupTauriMock(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await page.getByRole('button', { name: 'notas.md' }).click();
    const editor = page.locator('.ProseMirror').first();
    await expect(editor).toBeVisible({ timeout: 15_000 });

    // 1. Digitar "# Título Principal" no final do documento
    await editor.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('# Título Principal');

    const h1 = editor.locator('h1', { hasText: 'Título Principal' });
    await expect(h1).toBeVisible();
    await expect(h1).not.toContainText('#');

    // 2. Duplo clique em fórmula KaTeX inline abre campo de edição
    const mathNode = editor.locator('.veu-math-node').first();
    await expect(mathNode).toBeVisible();
    await mathNode.dblclick();
    const mathInput = editor.locator('input, textarea').first();
    await expect(mathInput).toBeVisible();
    await expect(mathInput).toBeFocused();
    await page.keyboard.press('Escape');

    // 3. Bloco Mermaid alterna para editor de código e re-renderiza SVG com Ctrl+Enter
    const mermaidNode = editor.locator('.veu-mermaid-node').first();
    await expect(mermaidNode).toBeVisible();
    const toggleBtn = mermaidNode.locator('button', { hasText: /Código/i }).first();
    await toggleBtn.click();
    const codeArea = mermaidNode.locator('.veu-mermaid-textarea').first();
    await expect(codeArea).toBeVisible();
    await mermaidNode.getByRole('button', { name: /Aplicar Diagrama/i }).click();
    await expect(mermaidNode.locator('.veu-mermaid-render svg')).toBeVisible({ timeout: 15_000 });
  });
});
