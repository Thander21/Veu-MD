# SPEC: Suíte de Testes de Uso de Tela E2E (Playwright + Tauri v2)

## 1. Visão Geral e Objetivo

Esta especificação define a arquitetura, cenários de teste de tela (E2E) e critérios de aceitação para automação visual da interface do **Veu MD** utilizando **Playwright** integrado ao simulador IPC do Tauri v2 (`mockIPC`).

O objetivo é garantir a integridade dos fluxos de interação do usuário diretamente no motor de renderização (Chromium/Edge), cobrindo a edição WYSIWYG, gerenciamento de múltiplos projetos, Split View, Modo Zen, Terminal xterm e Chat IA com tempo de execução inferior a 5 segundos e zero dependência de compilação de binários nativos.

---

## 2. Arquitetura de Execução

```
+-------------------------------------------------------------------+
| Playwright Test Runner (Chromium / Edge Headless ou UI)           |
+-------------------------------------------------------------------+
       |                                              |
       v (Carrega http://localhost:1420)             v (Injeta Mocks IPC)
+-----------------------+              +----------------------------+
| Vite Dev Server       |              | window.__TAURI_INTERNALS__ |
| Frontend Svelte 5     | <----------> | (mockIPC intercepta chamadas|
| ProseMirror / xterm   |              |  fs_cmd, pty_cmd, ai_cmd)  |
+-----------------------+              +----------------------------+
```

### Invariantes Técnicas
- **Zero-Binary Compilation**: O teste roda contra o bundle do Vite (`localhost:1420`), dispensando `cargo build` e acelerando o feedback para ~3 segundos.
- **Isolamento de Efeitos Colaterais**: Comandos destrutivos de disco (`write_text_file`, `kill_terminal`) são interceptados por mocks em memória, impedindo poluição do ambiente local.
- **Conformidade com AGENTS.md**: Todas as regras visuais inegociáveis (WYSIWYG estrito, ausência de tags `#` ou `**`, cursor xterm visível, Split View proporcional) são validadas por asserções de seletores CSS.

---

## 3. Requisitos e Critérios em Notação EARS

### E2E-SCREEN-01: Editor ProseMirror WYSIWYG Estilo Word
- **Critério EARS 1.1**: *Quando* o usuário clica no editor e digita `# Título Principal`, o ProseMirror *deve* renderizar um nó `<h1>` estilizado e o caractere literal `#` *nunca deve* permanecer visível no texto do DOM.
- **Critério EARS 1.2**: *Quando* o usuário clica duas vezes em uma fórmula matemática KaTeX `$E = mc^2$`, a interface *deve* exibir o campo de edição de LaTeX com foco automático.
- **Critério EARS 1.3**: *Quando* o usuário clica no botão "Código" de um nó Mermaid, o componente *deve* alternar para a caixa de edição preservando o SVG no estado anterior até aplicação via `Ctrl + Enter`.

### E2E-SCREEN-02: Gerenciamento Multi-Projetos e Abas
- **Critério EARS 2.1**: *Quando* existem dois projetos abertos na barra lateral, clicar no avatar do segundo projeto *deve* comutar imediatamente a árvore de arquivos e as abas ativas sem desmonte das instâncias PTY do terminal.
- **Critério EARS 2.2**: *Quando* o usuário arrasta uma aba de projeto para uma nova posição, a ordem visual *deve* atualizar imediatamente refletindo em `openProjects`.

### E2E-SCREEN-03: Split View e Modo Zen
- **Critério EARS 3.1**: *Quando* o usuário pressiona o atalho `Ctrl + \`, a interface *deve* exibir o contêiner `.secondary-editor` ocupando 50% da largura útil sem quebrar a barra superior.
- **Critério EARS 3.2**: *Quando* o usuário pressiona `F11`, a classe `.zen-mode-active` *deve* ser aplicada ao layout, ocultando barras de abas, status e projetos, e exibindo a pílula flutuante com a contagem de palavras.
- **Critério EARS 3.3**: *Quando* o usuário pressiona a tecla `Escape` em Modo Zen, o layout anterior *deve* ser restaurado atomicamente.

### E2E-SCREEN-04: Terminal Integrado e Painel Lateral do Chat IA
- **Critério EARS 4.1**: *Quando* o atalho `Ctrl + '` é acionado, o painel do terminal *deve* ser exibido removendo a classe `.hidden`, com o elemento `.xterm-cursor-layer` visível com z-index 3.
- **Critério EARS 4.2**: *Quando* o atalho `Ctrl + L` é acionado, o painel lateral do Chat IA (`.ai-assistant-panel`) *deve* contrair a área do editor proporcionalmente sem sobrepor o documento.

