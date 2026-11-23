import { test, expect } from '@playwright/test';
import { setupTauriMock } from '../fixtures/mockIpc';

test.describe('02_projects_and_tabs — Gerenciamento Multi-Projetos e Abas', () => {
  test('switches projects without unmounting terminal DOM and reorders project avatars', async ({ page }) => {
    await setupTauriMock(page, { twoProjects: true });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    // Abrir terminal no projeto 1 para montar .term-wrapper no DOM
    await page.keyboard.press("Control+'");
    const termWrapperAlpha = page.locator('.term-wrapper').first();
    await expect(termWrapperAlpha).toBeVisible({ timeout: 10_000 });
    const countBefore = await page.locator('.term-wrapper').count();
    expect(countBefore).toBeGreaterThanOrEqual(1);

    // Clicar no avatar do segundo projeto ("beta")
    const betaBtn = page.getByRole('button', { name: 'Alternar para o projeto beta' });
    await expect(betaBtn).toBeVisible();
    await betaBtn.click();

    // Verificar troca da árvore de arquivos para readme.md do projeto beta
    await expect(
      page.getByRole('region', { name: 'Árvore de arquivos' }).getByRole('button', { name: 'readme.md' })
    ).toBeVisible({ timeout: 10_000 });

    // Verificar que o .term-wrapper do projeto anterior permanece montado no DOM (oculto via CSS .hidden)
    const countAfter = await page.locator('.term-wrapper').count();
    expect(countAfter).toBeGreaterThanOrEqual(countBefore);

    // Reordenar avatares via drag-and-drop (mover beta para a posição de alpha)
    const alphaItem = page.locator('.project-list-item, [role="listitem"]').filter({ hasText: 'ALPH' }).first();
    const betaItem = page.locator('.project-list-item, [role="listitem"]').filter({ hasText: 'BETA' }).first();
    await betaItem.dragTo(alphaItem);

    const firstAvatarText = await page.locator('.project-avatar-btn').first().innerText();
    expect(firstAvatarText.trim()).toBe('BETA');
  });
});
