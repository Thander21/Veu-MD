# Feature Specification: Code Files Formatted Viewer (CodeMirror 6)

**Feature Name**: `code-files-viewer`
**Status**: complete
**Approved**: 2026-11-12 - user: "ok implemente sem perder o que ja funciona para md nos outros teremos apenas leitura formatada usando cores padroes do pacote sem edição ou como no md o sistema da prioridade para md outros tipos iremos ler mas de forma simples e formatado valide e inicie a spec"

## Problem Statement

O Veu MD é um editor otimizado para documentos Markdown WYSIWYG no motor ProseMirror. No entanto, projetos modernos geram e contêm arquivos estruturados frequentes, como `package.json`, `index.html`, scripts TypeScript/JavaScript, folhas CSS e arquivos de configuração.

Atualmente, qualquer arquivo de texto que não seja imagem é roteado para o `Editor.svelte` (ProseMirror):
1. Arquivos de código (`.json`, `.html`, `.ts`, `.js`, `.css`) são interpretados pelo parser de Markdown como prosa, achatando a indentação e misturando tags com parágrafos.
2. Ausência de numeração de linhas (*gutter*) e ausência de realce sintático (*syntax highlighting*) padrão, prejudicando a leitura e inspeção de código.
3. Risco de alteração inadvertida ou corrupção de formatação de código estruturado.
4. É necessária uma solução rápida, leve (~150 KB) e com virtualização de alta performance (+20.000 linhas) baseada no **CodeMirror 6** dedicada à **leitura formatada simples**, mantendo a prioridade absoluta e isolamento total do editor Markdown.

## Out of Scope

- Edição complexa estilo IDE completa (servidores de linguagem LSP, depuração, autocompletion semântico).
- Alteração ou substituição do motor ProseMirror para arquivos `.md` e `.markdown`.
- Execução embutida de scripts (já atendida pelo terminal integrado xterm/VeuLab).

## Assumptions & Open Questions

| Assumption / Question | Chosen default | Rationale |
| :--- | :--- | :--- |
| Qual o modo de operação principal do leitor de código? | Leitura formatada (read-only com seleção e cópia livres) | Atende com exatidão à diretriz do usuário de leitura simples e limpa sem edição complexa. |
| Quais linguagens estruturadas receberão realce e suporte nativo? | JSON, HTML, JavaScript/TypeScript e CSS | Cobre os arquivos mais comuns gerados em workspaces modernos de desenvolvimento. |
| Como ficam os arquivos Markdown (.md, .markdown) e texto puro (.txt)? | Roteamento inalterado e exclusivo para o Editor ProseMirror | Preserva 100% das funcionalidades WYSIWYG, menus flutuantes, tabelas e auto-save. |
| Como lidar com arquivos com milhares de linhas? | Virtualização nativa de viewport provida pelo CodeMirror 6 | Garante rolagem a 60 FPS com baixo consumo de memória mesmo em arquivos volumosos. |

**Open questions**: none

## User Stories

### US01: Roteamento Especializado e Isolamento de Markdown
1. **CODE-01**: When the user opens a supported code file (`.json`, `.html`, `.js`, `.ts`, `.css`), the system shall render the content in the dedicated CodeMirror 6 viewer instead of ProseMirror.
2. **CODE-02**: When the user opens a markdown file (`.md` or `.markdown`), the system shall preserve 100% of the ProseMirror WYSIWYG editor behavior without any regression.

### US02: Leitura Formatada, Realce Sintático e Performance
3. **CODE-03**: While a code file is displayed, the system shall render syntax highlighting using standard language packages and display a line-number gutter.
4. **CODE-04**: While in code view, the system shall enforce formatted read-only display, allowing mouse selection and copying while preventing accidental document mutation.

## Requirement Traceability

| ID | Requirement | Priority | Status |
| :--- | :--- | :--- | :--- |
| CODE-01 | Roteamento de arquivos de código conhecidos para CodeMirror 6 | High | verified |
| CODE-02 | Preservação integral do motor WYSIWYG para arquivos Markdown | High | verified |
| CODE-03 | Realce sintático padrão e numeração de linhas no CodeMirror 6 | High | verified |
| CODE-04 | Modo de leitura formatada (read-only) com seleção e cópia livres | High | verified |
