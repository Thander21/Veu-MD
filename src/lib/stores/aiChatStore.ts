import { writable, get } from 'svelte/store';
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { stripAnsi } from '../utils/ansiParser';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  isStreaming?: boolean;
  copied?: boolean;
  inserted?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  cliTool: string;
  messages: ChatMessage[];
}

export interface ProjectAiState {
  projectId: string;
  sessions: ChatSession[];
  activeSessionId: string;
  isGenerating: boolean;
  activeReqId: string | null;
  activeAssistantMsgId: string | null;
  lastError: string | null;
}

// Mapa de estados de IA indexado por projectId
export const projectAiStates = writable<Record<string, ProjectAiState>>({});

// Callbacks registrados para o terminal de monitoramento
type MonitorWriter = (text: string) => void;
const monitorWriters = new Set<MonitorWriter>();

export function registerMonitorWriter(writer: MonitorWriter): () => void {
  monitorWriters.add(writer);
  return () => {
    monitorWriters.delete(writer);
  };
}

export function broadcastToMonitor(text: string): void {
  for (const writer of monitorWriters) {
    try {
      writer(text);
    } catch (e) {
      console.warn('Erro ao escrever no Monitor IA:', e);
    }
  }
}

function getStorageKey(id: string): string {
  return `veu_ai_messages_${id || 'default'}`;
}

function getSessionsKey(id: string): string {
  return `veu_ai_sessions_${id || 'default'}`;
}

function getActiveSessionKey(id: string): string {
  return `veu_ai_active_session_id_${id || 'default'}`;
}

export function loadSessionsForProject(id: string): ChatSession[] {
  try {
    const raw = localStorage.getItem(getSessionsKey(id));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
    // Migração automática se houver histórico anterior no formato direto
    const legacyRaw = localStorage.getItem(getStorageKey(id));
    if (legacyRaw) {
      const legacyMsgs = JSON.parse(legacyRaw);
      if (Array.isArray(legacyMsgs) && legacyMsgs.length > 0) {
        const firstUser = legacyMsgs.find((m: any) => m.role === 'user');
        const title = firstUser
          ? firstUser.content.slice(0, 48).replace(/[\r\n]+/g, ' ') + (firstUser.content.length > 48 ? '...' : '')
          : 'Conversa anterior';
        const initialSession: ChatSession = {
          id: `session-${Date.now()}`,
          title,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          cliTool: 'agy',
          messages: legacyMsgs
        };
        saveSessionsForProject(id, [initialSession]);
        return [initialSession];
      }
    }
  } catch (e) {
    console.warn('Erro ao carregar sessões de IA:', e);
  }
  return [];
}

export function saveSessionsForProject(id: string, sessions: ChatSession[]) {
  try {
    localStorage.setItem(getSessionsKey(id), JSON.stringify(sessions));
  } catch (e) {
    console.warn('Erro ao salvar sessões de IA:', e);
  }
}

// Referências ativas de streaming por reqId
interface ActiveStreamHandler {
  projectId: string;
  sessionId: string;
  assistantMsgId: string;
  unlistenStream: UnlistenFn | null;
  unlistenDone: UnlistenFn | null;
  cliTool: string;
}

const activeStreams = new Map<string, ActiveStreamHandler>();

export function getOrCreateProjectAiState(projectId: string): ProjectAiState {
  const pId = projectId || 'default';
  const states = get(projectAiStates);
  if (states[pId]) {
    return states[pId];
  }

  const sessions = loadSessionsForProject(pId);
  const storedActiveId = localStorage.getItem(getActiveSessionKey(pId));
  const activeSessionId =
    storedActiveId && sessions.some((s) => s.id === storedActiveId)
      ? storedActiveId
      : sessions[0]?.id || `session-${Date.now()}`;

  const newState: ProjectAiState = {
    projectId: pId,
    sessions,
    activeSessionId,
    isGenerating: false,
    activeReqId: null,
    activeAssistantMsgId: null,
    lastError: null
  };

  projectAiStates.update((map) => ({ ...map, [pId]: newState }));
  return newState;
}

