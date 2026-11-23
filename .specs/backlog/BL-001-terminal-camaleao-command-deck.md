# Backlog Item: BL-001 — Terminal Camaleão, Command Deck e Idle Hook

**Assunto**: Terminal & Ergonomia UX  
**Prioridade**: P1 (Alta)  
**Status**: Pronto para Spec  
**Origem**: Relatório de Evolução do Véu MD (`.specs/Novo(a) Documento de Texto.md`)

---

## 1. Problema e Hipótese de Valor

* **Problema**: O xterm puro com tema preto fixo parece uma "caixa preta isolada" desconectada do leitor de Markdown. Além disso, manter o terminal expandido o tempo todo ocupa a área útil de leitura de specs, e o usuário não sabe quando a CLI parou para pedir confirmação ou terminou uma tarefa sem ficar alternando o foco visual constantemente.
* **Hipótese de Valor**: Ao sincronizar dinamicamente a paleta de cores (ITheme) do xterm com o tema ativo do Véu MD, introduzir um Command Deck com ações rápidas via 1 clique e notificar via Bell/Idle Hook na gaveta retrátil, a experiência de usar CLIs no xterm se torna fluida, limpa e contextual.

---

## 2. Escopo da Solução

1. **Sincronização de Paleta "Camaleão Visual"**:
   - O xterm deve herdar em tempo real as CSS custom properties do tema ativo (`--veu-bg-primary`, `--veu-text-normal`, `--veu-accent-color`, etc.) e mapear dinamicamente para o `term.options.theme` (background, foreground, cursor, cursorAccent, selection e as 16 cores ANSI padrão).
   - Ao trocar o tema no drawer ou via dropdown, o xterm aplica as cores instantaneamente sem desmontagem do nó DOM nem reinicialização do PTY.

2. **Command Deck (Barra de Ações Rápidas de Terminal)**:
   - Faixa contextual posicionada no topo do `<TerminalPanel>` contendo botões de 1 clique que injetam dados diretamente no stdin do PTY:
     - `[ Iniciar Claude ]` -> envia `claude\r`
     - `[ Iniciar Antigravity ]` -> envia `agy\r`
     - `[ Injetar Spec Ativa ]` -> envia `@.specs/.../spec.md @.specs/.../tasks.md\r`
     - `[ Aprovar ]` -> envia `y\r`
     - `[ Abortar ]` -> emite sinal `\x03` (`Ctrl+C`)
     - `[ Limpar ]` -> envia `/clear\r` ou `clear\r`

3. **Gaveta Retrátil com Barra de Status Viva ("Peek Terminal")**:
   - Rodapé com indicador de 1 linha exibindo o estado da CLI ativa quando o terminal estiver recolhido (ex: `Claude: executando...`, `Aguardando entrada [y/N]`, `Ocioso`).

4. **Detecção de "Atenção Necessária" (Bell / Idle Hook)**:
   - Monitoramento do stream do terminal para sinal ASCII Bell (`\x07`) e detecção de ausência de saída por mais de 1.5s após emissão de pergunta.
   - Destaque discreto de borda (glow pulsante na cor de destaque) ou badge visual na aba do projeto informando que a CLI aguarda o usuário.

---

## 3. Critérios de Aceite Preliminares (EARS)

* **EARS-01**: When the user switches the active theme in Veu MD, the system shall dynamically update the xterm theme configuration without interrupting running processes or restarting the PTY session.
* **EARS-02**: When the user clicks an action button in the Command Deck, the system shall immediately write the corresponding string or control byte to the active PTY stdin.
* **EARS-03**: When the terminal panel is collapsed and the CLI process is active, the system shall display a compact 1-line status banner in the footer with live activity feedback.
* **EARS-04**: When the CLI emits an ASCII bell character (`\x07`) or transitions to waiting state with the terminal panel closed, the system shall trigger an attention indicator on the project tab.

---

## 4. Arquitetura e Invariantes Técnicas

* **Sem Destruição de DOM**: Conforme `AGENTS.md`, o `<TerminalPanel>` e seus wrappers (`.term-wrapper`) devem permanecer montados em segundo plano, alternados estritamente via CSS `.hidden`.
* **Segurança de PTY**: O Command Deck não deve burlar o ConPTY; toda escrita deve passar por `writeTerminalIpc(id, data)` nativo.
* **Zero Overhead de CPU**: O monitoramento de Idle/Bell deve ocorrer na camada de eventos leves do xterm (`term.onBell`) ou debounce em listeners já existentes.
