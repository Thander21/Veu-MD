import type { FileNode } from '../types';
import type { AiCliId } from '../utils/terminalContext';
import { fsService } from './fsService';

export type OrchestratorProviderId = AiCliId | 'universal';

export interface McpSuggestion {
  name: string;
  purpose: string;
}

export interface ProjectStackInfo {
  label: string;
  tags: string[];
  hasGit: boolean;
}

export interface HarnessItemCheck {
  path: string;
  description: string;
  required: boolean;
  present: boolean;
}

export interface HarnessDiagnosis {
  providerId: OrchestratorProviderId;
  providerLabel: string;
  mode: 'bootstrap' | 'recommendation';
  isReady: boolean;
  stack: ProjectStackInfo;
  items: HarnessItemCheck[];
  presentItems: HarnessItemCheck[];
  missingItems: HarnessItemCheck[];
  hasMcpConfig: boolean;
  suggestedMcps: McpSuggestion[];
}

const PROVIDER_LABELS: Record<OrchestratorProviderId, string> = {
  claude: 'Claude Code',
  agy: 'Antigravity CLI',
  muse: 'Muse Code',
  codex: 'OpenAI Codex',
  universal: 'Orquestrador Universal (Qualquer IA)'
};

function hasPathInTree(rootNodes: FileNode[], relPath: string): boolean {
  if (!rootNodes || rootNodes.length === 0) return false;
  const parts = relPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').split('/').filter(Boolean);
  if (parts.length === 0) return false;

  let currentLevel = rootNodes;
  for (let i = 0; i < parts.length; i++) {
    const segment = parts[i].toLowerCase();
    const match = currentLevel.find((n) => n.name.toLowerCase() === segment);
    if (!match) return false;
    if (i < parts.length - 1) {
      if (!match.is_dir || !match.children) return false;
      currentLevel = match.children;
    }
  }
  return true;
}

function hasAnyPathInTree(rootNodes: FileNode[], candidates: string[]): boolean {
  return candidates.some((c) => hasPathInTree(rootNodes, c));
}

export function detectProjectStack(rootNodes: FileNode[]): ProjectStackInfo {
  const tags: string[] = [];
  const hasPkg = hasPathInTree(rootNodes, 'package.json');
  const hasCargo = hasPathInTree(rootNodes, 'Cargo.toml') || hasPathInTree(rootNodes, 'src-tauri/Cargo.toml');
  const hasPy = hasAnyPathInTree(rootNodes, ['pyproject.toml', 'requirements.txt']);
  const hasDart = hasPathInTree(rootNodes, 'pubspec.yaml');
  const hasSvelte = hasPathInTree(rootNodes, 'svelte.config.js');
  const hasTs = hasPathInTree(rootNodes, 'tsconfig.json');
  const hasGit = hasPathInTree(rootNodes, '.git');

  if (hasSvelte) tags.push('Svelte');
  if (hasTs) tags.push('TypeScript');
  else if (hasPkg) tags.push('Node.js');
  if (hasCargo) tags.push('Rust/Tauri');
  if (hasPy) tags.push('Python');
  if (hasDart) tags.push('Flutter/Dart');

  const label = tags.length > 0 ? tags.join(' + ') : 'Projeto Genérico';
  return { label, tags, hasGit };
}

export function suggestMcpsForStack(stack: ProjectStackInfo): McpSuggestion[] {
  const suggestions: McpSuggestion[] = [];
  if (stack.hasGit) {
    suggestions.push({ name: 'git', purpose: 'Histórico, diffs, branches e commits seguros' });
    suggestions.push({ name: 'github', purpose: 'Issues, Pull Requests e revisão de código' });
  }
  if (stack.tags.some((t) => ['Svelte', 'TypeScript', 'Node.js'].includes(t))) {
    suggestions.push({ name: 'playwright / chrome-devtools', purpose: 'Testes E2E visuais e inspeção de DOM/console' });
  }
  if (stack.tags.includes('Flutter/Dart')) {
    suggestions.push({ name: 'dart-mcp-server', purpose: 'Análise estática, pub e hot reload Flutter' });
  }
  if (suggestions.length === 0) {
    suggestions.push({ name: 'git', purpose: 'Versionamento e rastreabilidade de alterações' });
  }
  return suggestions;
}

