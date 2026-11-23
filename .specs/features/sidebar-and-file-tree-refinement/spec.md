# Feature Specification: Refinamento da Barra Lateral, Árvore de Arquivos e Reordenação de Projetos

**Feature Name**: `sidebar-and-file-tree-refinement`  
**Status**: verified  
**Approved**: 2026-11-22 - user: "sim confirmo"  

## Problem Statement

A experiência de navegação por projetos e arquivos na barra lateral apresenta 6 lacunas críticas de usabilidade e arquitetura:

1. **Criação de Arquivos e Edição**: Ao criar novos arquivos, o foco não é transferido para o editor, e arquivos não-Markdown (ou código/texto estruturado) abrem no `CodeViewer.svelte` em modo estritamente somente-leitura (`readOnly: true, editable: false`), impedindo que o usuário edite o arquivo recém-criado.
2. **Arrastar e Mover Arquivos e Pastas**: Não existe implementação de Drag-and-Drop na árvore de arquivos (`FileTreeNode.svelte`) nem comando no backend Rust para mover entradas entre diretórios do projeto.
3. **Reordenação de Projetos na Barra Lateral**: A reordenação de projetos em `ProjectSidebar.svelte` falha no WebView2 devido ao aninhamento conflitante de `draggable="true"` e listeners redundantes entre o container `.project-tab-item` e o `<button class="project-avatar-btn">`.
4. **Ícone de "Wizard" (Sparkles) em Arquivos e Pastas**: O botão `<Sparkles>` atualmente executa `handleCopyContext`, copiando silenciosamente um XML para a área de transferência sem abrir nenhuma interface. O usuário não recebe feedback visual claro, gerando a percepção de "não faz nada".
5. **Abertura de Pasta no Terminal**: O botão "Abrir terminal aqui" em pastas chama `handleOpenTerminalInFolder`, que apenas alterna `terminalOpen = true` e ignora o `folderPath`, não criando uma nova aba de terminal nem contextualizando o PTY no diretório selecionado.
6. **Lacunas Funcionais em Relação ao VS Code**: Ausência de ações essenciais de gerenciamento de arquivos: Duplicar Arquivo, Copiar Caminho Absoluto / Relativo, Revelar no Explorador de Arquivos do Windows e menu de contexto unificado completo.

## Out of Scope

* Substituição do parser Markdown ou alteração no schema do ProseMirror.
* Suporte a controle de versão Git integrado (staging, commits via UI) nesta spec.
* Edição de arquivos binários ou imagens (imagens continuam no `ImageViewer.svelte` somente para visualização).
* Sincronização em nuvem de projetos nesta fase.

## Assumptions & Open Questions

| Assumption | Chosen default | Rationale |
| :--- | :--- | :--- |
| Edição de arquivos de código | Habilitar edição básica no CodeViewer com auto-save | Usuários que criam `.json`, `.css` ou scripts esperam poder digitar e salvar localmente |
| Drag-and-Drop no Explorer | Mover arquivo/pasta com confirmação visual | Evita movimentações acidentais de arquivos críticos sem consentimento |
| Ação do ícone Sparkles | Menu suspenso ou ação clara com feedback | Evita a impressão de que o clique não executa nada |
| Terminal contextualizado | Spawna nova aba de terminal com CWD na pasta | Respeita a intenção do usuário de trabalhar diretamente naquela subpasta |

**Open questions**: none

## User Stories

### US01: Criação e Edição Fluida de Arquivos

**Acceptance Criteria**:
1. **FILE-01**: When a user creates a new file via sidebar or folder actions, the system shall create the file on disk, open it immediately as the active tab, and place the editor cursor in focus ready for typing.
2. **FILE-02**: When a text or code file is opened or created, the system shall allow editing and saving changes to disk with auto-save and dirty-state indicators.

### US02: Arrastar e Mover Arquivos e Pastas

**Acceptance Criteria**:
1. **DND-01**: When a user drags a file or folder node over a target folder in the file tree, the system shall visually highlight the target folder as a valid drop zone.
2. **DND-02**: When the user drops the dragged item onto a target folder, the system shall move the item in the filesystem, refresh the tree, and update any open tabs.
3. **DND-03**: When moving an item, the system shall prevent dropping a folder into itself or its own subdirectories.

### US03: Reordenação Confiável de Projetos

**Acceptance Criteria**:
1. **PROJ-01**: When dragging project avatars in `ProjectSidebar.svelte`, the drag event shall be bound exclusively to the avatar button, allowing smooth reordering with visual ghost feedback.
2. **PROJ-02**: When a project is dropped into a new position, the system shall persist the new order in storage and keep the active project selection consistent.

### US04: Ação de IA no Arquivo/Pasta

**Acceptance Criteria**:
1. **AI-01**: When the user clicks the AI action button on a file or folder, the system shall present explicit options to copy AI context with banner feedback or send the reference to the AI assistant panel.

### US05: Terminal Contextualizado na Pasta

**Acceptance Criteria**:
1. **TERM-01**: When the user clicks "Abrir terminal aqui" on a folder, the system shall open the terminal panel, spawn a terminal session with working directory set to that folder, and focus the prompt.

### US06: Menu de Contexto Completo Estilo VS Code

**Acceptance Criteria**:
1. **CTX-01**: When right-clicking any file or folder in the tree, the system shall display a context menu with options for New File, New Folder, Duplicate, Rename, Delete, Copy Path, Copy Relative Path, Reveal in Explorer, and Open in Terminal.
2. **CTX-02**: When the user clicks "Revelar no Explorador", the system shall launch Windows Explorer with the item selected via native IPC.
3. **CTX-03**: When the user clicks "Duplicar Arquivo", the system shall create a copy with a suffix in the same directory and open it for editing.

## Requirement Traceability

| ID | Requirement | Priority | Status |
| :--- | :--- | :--- | :--- |
| FILE-01 | Foco automático no editor ao criar novo arquivo | High | verified |
| FILE-02 | Suporte a edição em arquivos de texto e código não-markdown | High | verified |
| DND-01 | Drag-and-drop de arquivos e pastas no Explorer | High | verified |
| DND-02 | Movimentação segura no filesystem com refresh de árvore e abas | High | verified |
| DND-03 | Prevenção de movimentação circular de diretórios | High | verified |
| PROJ-01 | Correção de reordenação por arrasto na barra de projetos | High | verified |
| PROJ-02 | Persistência da nova ordem de projetos em storage | High | verified |
| AI-01 | Clarificação do botão de IA (copiar contexto + enviar para chat) | Medium | verified |
| TERM-01 | Abertura de terminal com CWD na pasta clicada | High | verified |
| CTX-01 | Menu de contexto completo estilo VS Code | High | verified |
| CTX-02 | Revelar no Explorador do Windows | Medium | verified |
| CTX-03 | Duplicar arquivo | Medium | verified |