### E2E-SCREEN-05: Leitor de Código Estruturado (CodeMirror 6)
- **Critério EARS 5.1**: *Quando* um arquivo `.rs`, `.py` ou `.yaml` é aberto na árvore, a interface *deve* instanciar o `CodeViewer` com a tag indicativa "Modo Leitura" e realce sintático ativo.
- **Critério EARS 5.2**: O editor CodeMirror *deve* permanecer estritamente em modo não editável (`EditorView.editable: false`).

---

## 4. Estrutura Proposta de Arquivos

```
tests/
  e2e/
    fixtures/
      mockIpc.ts              # Interceptador central do window.__TAURI_INTERNALS__
      sampleWorkspace.ts      # Árvore de arquivos simulada em memória
    specs/
      01_wysiwyg_editor.spec.ts
      02_projects_and_tabs.spec.ts
      03_split_and_zen.spec.ts
      04_terminal_and_ai.spec.ts
      05_code_viewer.spec.ts
playwright.config.ts          # Configuração do Vite dev server e viewport 1280x800
```

---

## 5. Exemplo de Implementação de Teste Playwright

```ts
// tests/e2e/specs/01_wysiwyg_editor.spec.ts
import { test, expect } from '@playwright/test';
import { setupMockIpc } from '../fixtures/mockIpc';

test.describe('E2E-SCREEN-01: ProseMirror WYSIWYG Invariants', () => {
  test.beforeEach(async ({ page }) => {
    await setupMockIpc(page);
    await page.goto('http://localhost:1420');
    await expect(page.locator('.app-layout')).toBeVisible();
  });

  test('digitação direta estilo Word sem caracteres Markdown brutos', async ({ page }) => {
    const editor = page.locator('.ProseMirror');
    await editor.click();
    
    // Digita comando de título
    await page.keyboard.type('# Título de Teste');
    await page.keyboard.press('Enter');

    // Validação de nó rico no DOM
    const heading = editor.locator('h1');
    await expect(heading).toHaveText('Título de Teste');

    // Validação inegociável do AGENTS.md: ausência de caracteres brutos
    const rawText = await editor.innerText();
    expect(rawText).not.toContain('#');
    expect(rawText).not.toContain('**');
  });

  test('inserção e edição de fórmula matemática LaTeX KaTeX', async ({ page }) => {
    const sigmaBtn = page.locator('button[title*="Fórmula Matemática"]');
    await sigmaBtn.click();

    const mathNode = page.locator('.veu-math-inline').first();
    await expect(mathNode).toBeVisible();

    // Clique para entrar em modo de edição
    await mathNode.click();
    const input = mathNode.locator('input');
    await expect(input).toBeVisible();
    await input.fill('\\alpha + \\beta');
    await input.press('Enter');

    // Render KaTeX ativo
    await expect(mathNode.locator('.katex')).toBeVisible();
  });
});
```

---

## 6. Procedimento de Instalação e Execução

1. **Instalação das dependências de desenvolvimento**:
   ```bash
   npm install -D @playwright/test
   npx playwright install chromium
   ```
2. **Scripts no `package.json`**:
   ```json
   "test:e2e": "playwright test",
   "test:e2e:ui": "playwright test --ui",
   "test:e2e:headed": "playwright test --headed"
   ```
3. **Pipeline de Execução Automatizada**:
   O comando `npm run test:e2e` sobe automaticamente o Vite em porta isolada, executa os testes em paralelo e gera o relatório `playwright-report/`.