export function diagnoseWorkspaceForAi(
  providerId: OrchestratorProviderId,
  rootNodes: FileNode[]
): HarnessDiagnosis {
  const stack = detectProjectStack(rootNodes);
  const suggestedMcps = suggestMcpsForStack(stack);
  const hasMcpConfig = hasAnyPathInTree(rootNodes, ['.mcp.json', '.vscode/mcp.json', '.claude/settings.json']);

  const checks: HarnessItemCheck[] = [];

  if (providerId === 'claude') {
    checks.push({
      path: 'CLAUDE.md',
      description: 'Regras e contexto do projeto para Claude Code (ou AGENTS.md)',
      required: true,
      present: hasAnyPathInTree(rootNodes, ['CLAUDE.md', 'AGENTS.md'])
    });
    checks.push({
      path: '.claude',
      description: 'Pasta de configurações/comandos Claude Code',
      required: false,
      present: hasPathInTree(rootNodes, '.claude')
    });
  } else if (providerId === 'agy') {
    checks.push({
      path: 'AGENTS.md',
      description: 'Constituição, arquitetura e invariantes do projeto',
      required: true,
      present: hasPathInTree(rootNodes, 'AGENTS.md')
    });
    checks.push({
      path: '.agent/skills',
      description: 'Skills de fluxo (ex: tlc-spec-driven) para o Antigravity',
      required: true,
      present: hasAnyPathInTree(rootNodes, ['.agent/skills', '.agents/skills'])
    });
  } else if (providerId === 'codex') {
    checks.push({
      path: 'AGENTS.md',
      description: 'Instruções canônicas do repositório para OpenAI Codex',
      required: true,
      present: hasPathInTree(rootNodes, 'AGENTS.md')
    });
    checks.push({
      path: '.agents/skills',
      description: 'Skills reutilizáveis do projeto',
      required: false,
      present: hasAnyPathInTree(rootNodes, ['.agents/skills', '.agent/skills'])
    });
  } else {
    checks.push({
      path: 'AGENTS.md',
      description: 'Regras, arquitetura e convenções do projeto para qualquer IA',
      required: true,
      present: hasAnyPathInTree(rootNodes, ['AGENTS.md', 'CLAUDE.md'])
    });
  }

  checks.push({
    path: '.specs/STATE.md',
    description: 'Memória de decisões arquiteturais (ADRs) e estado SDD',
    required: true,
    present: hasPathInTree(rootNodes, '.specs/STATE.md')
  });
  checks.push({
    path: '.specs/features',
    description: 'Especificações EARS e planos por funcionalidade',
    required: false,
    present: hasPathInTree(rootNodes, '.specs/features')
  });

  const presentItems = checks.filter((c) => c.present);
  const missingItems = checks.filter((c) => !c.present);
  const hasMissingRequired = checks.some((c) => c.required && !c.present);
  const isReady = !hasMissingRequired;

  return {
    providerId,
    providerLabel: PROVIDER_LABELS[providerId],
    mode: isReady ? 'recommendation' : 'bootstrap',
    isReady,
    stack,
    items: checks,
    presentItems,
    missingItems,
    hasMcpConfig,
    suggestedMcps
  };
}