export function setActiveSessionForProject(projectId: string, sessionId: string) {
  const pId = projectId || 'default';
  localStorage.setItem(getActiveSessionKey(pId), sessionId);
  projectAiStates.update((map) => {
    const curr = map[pId] || getOrCreateProjectAiState(pId);
    return {
      ...map,
      [pId]: {
        ...curr,
        activeSessionId: sessionId
      }
    };
  });
}

export function startNewSessionForProject(projectId: string, cliTool: string = 'agy'): string {
  const pId = projectId || 'default';
  const newId = `session-${Date.now()}`;
  setActiveSessionForProject(pId, newId);
  return newId;
}

export function deleteSessionForProject(projectId: string, sessionId: string) {
  const pId = projectId || 'default';
  const state = getOrCreateProjectAiState(pId);
  const filtered = state.sessions.filter((s) => s.id !== sessionId);
  saveSessionsForProject(pId, filtered);

  let nextActiveId = state.activeSessionId;
  if (state.activeSessionId === sessionId) {
    nextActiveId = filtered[0]?.id || `session-${Date.now()}`;
    localStorage.setItem(getActiveSessionKey(pId), nextActiveId);
  }

  projectAiStates.update((map) => {
    const curr = map[pId] || state;
    return {
      ...map,
      [pId]: {
        ...curr,
        sessions: filtered,
        activeSessionId: nextActiveId
      }
    };
  });
}

export function persistProjectSessionMessages(projectId: string, sessionId: string, messages: ChatMessage[], cliTool: string) {
  const pId = projectId || 'default';
  const cleanMsgs = messages.map((m) => ({ ...m, isStreaming: false }));
  localStorage.setItem(getStorageKey(pId), JSON.stringify(cleanMsgs));

  if (cleanMsgs.length === 0) return;

  let sessions = loadSessionsForProject(pId);
  let session = sessions.find((s) => s.id === sessionId);

  const firstUserMsg = cleanMsgs.find((m) => m.role === 'user');
  const title = firstUserMsg
    ? firstUserMsg.content.slice(0, 48).replace(/[\r\n]+/g, ' ') + (firstUserMsg.content.length > 48 ? '...' : '')
    : 'Conversa sem título';

  if (session) {
    session.messages = cleanMsgs;
    session.updatedAt = Date.now();
    session.title = title;
    session.cliTool = cliTool;
  } else {
    session = {
      id: sessionId,
      title,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      cliTool,
      messages: cleanMsgs
    };
    sessions.unshift(session);
  }

  sessions.sort((a, b) => b.updatedAt - a.updatedAt);
  saveSessionsForProject(pId, sessions);

  projectAiStates.update((map) => {
    const curr = map[pId] || getOrCreateProjectAiState(pId);
    return {
      ...map,
      [pId]: {
        ...curr,
        sessions
      }
    };
  });
}

export function buildPromptWithMultiTurnContext(
  cliTool: string,
  rawPrompt: string,
  previousMessages: ChatMessage[]
): string {
  // agy possui suporte nativo a persistência de sessão (-c) no mesmo diretório
  if (cliTool.toLowerCase() === 'agy' || !previousMessages || previousMessages.length === 0) {
    return rawPrompt;
  }

  // Pega os últimos 4 turnos válidos com conteúdo
  const validPrev = previousMessages.filter((m) => m.content && m.content.trim().length > 0);
  const recent = validPrev.slice(-4);
  if (recent.length === 0) return rawPrompt;

  const historyLines = recent.map((m) => {
    const roleLabel = m.role === 'user' ? 'Usuário' : 'Assistente';
    const snippet = m.content.length > 600 ? m.content.slice(0, 600) + '...' : m.content;
    return `${roleLabel}: ${snippet}`;
  });

  return `[Contexto da conversa anterior]:\n${historyLines.join('\n\n')}\n\n[Nova mensagem]:\n${rawPrompt}`;
}

