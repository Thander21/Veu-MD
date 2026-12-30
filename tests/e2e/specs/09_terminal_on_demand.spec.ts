import { test, expect, type Page } from '@playwright/test';
import { setupTauriMock, emitMockTerminalOutput, type MockIpcOptions } from '../fixtures/mockIpc';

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

const killed = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as any).__VEU_E2E__.getCalls('kill_terminal').map((c: any) => c.termId));

type Emit = (output: string) => Promise<void>;

/** Marcadores que o PowerShell do Veu emite: ganchos instalados, prompt pronto e comando iniciado. */
const hooked = (id: string) => `\x1b]133;H;${id}\x07`;
const prompt = (id: string, jobs = 0) => `\x1b]133;A;${id};${jobs}\x07PS C:\\alpha> `;
const running = (id: string) => `\x1b]133;C;${id}\x07`;

/** Abre o terminal do projeto ativo com o shell parado no prompt. */
async function openIdleTerminal(page: Page) {
  const before = (await spawns(page)).length;
  await toggleButton(page).click();
  await expect.poll(async () => (await spawns(page)).length).toBe(before + 1);
  const id = (await spawns(page))[before].termId;
  const emit: Emit = (output) => emitMockTerminalOutput(page, id, output);
  await expect(terminalInput(page)).toBeVisible();
  await settle(page);
  await emit(hooked(id) + prompt(id));
  return { id, emit };
}

async function sendLine(page: Page, line: string) {
  await terminalInput(page).focus();
  await page.keyboard.type(line);
  await page.keyboard.press('Enter');
}

async function hideAndExpectKept(page: Page) {
  await toggleButton(page).click();
  await expect(panel(page)).toBeHidden();
  await settle(page);
  expect(await killed(page)).toEqual([]);
}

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

  test('TERM-13 returning to a project left with the terminal open shows it open there only', async ({ page }) => {
    await openVeu(page, { twoProjects: true });
    await toggleButton(page).click();
    await expect(terminalInput(page)).toBeVisible();

    await projectButton(page, 'beta').click();
    await expect(inTree(page, 'readme.md')).toBeVisible();
    await expect(panel(page)).toBeHidden();

    await projectButton(page, 'alpha').click();
    await expect(inTree(page, 'notas.md')).toBeVisible();
    await expect(terminalInput(page)).toBeVisible();
  });
});

test.describe('09_terminal_on_demand — Ocultar o terminal nunca encerra trabalho', () => {
  test('hiding ends a shell that confirmed it is idle', async ({ page }) => {
    await openVeu(page);
    const { id } = await openIdleTerminal(page);
    await toggleButton(page).click();
    await expect.poll(() => killed(page)).toEqual([id]);
  });

  test('TERM-01 a running command survives, even when its output looks like a prompt', async ({ page }) => {
    await openVeu(page);
    const { id, emit } = await openIdleTerminal(page);
    await sendLine(page, 'baixar');
    await emit(`${running(id)}\r\n45%`);
    await hideAndExpectKept(page);
  });

  test('TERM-01 a line sent just before hiding survives', async ({ page }) => {
    await openVeu(page);
    await openIdleTerminal(page);
    await sendLine(page, 'baixar');
    await hideAndExpectKept(page);
  });

  test('TERM-01 a command typed ahead survives when it starts right after the prompt', async ({ page }) => {
    await openVeu(page);
    const { id, emit } = await openIdleTerminal(page);
    await toggleButton(page).click();
    await emit(running(id));
    await settle(page);
    expect(await killed(page)).toEqual([]);
  });

  test('TERM-02 a pasted command survives', async ({ page }) => {
    await openVeu(page);
    await openIdleTerminal(page);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'readText', { value: async () => 'baixar\r\n' });
    });
    await terminalInput(page).focus();
    await page.keyboard.press('Control+v');
    await expect
      .poll(() => page.evaluate(() => (window as any).__VEU_E2E__.getWrittenInputs().map((w: any) => w.data).join('')))
      .toContain('baixar');
    await hideAndExpectKept(page);
  });

  test('TERM-02 a command that goes on after Ctrl+C, Abortar and Limpar survives', async ({ page }) => {
    await openVeu(page);
    const { id, emit } = await openIdleTerminal(page);
    const footer = page.locator('.terminal-footer-bar');
    await sendLine(page, 'servir');
    await emit(`${running(id)}\r\nservindo`);
    await footer.getByRole('button', { name: /Abortar/ }).click();
    await terminalInput(page).focus();
    await page.keyboard.press('Control+c');
    await footer.getByRole('button', { name: 'Limpar' }).click();
    await hideAndExpectKept(page);
  });

  test('TERM-03 an AI CLI waiting for input survives', async ({ page }) => {
    await openVeu(page);
    const { id, emit } = await openIdleTerminal(page);
    await sendLine(page, 'claude');
    await emit(`${running(id)}\r\n❯ `);
    await hideAndExpectKept(page);
  });

  test('TERM-03 a background job survives', async ({ page }) => {
    await openVeu(page);
    const { id, emit } = await openIdleTerminal(page);
    await emit(prompt(id, 1));
    await hideAndExpectKept(page);
  });

  test('TERM-03 a process started by the idle shell survives', async ({ page }) => {
    await openVeu(page);
    await openIdleTerminal(page);
    await page.evaluate(() => (window as any).__VEU_E2E__.setHasChildren(true));
    await hideAndExpectKept(page);
  });

  test('TERM-04 a shell without the markers of its own session survives', async ({ page }) => {
    await openVeu(page);
    await toggleButton(page).click();
    await expect(terminalInput(page)).toBeVisible();
    await settle(page);
    const [{ termId }] = await spawns(page);
    await emitMockTerminalOutput(page, termId, hooked('outra') + prompt('outra'));
    await hideAndExpectKept(page);
  });

  test('TERM-04 the shell survives when the system cannot tell whether it has processes', async ({ page }) => {
    await openVeu(page);
    await openIdleTerminal(page);
    await page.evaluate(() => (window as any).__VEU_E2E__.setFailure('terminal_has_children', 'sem acesso'));
    await hideAndExpectKept(page);
  });
});