export function buildOrchestratorPlaybookMarkdown(
  diagnosis: HarnessDiagnosis,
  projectName = 'Projeto'
): string {
  const modeTitle =
    diagnosis.mode === 'bootstrap'
      ? 'Modo Bootstrap Guiado (Faltam parâmetros recomendados)'
      : 'Modo Recomendação (Estrutura base já presente)';

  const presentList =
    diagnosis.presentItems.length > 0
      ? diagnosis.presentItems.map((i) => `- [x] \`${i.path}\` — ${i.description}`).join('\n')
      : '- (Nenhum artefato de governança/SDD detectado ainda)';

  const missingList =
    diagnosis.missingItems.length > 0
      ? diagnosis.missingItems.map((i) => `- [ ] \`${i.path}\` (${i.required ? 'Recomendado' : 'Opcional'}) — ${i.description}`).join('\n')
      : '- (Todos os artefatos principais já existem)';

  const mcpList = diagnosis.suggestedMcps
    .map((m) => `- **${m.name}**: ${m.purpose}`)
    .join('\n');

  const instructionsBlock =
    diagnosis.mode === 'bootstrap'
      ? `## Instruções para a IA (Leia antes de agir)

1. Este projeto ainda **não possui** os parâmetros completos para **${diagnosis.providerLabel}**.
2. **Não crie arquivos genéricos às cegas.** Faça 2 a 4 perguntas curtas em linguagem simples ao usuário sobre o objetivo do projeto, estilo de trabalho e restrições.
3. A partir das respostas e dos parâmetros pré-preparados do Veu abaixo, **oriente o usuário e crie com a aprovação dele**:
   - \`AGENTS.md\`${diagnosis.providerId === 'claude' ? ' e `CLAUDE.md`' : ''} com visão geral, comandos de build/test e regras essenciais.
   - \`.specs/STATE.md\` e \`.specs/features/\` seguindo SDD (Specify → Design → Tasks → Execute) com critérios EARS (\`WHEN ... THEN the system SHALL ...\`).
   - Skills recomendadas em \`.agent/skills/\` (ex: fluxo SDD e boas práticas da stack).
   - Sugestão dos MCPs listados abaixo conforme a necessidade do usuário.`
      : `## Instruções para a IA (Modo Recomendação)

1. Este projeto **já possui** os arquivos principais de governança/SDD. **Nunca sobrescreva** \`AGENTS.md\`, \`CLAUDE.md\` ou \`.specs/\` existentes sem pedido explícito.
2. Use este guia apenas como referência complementar caso o usuário peça melhorias em SDD, novas skills ou configuração de MCPs.`;

  return `# Veu MD — Guia de Orquestração IA & SDD (${projectName})

> Gerado sob demanda pelo **Veu MD** para **${diagnosis.providerLabel}**  
> **Status:** ${modeTitle}  
> **Stack detectada:** ${diagnosis.stack.label}

---

## 1. Diagnóstico Atual do Workspace

### Presentes
${presentList}

### Ausentes / Oportunidades
${missingList}

- **Configuração MCP detectada:** ${diagnosis.hasMcpConfig ? 'Sim' : 'Não encontrada'}

---

${instructionsBlock}

---

## 2. Parâmetros Pré-Preparados pelo Veu MD (Referência Base)

### Estrutura SDD Recomendada (\`.specs/\`)
- \`STATE.md\`: registro de decisões arquiteturais (\`AD-001\`, \`AD-002\`...) e contexto do projeto.
- \`features/<nome-da-feature>/spec.md\`: Problema, Metas, Fora de Escopo, Suposições e User Stories com critérios testáveis em notação **EARS** (\`WHEN / WHILE / IF-THEN / SHALL\`).
- Ciclo sugerido: **Specify** (aprovação humana) → **Design** → **Tasks** → **Execute** (commit atômico + verificação).

### Regras Base (\`AGENTS.md\` / \`CLAUDE.md\`)
- Stack e comandos reais de build, lint e testes do projeto.
- Invariantes de segurança, pastas ignoradas e convenções de código.
- Regra de ouro: nunca inventar APIs/testes; validar sempre após editar.

### MCPs Sugeridos para esta Stack (${diagnosis.stack.label})
${mcpList}
`;
}

export function buildOrchestratorLaunchPrompt(
  providerId: OrchestratorProviderId,
  mode: 'bootstrap' | 'recommendation'
): string {
  if (mode === 'bootstrap') {
    return `Leia primeiro @.veu/veu-orchestrator.md e siga as instruções para me orientar passo a passo na criação de AGENTS.md, SDD (.specs/), skills e MCPs ideais para este projeto (${PROVIDER_LABELS[providerId]}).`;
  }
  return `Leia @.veu/veu-orchestrator.md apenas como referência de recomendações (SDD, skills e MCPs) sem sobrescrever os arquivos já existentes do projeto.`;
}

export async function writeOrchestratorPlaybook(
  folderPath: string,
  markdown: string
): Promise<string> {
  const normalized = folderPath.replace(/[\\/]+$/, '');
  const sep = normalized.includes('\\') ? '\\' : '/';
  const veuDir = `${normalized}${sep}.veu`;
  const playbookPath = `${veuDir}${sep}veu-orchestrator.md`;

  try {
    await fsService.createEntry(veuDir, true);
  } catch {
    // Diretório .veu já existe
  }
  await fsService.writeTextFile(playbookPath, markdown);
  return playbookPath;
}