export async function submitAiPrompt({
  projectId,
  promptText,
  cliTool,
  currentFolderPath,
  onChunkReceived
}: {
  projectId: string;
  promptText: string;
  cliTool: string;
  currentFolderPath?: string;
  onChunkReceived?: (cleanChunk: string) => void;
}): Promise<string> {
  const pId = projectId || 'default';
  const state = getOrCreateProjectAiState(pId);
  const trimmed = promptText.trim();
  if (!trimmed || state.isGenerating) {
    return '';
  }

  const targetSessionId = state.activeSessionId || `session-${Date.now()}`;

  const userMsg: ChatMessage = {
    id: `usr-${Date.now()}`,
    role: 'user',
    content: trimmed,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };

  const assistantMsgId = `ast-${Date.now()}`;
  const assistantMsg: ChatMessage = {
    id: assistantMsgId,
    role: 'assistant',
    content: '',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    isStreaming: true
  };

  const reqId = `ai-req-${Date.now()}`;
  let continueSession = false;
  let priorMessagesForContext: ChatMessage[] = [];

  // Log no monitor antes de despachar
  const timeStr = new Date().toLocaleTimeString();
  broadcastToMonitor(`\r\n\x1b[1;35m[${timeStr}] [Veu MD Chat IA -> ${cliTool}]\x1b[0m Enviando prompt:\r\n\x1b[36m> ${trimmed.replace(/\n/g, '\n> ')}\x1b[0m\r\n\x1b[90m------------------------------------------------------------\x1b[0m\r\n\x1b[1;33m[${timeStr}] [${cliTool} saída streaming]:\x1b[0m\r\n`);

  // Atualização atômica do store e do storage: cria/atualiza a sessão sem sobrescrever com snapshot desatualizado
  projectAiStates.update((map) => {
    const proj = map[pId] || state;
    let sessions = [...proj.sessions];
    const sIndex = sessions.findIndex((s) => s.id === targetSessionId);

    const title = trimmed.slice(0, 48).replace(/[\r\n]+/g, ' ') + (trimmed.length > 48 ? '...' : '');

    let currentMessages: ChatMessage[] = [];
    if (sIndex !== -1) {
      priorMessagesForContext = [...sessions[sIndex].messages];
      continueSession = (sessions[sIndex].messages.length || 0) >= 2;
      currentMessages = [...sessions[sIndex].messages, userMsg, assistantMsg];
      sessions[sIndex] = {
        ...sessions[sIndex],
        messages: currentMessages,
        updatedAt: Date.now(),
        cliTool
      };
    } else {
      continueSession = false;
      currentMessages = [userMsg, assistantMsg];
      const newSession: ChatSession = {
        id: targetSessionId,
        title,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        cliTool,
        messages: currentMessages
      };
      sessions.unshift(newSession);
    }

    sessions.sort((a, b) => b.updatedAt - a.updatedAt);

    // Salva no storage local (com isStreaming: false para persistência limpa)
    saveSessionsForProject(
      pId,
      sessions.map((s) => ({
        ...s,
        messages: s.messages.map((m) => ({ ...m, isStreaming: false }))
      }))
    );
    localStorage.setItem(
      getStorageKey(pId),
      JSON.stringify(currentMessages.map((m) => ({ ...m, isStreaming: false })))
    );
    localStorage.setItem(getActiveSessionKey(pId), targetSessionId);

    return {
      ...map,
      [pId]: {
        ...proj,
        sessions,
        activeSessionId: targetSessionId,
        isGenerating: true,
        activeReqId: reqId,
        activeAssistantMsgId: assistantMsgId,
        lastError: null
      }
    };
  });

  // Handlers de eventos com escuta vinculada ao targetSessionId específico
  let unlistenStream: UnlistenFn | null = null;
  let unlistenDone: UnlistenFn | null = null;

  unlistenStream = await listen(`ai-stream-${reqId}`, (event: any) => {
    const rawChunk = event.payload as string;
    if (!rawChunk) return;

    // Transmite saída bruta para o Monitor do Terminal
    broadcastToMonitor(rawChunk);

    const cleanChunk = stripAnsi(rawChunk);
    if (!cleanChunk) return;

    // Atualiza a mensagem na sessão correspondente daquele projeto
    projectAiStates.update((map) => {
      const proj = map[pId];
      if (!proj) return map;
      const sIndex = proj.sessions.findIndex((s) => s.id === targetSessionId);
      if (sIndex === -1) return map;

      const sessionsCopy = [...proj.sessions];
      const targetSession = { ...sessionsCopy[sIndex] };
      const msgsCopy = [...targetSession.messages];
      const astIndex = msgsCopy.findIndex((m) => m.id === assistantMsgId);

      if (astIndex !== -1) {
        msgsCopy[astIndex] = {
          ...msgsCopy[astIndex],
          content: msgsCopy[astIndex].content + cleanChunk,
          isStreaming: true
        };
        targetSession.messages = msgsCopy;
        targetSession.updatedAt = Date.now();
        sessionsCopy[sIndex] = targetSession;

        return {
          ...map,
          [pId]: {
            ...proj,
            sessions: sessionsCopy
          }
        };
      }
      return map;
    });

    if (onChunkReceived) {
      onChunkReceived(cleanChunk);
    }
  });

  unlistenDone = await listen(`ai-done-${reqId}`, (event: any) => {
    const exitCode = typeof event?.payload === 'number' ? event.payload : 0;
    const finishTime = new Date().toLocaleTimeString();

    if (exitCode === 0) {
      broadcastToMonitor(`\r\n\x1b[1;32m[${finishTime}] [Veu MD Chat IA] Concluído com sucesso (exit code: 0)\x1b[0m\r\n\x1b[90m============================================================\x1b[0m\r\n`);
    } else {
      broadcastToMonitor(`\r\n\x1b[1;31m[${finishTime}] [Veu MD Chat IA] Processo finalizado com erro (exit code: ${exitCode})\x1b[0m\r\n\x1b[90m============================================================\x1b[0m\r\n`);
    }

    projectAiStates.update((map) => {
      const proj = map[pId];
      if (!proj) return map;
      const sIndex = proj.sessions.findIndex((s) => s.id === targetSessionId);
      if (sIndex === -1) {
        return {
          ...map,
          [pId]: { ...proj, isGenerating: false, activeReqId: null, activeAssistantMsgId: null }
        };
      }

      const sessionsCopy = [...proj.sessions];
      const targetSession = { ...sessionsCopy[sIndex] };
      const msgsCopy = [...targetSession.messages];
      const astIndex = msgsCopy.findIndex((m) => m.id === assistantMsgId);

      if (astIndex !== -1) {
        let finalContent = msgsCopy[astIndex].content;
        if (!finalContent.trim()) {
          if (exitCode !== 0) {
            finalContent = `O processo de ${cliTool} finalizou com código ${exitCode}. Verifique a configuração do CLI no terminal ou consulte a aba 'Monitor IA'.`;
          } else {
            finalContent = 'Concluído com sucesso.';
          }
        }

        msgsCopy[astIndex] = {
          ...msgsCopy[astIndex],
          content: finalContent,
          isStreaming: false
        };
        targetSession.messages = msgsCopy;
        targetSession.updatedAt = Date.now();
        sessionsCopy[sIndex] = targetSession;

        saveSessionsForProject(
          pId,
          sessionsCopy.map((s) => ({
            ...s,
            messages: s.messages.map((m) => ({ ...m, isStreaming: false }))
          }))
        );
        localStorage.setItem(
          getStorageKey(pId),
          JSON.stringify(msgsCopy.map((m) => ({ ...m, isStreaming: false })))
        );
      }

      return {
        ...map,
        [pId]: {
          ...proj,
          sessions: sessionsCopy,
          isGenerating: false,
          activeReqId: null,
          activeAssistantMsgId: null
        }
      };
    });

    // Cleanup listeners
    const handler = activeStreams.get(reqId);
    if (handler) {
      if (handler.unlistenStream) handler.unlistenStream();
      if (handler.unlistenDone) handler.unlistenDone();
      activeStreams.delete(reqId);
    }
  });

  activeStreams.set(reqId, {
    projectId: pId,
    sessionId: targetSessionId,
    assistantMsgId,
    unlistenStream,
    unlistenDone,
    cliTool
  });

  // Dispara processo de IA no backend Rust com histórico multi-turno quando aplicável
  const promptToSend = buildPromptWithMultiTurnContext(cliTool, trimmed, priorMessagesForContext);

  invoke('run_ai_prompt', {
    reqId,
    cwd: currentFolderPath || undefined,
    cliTool: cliTool || undefined,
    prompt: promptToSend,
    continueSession
  }).catch((err: any) => {
    const errMsg = String(err);
    broadcastToMonitor(`\r\n\x1b[1;31m[Erro de Invocação IPC]\x1b[0m ${errMsg}\r\n`);
    projectAiStates.update((map) => {
      const proj = map[pId];
      if (!proj) return map;

      let sessionsCopy = proj.sessions;
      const sIndex = proj.sessions.findIndex((s) => s.id === targetSessionId);
      if (sIndex !== -1) {
        sessionsCopy = [...proj.sessions];
        const targetSession = { ...sessionsCopy[sIndex] };
        const msgsCopy = [...targetSession.messages];
        const astIndex = msgsCopy.findIndex((m) => m.id === assistantMsgId);
        if (astIndex !== -1) {
          msgsCopy[astIndex] = {
            ...msgsCopy[astIndex],
            content: `Erro ao executar ${cliTool}: ${errMsg}`,
            isStreaming: false
          };
          targetSession.messages = msgsCopy;
          sessionsCopy[sIndex] = targetSession;

          saveSessionsForProject(
            pId,
            sessionsCopy.map((s) => ({
              ...s,
              messages: s.messages.map((m) => ({ ...m, isStreaming: false }))
            }))
          );
        }
      }

      return {
        ...map,
        [pId]: {
          ...proj,
          sessions: sessionsCopy,
          isGenerating: false,
          activeReqId: null,
          activeAssistantMsgId: null,
          lastError: errMsg
        }
      };
    });
  });

  return reqId;
}