test.describe('09_terminal_on_demand — Lazy em todos os projetos', () => {
  /** Últimas linhas do terminal visível, pelo botão de copiar. */
  async function visibleOutput(page: Page): Promise<string> {
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true,
        value: async (text: string) => ((window as any).__copied = text),
      });
    });
    await page.locator('.terminal-root').getByTitle(/^Copiar/).click();
    return page.evaluate(() => (window as any).__copied);
  }

  async function goTo(page: Page, project: string, file: string) {
    await projectButton(page, project).click();
    await expect(inTree(page, file)).toBeVisible();
  }

  test('TERM-05 running sessions of every project come back with their output', async ({ page }) => {
    await openVeu(page, { twoProjects: true });
    // Com um arquivo aberto o painel fica baixo, e o botão de copiar alcança todas as linhas
    await inTree(page, 'notas.md').click();
    const alpha = await openIdleTerminal(page);
    await sendLine(page, 'servir');
    await alpha.emit(`${running(alpha.id)}\r\nservindo alpha`);
    await goTo(page, 'beta', 'readme.md');
    const beta = await openIdleTerminal(page);
    await sendLine(page, 'servir');
    await beta.emit(`${running(beta.id)}\r\nservindo beta`);

    await hideAndExpectKept(page);
    await alpha.emit('\r\nmais uma linha');
    await toggleButton(page).click();
    await expect(terminalInput(page)).toBeVisible();
    expect(await visibleOutput(page)).toContain('servindo beta');
    await goTo(page, 'alpha', 'notas.md');
    await expect(terminalInput(page)).toBeVisible();
    expect(await visibleOutput(page)).toMatch(/servindo alpha\s+mais uma linha/);
    expect(await spawns(page)).toHaveLength(2);
  });

  test('TERM-06 hiding ends the idle shells of every project and reopening starts a new one', async ({ page }) => {
    await openVeu(page, { twoProjects: true });
    const alpha = await openIdleTerminal(page);
    await goTo(page, 'beta', 'readme.md');
    const beta = await openIdleTerminal(page);
    await toggleButton(page).click();
    await expect.poll(async () => (await killed(page)).sort()).toEqual([alpha.id, beta.id].sort());

    await toggleButton(page).click();
    await expect(terminalInput(page)).toBeVisible();
    await settle(page);
    expect(await spawns(page)).toHaveLength(3);
  });

  test('TERM-06 only the Lazy mode and hiding end shells, not switching projects', async ({ page }) => {
    await openVeu(page, { twoProjects: true });
    await openIdleTerminal(page);
    await goTo(page, 'beta', 'readme.md');
    await expect(panel(page)).toBeHidden();
    await settle(page);
    expect(await killed(page)).toEqual([]);

    await goTo(page, 'alpha', 'notas.md');
    await panel(page).getByTitle(/^Lazy ligado/).click();
    await hideAndExpectKept(page);
  });

  test('TERM-07 a session hidden while it is created ends at its first prompt', async ({ page }) => {
    await openVeu(page);
    await toggleButton(page).click();
    await expect.poll(async () => (await spawns(page)).length).toBe(1);
    const [{ termId }] = await spawns(page);
    await hideAndExpectKept(page);
    await emitMockTerminalOutput(page, termId, hooked(termId) + prompt(termId));
    await expect.poll(() => killed(page)).toEqual([termId]);
  });

  test('TERM-07 the panel closed before the shell exists also ends it at the first prompt', async ({ page }) => {
    await openVeu(page);
    await openIdleTerminal(page);
    await panel(page).getByTitle('Nova Sessão do Terminal').click();
    await toggleButton(page).evaluate((el) => (el as HTMLElement).click());
    await expect.poll(async () => (await spawns(page)).length).toBe(2);
    const { termId } = (await spawns(page))[1];
    await settle(page);
    expect(await killed(page)).not.toContain(termId);
    await emitMockTerminalOutput(page, termId, hooked(termId) + prompt(termId));
    await expect.poll(() => killed(page)).toContain(termId);
  });

  test('TERM-07 a session reopened before its first prompt is kept', async ({ page }) => {
    await openVeu(page);
    await toggleButton(page).click();
    await expect.poll(async () => (await spawns(page)).length).toBe(1);
    const [{ termId }] = await spawns(page);
    await toggleButton(page).click();
    await expect(panel(page)).toBeHidden();
    await toggleButton(page).click();
    await expect(terminalInput(page)).toBeVisible();
    await emitMockTerminalOutput(page, termId, hooked(termId) + prompt(termId));
    await settle(page);
    expect(await killed(page)).toEqual([]);
  });
});
