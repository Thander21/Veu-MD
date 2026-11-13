# Feature Specification: Typewriter Scrolling and Paragraph Focus Mode

**Feature Name**: `typewriter-scrolling-and-focus`
**Status**: complete
**Approved**: 2026-11-13 - user: "sim"

## Problem Statement

Escritores de textos longos, artigos e documentação frequentemente enfrentam fadiga visual e perda de fluxo criativo:
1. À medida que o documento cresce, a linha de digitação desce até a borda inferior da tela, forçando o usuário a olhar constantemente para baixo.
2. Em páginas densas com múltiplos tópicos, a poluição visual dos parágrafos adjacentes dispersa a atenção da frase ou parágrafo em desenvolvimento.
3. Editores de escrita focada (como iA Writer e Typora) resolvem isso mantendo a linha ativa centralizada verticalmente (*Typewriter Scrolling*) e esmaecendo suavemente os blocos circundantes (*Focus Mode*).

## Out of Scope

- Edição de texto fora do editor ProseMirror (ex: CodeMirror 6 de código permanece inalterado).
- Modificação na sintaxe ou formatação do Markdown salvo em disco (o recurso é 100% de apresentação em tela).

## Assumptions & Open Questions

| Assumption / Question | Chosen default | Rationale |
| :--- | :--- | :--- |
| Qual ponto vertical do viewport deve ancorar a linha ativa? | Centro vertical da área de edição (~45% a 50% da altura visível) | Padrão ergonômico de máquinas de escrever e editores focados. |
| Como os parágrafos não focados devem ser tratados no Focus Mode? | Opacidade atenuada (0.35) com transição suave CSS | Destaca a linha ativa sem esconder o contexto do documento. |
| Quais atalhos de teclado devem alternar os modos? | `Alt + T` para Typewriter Scrolling e `Alt + F` para Focus Mode | Atalhos diretos sem colidir com atalhos padrão do sistema ou editor. |
| As preferências do usuário devem persistir entre reinicializações? | Sim, salvas em localStorage com fallback seguro | Garante consistência de ergonomia para o usuário em todas as sessões. |

**Open questions**: none

## User Stories

### US01: Rolagem Tipo Máquina de Escrever (Typewriter Scrolling)
1. **TYPE-01**: When Typewriter Scrolling is enabled, the system shall continuously position the active cursor line centered vertically in the editor viewport during typing and navigation.
2. **TYPE-02**: When the user presses `Alt + T` or clicks the Typewriter button on the TopBar, the system shall toggle the Typewriter Scrolling state and update visual indicators.

### US02: Modo de Foco por Parágrafo (Focus Mode)
3. **TYPE-03**: While Focus Mode is active, the system shall highlight the active paragraph with full opacity while attenuating inactive blocks to 0.35 opacity.
4. **TYPE-04**: When the user presses `Alt + F` or clicks the Focus button on the TopBar, the system shall toggle the Focus Mode state without disrupting editor state or selection.

## Requirement Traceability

| ID | Requirement | Priority | Status |
| :--- | :--- | :--- | :--- |
| TYPE-01 | Centralização vertical contínua da linha do cursor em tempo real | High | verified |
| TYPE-02 | Alternância do Typewriter Scrolling via atalho Alt+T e botão na TopBar | High | verified |
| TYPE-03 | Atenuação de blocos inativos para destaque do parágrafo atual | High | verified |
| TYPE-04 | Alternância do Focus Mode via atalho Alt+F e botão na TopBar | High | verified |
