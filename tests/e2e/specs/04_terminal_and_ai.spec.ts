import { test, expect } from '@playwright/test';
import { setupTauriMock, emitMockTerminalOutput } from '../fixtures/mockIpc';

test.describe('04_terminal_and_ai — Terminal xterm, Rodapé Contextual e AiLaunchModal', () => {
  test('opens terminal with Ctrl+\', updates contextual footer, and opens AiLaunchModal for 4 AIs', async ({ page }) => {
    await setupTauriMock(page);
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // 1. Abrir terminal com Ctrl+'
    await page.keyboard.press("Control+'");
    const termRoot = page.locator('.terminal-root');
    await expect(termRoot).not.toHaveClass(/hidden/);

    const xtermInput = page.getByRole('textbox', { name: 'Terminal input' });
    await expect(xtermInput).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('.xterm .xterm-screen').first()).toBeVisible();

    // 2. Rodapé contextual ocioso: Limpar visível, Aprovar e Abortar ocultos
    const footer = page.locator('.terminal-footer-bar');
    await expect(footer.getByRole('button', { name: 'Limpar' })).toBeVisible();
    await expect(footer.getByRole('button', { name: /Aprovar/ })).toBeHidden();
    await expect(footer.getByRole('button', { name: /Abortar/ })).toBeHidden();

    // 3. Simular execução e prompt de confirmação [y/N] no PTY mockado
    const termIds = await page.evaluate(() => (window as any).__VEU_E2E__.getSpawnedTerminals());
    expect(termIds.length).toBeGreaterThan(0);
    const activeTermId = termIds[0];

    // Clicar em Claude -> abre AiLaunchModal -> escolher Modo Normal
    await page.locator('.command-deck-bar').getByRole('button', { name: 'Claude' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('claude --dangerously-skip-permissions');
    await expect(dialog).toContainText('Cuidado');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Testar Antigravity, Muse e Codex no modal e confirmar Muse em Modo Full Permission
    for (const [btnName, expectedFullCmd] of [
      ['Antigravity', 'agy --dangerously-skip-permissions'],
      ['Codex', 'codex --dangerously-bypass-approvals-and-sandbox'],
    ] as const) {
      await page.locator('.command-deck-bar').getByRole('button', { name: btnName }).click();
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(expectedFullCmd);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    }

    await page.locator('.command-deck-bar').getByRole('button', { name: 'Muse' }).click();
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('muse --yolo');
    await dialog.getByRole('button', { name: /Modo Full Permission/i }).click();
    await expect(dialog).toBeHidden();

    // Agora comando está em execução -> Abortar deve aparecer
    await expect(footer.getByRole('button', { name: /Abortar/ })).toBeVisible();

    // Emitir prompt [y/N] -> Aprovar (y) deve aparecer
    await emitMockTerminalOutput(page, activeTermId, 'Deseja aplicar alterações? [y/N]');
    await expect(footer.getByRole('button', { name: /Aprovar/ })).toBeVisible();
  });
});
