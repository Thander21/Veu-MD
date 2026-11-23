# Backlog Item: BL-006 — Estratégia de Marketing, Build in Public & Isca Web

**Assunto**: Distribuição, Posicionamento & GTM (Go-to-Market)  
**Prioridade**: P2 (Média)  
**Status**: Pronto para Spec  
**Dependências**: Nenhuma (núcleo técnico BL-001 a BL-005 e BL-007 já implementado em `.specs/features/`)  
**Origem**: Relatório de Marketing e Distribuição (`.specs/Novo(a) Documento de Texto.md`) e posicionamento estratégico do Cockpit SDD

---

## 0. Posicionamento Estratégico (Consolidado)

O **Véu MD** mantém seu núcleo nativo ultraleve em Rust (~5 MB de RAM) e rejeita o modelo de IDE pesada (estilo VS Code) ou wrapper de chat com SDKs proprietários embutidos. O produto se posiciona como um **Cockpit de Auditoria e Orquestração SDD (Spec-Driven Development)**, servindo de ponte determinística entre o humano, as especificações Markdown e os agentes de CLI no xterm (Claude Code, Antigravity, Codex, Aider, Ollama).

---

## 1. Problema e Hipótese de Valor

* **Problema**: Aplicativos de anotações e leitores de Markdown genéricos sofrem alta concorrência de Obsidian, Typora e VS Code. Além disso, modelos de "trial fechado de 14 dias que bloqueia o app" geram extrema rejeição em desenvolvedores e matam o boca a boca orgânico antes do crescimento.
* **Hipótese de Valor**: Adotar o modelo **Open-Core + Sync** (núcleo local-first gratuito e leve; sincronização zero-knowledge e automações pagas), posicionar o Véu MD como o "Workspace leve de ~5 MB para quem vive entre specs em Markdown e agentes de terminal", produzir provas visuais curtas (GIFs de 10s de choque de performance e fluxo SDD) e lançar uma mini-ferramenta web gratuita de geração de SPEC.md para capturar tráfego qualificado de desenvolvedores.

---

## 2. Escopo da Solução

1. **Modelo de Licenciamento Open-Core**:
   - Camada Gratuita (Open-Source MIT/Apache 2.0): Editor Markdown completo, abas por projeto, temas visuais, xterm integrado, Command Deck e motor local de Ghost Diff.
   - Camada Paga (Pro / Cloud Sync): Sincronização em nuvem criptografada de ponta a ponta sem configuração, backup de workspaces e automações avançadas.

2. **Ativos de Demonstração Visual (Vídeos/GIFs de 10s)**:
   - **Clipe 1 (O Choque de Performance)**: Gerenciador de tarefas exibindo o Véu MD em ~5 MB de RAM abrindo instantaneamente ao lado do VS Code/Obsidian consumindo 600 MB+.
   - **Clipe 2 (O Fluxo SDD na Prática)**: A CLI editando código no xterm enquanto o Ghost Diff e o semáforo de testes acendem no `tasks.md`, sem abrir o VS Code.
   - **Clipe 3 (Camaleão Visual)**: Alternância de temas no Véu MD com o xterm adaptando todas as suas cores instantaneamente ao documento.

3. **Engenharia como Marketing (Isca Web Gratuita)**:
   - Especificação de uma página estática leve no domínio do app:
     - Gerador e validador no navegador de arquivos `SPEC.md` e `rules.md` para Claude Code e Antigravity (sem login).
     - Chamada de conversão no final: *"Execute esta spec com Ghost Diff e terminal integrado em 5 MB de RAM no Véu MD"*.

4. **Distribuição Sem Atrito no Dia 1**:
   - Automação de empacotamento para instalação em 1 comando no terminal:
     - Windows: `winget install veumd`
     - macOS: `brew install veumd`
     - Linux: `.deb` e `cargo install veumd`

---

## 3. Critérios de Aceite Preliminares (EARS)

* **EARS-01**: When packaging releases, the core editor, themes, xterm, and local SDD audit tools shall remain fully functional without telemetry gates or trial timeouts.
* **EARS-02**: When launching communication campaigns, assets shall lead with the 10-second performance proof (5 MB RAM) and the SDD cockpit flow rather than generic note-taking features.
* **EARS-03**: When visiting the web spec generator, the tool shall generate valid GFM markdown spec templates and provide direct links to desktop release binaries.
* **EARS-04**: When publishing release v1.0, single-command package manager manifests (`winget`, `cargo`, `brew`) shall be prepared and verified.

---

## 4. Arquitetura e Invariantes Técnicas

* **Sincronização Tripla de Versão**: Conforme `AGENTS.md`, manifestos de release devem respeitar `package.json`, `tauri.conf.json` e `Cargo.toml` sincronizados atomicamente via `npm run set-version`.
* **Zero Bloat no Binário**: Nenhuma telemetria intrusiva ou SDK de analytics deve ser inserido no binário desktop, preservando a métrica sagrada de < 5 MB em repouso.