export function cancelAiPromptForProject(projectId: string) {
  const pId = projectId || 'default';
  const state = getOrCreateProjectAiState(pId);
  if (!state.activeReqId) return;

  const reqId = state.activeReqId;
  const assistantMsgId = state.activeAssistantMsgId;
  invoke('cancel_ai_prompt', { reqId }).catch((e) => console.warn('Erro ao cancelar:', e));
  broadcastToMonitor(`\r\n\x1b[1;33m[Veu MD Chat IA] Requisição ${reqId} cancelada pelo usuário.\x1b[0m\r\n`);

  projectAiStates.update((map) => {
    const proj = map[pId];
    if (!proj) return map;

    let sessionsCopy = proj.sessions;
    if (assistantMsgId) {
      const sIndex = proj.sessions.findIndex((s) => s.id === proj.activeSessionId);
      if (sIndex !== -1) {
        sessionsCopy = [...proj.sessions];
        const targetSession = { ...sessionsCopy[sIndex] };
        const msgsCopy = [...targetSession.messages];
        const astIndex = msgsCopy.findIndex((m) => m.id === assistantMsgId);
        if (astIndex !== -1) {
          msgsCopy[astIndex] = {
            ...msgsCopy[astIndex],
            content: msgsCopy[astIndex].content
              ? msgsCopy[astIndex].content + '\n\n*(Geração interrompida)*'
              : '*(Geração interrompida)*',
            isStreaming: false
          };
          targetSession.messages = msgsCopy;
          sessionsCopy[sIndex] = targetSession;

          saveSessionsForProject(
            pId,
            sessionsCopy.map((s) => ({
              ...s,
              messages: s.messages.map((m) => ({ ...m, isStreaming: false }))
            }))
          );
        }
      }
    }

    return {
      ...map,
      [pId]: {
        ...proj,
        sessions: sessionsCopy,
        isGenerating: false,
        activeReqId: null,
        activeAssistantMsgId: null
      }
    };
  });

  const handler = activeStreams.get(reqId);
  if (handler) {
    if (handler.unlistenStream) handler.unlistenStream();
    if (handler.unlistenDone) handler.unlistenDone();
    activeStreams.delete(reqId);
  }
}
