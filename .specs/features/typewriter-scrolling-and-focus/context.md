# Context & Decisions: Typewriter Scrolling & Focus Mode

## User Direction
O usuário confirmou explicitamente o início da implementação do trio de funcionalidades ergonômicas, priorizando como primeira etapa o **Modo Máquina de Escrever (*Typewriter Scrolling*) e Foco por Parágrafo**.

## Architectural Decisions
- Implementação no `Editor.svelte` e `proseMirrorSetup.ts` através de plugins ProseMirror dedicados ou listeners reativos desacoplados.
- Centralização vertical calculando `coordsAtPos` do cursor contra o `getBoundingClientRect` do container de scroll (`.editor-scroll-container` / `.ProseMirror`).
- Focus mode aplicando decorações ou classes CSS (`.is-active-block`, `.focus-mode-active`) sobre nós filhos do editor, evitando re-renders pesados do DOM.
- Controles discretos adicionados à `TopBar.svelte` no grupo de ergonomia/leitura.
