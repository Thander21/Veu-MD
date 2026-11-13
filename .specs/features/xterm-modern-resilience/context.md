# Context: Modern xterm Resilience, Lifecycle & Cold Start

## Architecture & Integration Points

1. **Estado Inicial Síncrono no Boot (`src/App.svelte`)**:
   - `getInitialTerminalState()`: Recupera síncronamente `terminalOpen`, `terminalOrientation` e `terminalMaximized` do projeto ativo salvo em `localStorage`.
   - O `<TerminalPanel>` é montado diretamente com `visible={terminalOpen}` com dimensões calculadas de layout flexbox (`height: 260px`).
2. **Ciclo de Vida e Inicialização do xterm (`src/lib/components/TerminalPanel.svelte`)**:
   - Polling adaptativo em `createTerminalSession`:
     - Aguarda ativamente até que `container.clientWidth > 0 && container.clientHeight > 0` antes de chamar `term.open(container)`.
   - Inicialização e `FitAddon`:
     - O grid inicial de colunas e linhas é calculado a partir de dimensões válidas, eliminando divisões por zero ou valores `NaN`.
   - Camada Tripla de Renderização:
     - `WebglAddon`: Aceleração de GPU a 60 FPS.
     - Handler `onContextLoss`: Descarte limpo do WebGL e fallback automático para `CanvasAddon`.
     - `CanvasAddon`: Renderizador 2D oficial de alta confiabilidade.
     - Fallback DOM nativo de último nível.
3. **Links Web Clicáveis**:
   - Integração do plugin oficial `@xterm/addon-web-links`: URLs no buffer tornam-se clicáveis automaticamente.
4. **Repainting Contínuo e Retries de Estabilização**:
   - Inclusão de `t.termInstance.refresh(0, t.termInstance.rows - 1)` dentro de `fitAll()`.
   - Retries adaptativos de layout aos 60ms, 250ms e 600ms no cold start para cobrir a transição de saída do splash screen.
5. **Testes Automatizados**:
   - Suíte de regressão em `scripts/test_architecture_resilience.mjs` validando todos os critérios arquiteturais `ARC-09`.
