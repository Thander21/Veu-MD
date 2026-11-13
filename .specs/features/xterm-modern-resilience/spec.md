# Feature Specification: Modern xterm Resilience, Lifecycle & Cold Start

**Feature Name**: `xterm-modern-resilience`
**Status**: complete
**Approved**: 2026-11-13 - user: "ok aplique todos os itens na spec nova"

## Problem Statement

Ao fechar o Veu MD com o terminal integrado aberto e reabrir a aplicação posteriormente, a sessão do xterm não renderizava corretamente, deixando a tela congelada ou em branco e exigindo que o usuário fechasse a aba e abrisse outra manualmente:
1. O estado de visibilidade do terminal inicializava como `false` de forma assíncrona, causando um ciclo de layout destrutivo com `display: none !important` no momento em que a sessão tentava instanciar o xterm.
2. O método `term.open()` era invocado antes do contêiner flexbox atingir dimensões positivas de layout (`0x0`), corrompendo a medição das células de fonte do xterm (`charSize: 0`) e impedindo que o `FitAddon` calculasse as colunas/linhas corretas.
3. O `WebglAddon` sofria perda de contexto GPU (*context loss*) sem um fallback gráfico automático em Canvas, deixando o buffer de caracteres invisível.
4. Faltava suporte nativo oficial para links web clicáveis e rotinas de repainting forçado (`term.refresh()`) para garantir que os bytes emitidos pelo ConPTY durante a transição do splash screen fossem exibidos.

## Out of Scope

- Substituição do motor de PTY Rust baseado em `portable-pty`.
- Alteração do modo raw de ConPTY no Windows (`convertEol: false` permanece obrigatório).

## Assumptions & Open Questions

| Assumption / Question | Chosen default | Rationale |
| :--- | :--- | :--- |
| Como garantir que o terminal abra com dimensões calculadas no boot? | Leitura síncrona do estado do terminal antes da montagem inicial do DOM (`getInitialTerminalState`) | Garante que o contêiner do terminal já nasça com layout e altura definidos, sem transições destrutivas. |
| O que fazer se o contêiner do DOM ainda estiver em transição de tamanho? | Retries adaptativos de polling até que `clientWidth > 0 && clientHeight > 0` antes de `term.open()` | Elimina a divisão por zero no cálculo de células e garante valores válidos para o `FitAddon`. |
| Qual estratégia gráfica adotar para prevenir congelamento de tela? | Camada tripla com fallback automático: WebGL2 -> Canvas 2D -> DOM | Garante alta velocidade a 60 FPS com proteção total contra falhas ou crashes de GPU no WebView2. |
| Como melhorar a usabilidade de comandos no terminal? | Integração de `@xterm/addon-web-links` para links clicáveis com Ctrl+Clique | Prática unânime dos terminais modernos para URLs e portas locais (ex: Vite/localhost). |

**Open questions**: none

## User Stories

### US01: Cold Start Imediato e Sincronização de Layout
1. **XTERM-01**: When the application is launched with a previously active terminal session, the system shall restore the terminal layout state synchronously to prevent zero-dimension mounting.
2. **XTERM-02**: While initializing a terminal session, the system shall verify that the container has positive client dimensions before invoking `term.open()` and calculating initial grid columns.

### US02: Aceleração Gráfica com Fallback Triplo e Links Clicáveis
3. **XTERM-03**: When rendering terminal output, the system shall employ a three-tier rendering pipeline (WebGL -> Canvas -> DOM) with automatic graceful fallback on GPU context loss.
4. **XTERM-04**: When viewing terminal text containing HTTP or HTTPS links, the system shall render clickable hyperlinks and perform scheduled buffer repaints to prevent blank screens.

## Requirement Traceability

| ID | Requirement | Priority | Status |
| :--- | :--- | :--- | :--- |
| XTERM-01 | Inicialização síncrona do estado do terminal no cold start impedindo montagens com dimensões zero | High | satisfied |
| XTERM-02 | Aferição e retries adaptativos de layout garantindo dimensões positivas antes de term.open() | High | satisfied |
| XTERM-03 | Camada tripla de aceleração gráfica resiliente com fallback (WebGL -> Canvas -> DOM) e onContextLoss | High | satisfied |
| XTERM-04 | Suporte oficial a links HTTP/HTTPS clicáveis via WebLinksAddon e repainting contínuo com term.refresh() | High | satisfied |
