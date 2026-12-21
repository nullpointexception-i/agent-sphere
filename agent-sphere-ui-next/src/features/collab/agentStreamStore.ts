import { useEffect, useSyncExternalStore } from 'react';
import {
  AGENT_STREAM_EVENT_PHASE,
  AGENT_STREAM_PHASE,
  AGENT_STREAM_STATUS,
  AGENT_STREAM_TIMING,
  type AgentStreamPhase,
  IM_SENDER_TYPE,
} from './constants';

export interface AgentStreamEventPayload {
  [key: string]: any;
  type?: string;
  conversationId?: number;
  sessionId?: number;
  runId?: number;
  agentId?: number;
  phase?: string;
  delta?: string;
  streamStatus?: string;
  toolName?: string;
  displayName?: string;
  errorMessage?: string;
  streamSeq?: number;
  seq?: number;
  senderType?: string;
}

export interface LocalStreamChunk {
  taskId: number;
  agentId?: number;
  phase: 'reply' | 'thinking';
  delta: string;
}

export interface AgentStreamState {
  conversationId?: number;
  sessionId?: number;
  runId?: number;
  agentId?: number;
  taskId?: number;
  phase: AgentStreamPhase;
  thinking: string;
  reply: string;
  toolName?: string;
  displayName?: string;
  streamStatus?: string;
  errorMessage?: string;
  startedAt: number;
  lastEventAt?: number;
  lastStreamSeq: number;
  finalized: boolean;
  finalSeq?: number;
  localReply?: string;
  localThinking?: string;
  serverReply?: string;
  serverThinking?: string;
}

interface Store {
  states: Map<number, AgentStreamState>;
  versions: Map<number, number>;
  listeners: Set<() => void>;
}

const store: Store = {
  states: new Map(),
  versions: new Map(),
  listeners: new Set(),
};

function snapshotVersion(conversationId: number) {
  return store.versions.get(conversationId) ?? 0;
}

function notify(conversationId: number) {
  store.versions.set(conversationId, snapshotVersion(conversationId) + 1);
  for (const listener of store.listeners) {
    listener();
  }
}

function currentState(conversationId: number): AgentStreamState | undefined {
  return store.states.get(conversationId);
}

function beginState(conversationId: number): AgentStreamState {
  return {
    conversationId,
    phase: AGENT_STREAM_PHASE.WAITING,
    thinking: '',
    reply: '',
    startedAt: Date.now(),
    lastEventAt: Date.now(),
    lastStreamSeq: 0,
    finalized: false,
  };
}

/** Called right after the user sends a DM message: shows the immediate waiting bubble. */
export function beginAgentStream(conversationId: number) {
  if (!conversationId) return;
  store.states.set(conversationId, beginState(conversationId));
  notify(conversationId);
}

function mergeText(local: string, server: string): string {
  return server.length >= local.length ? server : local;
}

/**
 * Applies a fragment that reached the renderer directly from the local runtime,
 * before the backend has relayed it back through the user SSE stream.
 */
export function appendLocalChunk(
  conversationId: number,
  chunk: LocalStreamChunk,
) {
  if (!conversationId || !chunk.delta) return;
  let existing = currentState(conversationId);
  if (existing?.finalized) return;
  if (existing?.taskId && existing.taskId !== chunk.taskId)
    existing = undefined;
  const base = existing ?? beginState(conversationId);
  const localReply =
    (base.localReply ?? '') + (chunk.phase === 'reply' ? chunk.delta : '');
  const localThinking =
    (base.localThinking ?? '') +
    (chunk.phase === 'thinking' ? chunk.delta : '');
  const next: AgentStreamState = {
    ...base,
    taskId: chunk.taskId,
    agentId: chunk.agentId ?? base.agentId,
    phase:
      chunk.phase === 'thinking'
        ? AGENT_STREAM_PHASE.THINKING
        : AGENT_STREAM_PHASE.REPLY,
    localReply,
    localThinking,
    reply: mergeText(localReply, base.serverReply ?? ''),
    thinking: mergeText(localThinking, base.serverThinking ?? ''),
    lastEventAt: Date.now(),
  };
  store.states.set(conversationId, next);
  notify(conversationId);
}

export function resetAgentStream(conversationId: number) {
  if (!store.states.has(conversationId)) return;
  store.states.delete(conversationId);
  notify(conversationId);
}

/** Marks the stream as superseded by the authoritative agent message. */
export function finalizeAgentStream(conversationId: number, finalSeq?: number) {
  const state = currentState(conversationId);
  if (!state || state.finalized) return;
  store.states.set(conversationId, {
    ...state,
    phase: AGENT_STREAM_PHASE.DONE,
    finalized: true,
    finalSeq,
  });
  notify(conversationId);
}

export function failAgentStream(conversationId: number, message: string) {
  const state = currentState(conversationId);
  if (!state) return;
  store.states.set(conversationId, {
    ...state,
    phase: AGENT_STREAM_PHASE.FAILED,
    finalized: true,
    errorMessage: message,
  });
  notify(conversationId);
}

export function cancelAgentStream(
  conversationId: number,
  errorMessage?: string,
) {
  const state = currentState(conversationId);
  if (!state || state.finalized) return;
  store.states.set(conversationId, {
    ...state,
    phase: AGENT_STREAM_PHASE.CANCELLED,
    finalized: true,
    errorMessage,
  });
  notify(conversationId);
}

function phaseFromEvent(
  state: AgentStreamState,
  event: AgentStreamEventPayload,
): AgentStreamPhase {
  const status = event.streamStatus;
  if (status === AGENT_STREAM_STATUS.TOOL_FAILED)
    return AGENT_STREAM_PHASE.FAILED;
  if (status === AGENT_STREAM_STATUS.TOOL_CANCELLED) {
    return AGENT_STREAM_PHASE.CANCELLED;
  }
  if (
    status === AGENT_STREAM_STATUS.TOOL_COMPLETED ||
    status === AGENT_STREAM_STATUS.TOOL_SUCCEEDED
  ) {
    return AGENT_STREAM_PHASE.DONE;
  }
  if (status === AGENT_STREAM_STATUS.TOOL_AWAITING_USER) {
    return AGENT_STREAM_PHASE.AWAITING;
  }
  if (event.phase === AGENT_STREAM_EVENT_PHASE.THINKING) {
    return AGENT_STREAM_PHASE.THINKING;
  }
  if (event.phase === AGENT_STREAM_EVENT_PHASE.REPLY) {
    return AGENT_STREAM_PHASE.REPLY;
  }
  if (
    event.phase === AGENT_STREAM_EVENT_PHASE.STATUS &&
    String(status ?? '').startsWith('tool_')
  ) {
    return AGENT_STREAM_PHASE.TOOL;
  }
  return state.phase;
}

/** Consumes one `agent_stream` SSE payload for its conversation. */
export function applyAgentStreamEvent(event: AgentStreamEventPayload) {
  const conversationId = event.conversationId;
  if (!conversationId) return;
  const existing = currentState(conversationId);
  if (!existing) return;
  if (existing.finalized && event.runId && event.runId === existing.runId) {
    return;
  }
  if (event.runId && existing.runId && event.runId !== existing.runId) {
    store.states.set(conversationId, {
      ...beginState(conversationId),
      runId: event.runId,
    });
    notify(conversationId);
    return;
  }

  const seq = event.streamSeq ?? 0;
  const streamSeq =
    event.phase === AGENT_STREAM_EVENT_PHASE.STATUS
      ? existing.lastStreamSeq
      : seq;
  if (
    event.phase !== AGENT_STREAM_EVENT_PHASE.STATUS &&
    seq &&
    seq <= existing.lastStreamSeq
  ) {
    return;
  }

  const phase = phaseFromEvent(existing, event);
  const next: AgentStreamState = {
    ...existing,
    sessionId: event.sessionId ?? existing.sessionId,
    runId: event.runId ?? existing.runId,
    agentId: event.agentId ?? existing.agentId,
    phase,
    lastEventAt: Date.now(),
    streamStatus: event.streamStatus ?? existing.streamStatus,
    lastStreamSeq: streamSeq || existing.lastStreamSeq,
  };

  if (event.phase === AGENT_STREAM_EVENT_PHASE.THINKING) {
    const serverThinking =
      (existing.serverThinking ?? '') + (event.delta ?? '');
    next.serverThinking = serverThinking;
    next.thinking = mergeText(existing.localThinking ?? '', serverThinking);
  } else if (event.phase === AGENT_STREAM_EVENT_PHASE.REPLY) {
    const serverReply = (existing.serverReply ?? '') + (event.delta ?? '');
    next.serverReply = serverReply;
    next.reply = mergeText(existing.localReply ?? '', serverReply);
  } else if (event.phase === AGENT_STREAM_EVENT_PHASE.STATUS) {
    const status = String(event.streamStatus ?? '');
    if (status.startsWith('tool_')) {
      next.toolName = event.toolName ?? undefined;
      next.displayName = event.displayName ?? undefined;
      if (status === AGENT_STREAM_STATUS.TOOL_PENDING) {
        next.reply = '';
        next.serverReply = '';
        next.localReply = '';
      }
    } else if (status === AGENT_STREAM_STATUS.TOOL_FAILED) {
      next.errorMessage = event.errorMessage ?? undefined;
      next.finalized = true;
    } else if (status === AGENT_STREAM_STATUS.TOOL_CANCELLED) {
      next.finalized = true;
    }
  }

  store.states.set(conversationId, next);
  notify(conversationId);
}

function subscribe(listener: () => void) {
  store.listeners.add(listener);
  return () => {
    store.listeners.delete(listener);
  };
}

/** Read-only snapshot accessor (also used by tests). */
export function peekAgentStream(conversationId: number) {
  return currentState(conversationId);
}

/** Subscribes a chat panel to its conversation's ephemeral agent stream. */
export function useAgentStream(conversationId?: number) {
  const state = useSyncExternalStore(
    subscribe,
    () => (conversationId ? currentState(conversationId) : undefined),
    () => (conversationId ? currentState(conversationId) : undefined),
  );

  useEffect(() => {
    if (!conversationId) return undefined;
    if (
      state?.finalized &&
      (state.phase === AGENT_STREAM_PHASE.DONE ||
        state.phase === AGENT_STREAM_PHASE.CANCELLED)
    ) {
      const finishedPhase = state.phase;
      const timer = window.setTimeout(() => {
        const current = currentState(conversationId);
        if (current?.finalized && current.phase === finishedPhase) {
          store.states.delete(conversationId);
          notify(conversationId);
        }
      }, AGENT_STREAM_TIMING.FINISHED_PRUNE_MS);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [conversationId, state?.finalized, state?.phase, state?.startedAt]);

  useEffect(() => {
    if (!conversationId || !state || state.finalized) return undefined;
    const timer = window.setInterval(() => {
      const current = currentState(conversationId);
      if (!current || current.finalized) return;
      if (
        current.phase === AGENT_STREAM_PHASE.TOOL ||
        current.phase === AGENT_STREAM_PHASE.AWAITING
      ) {
        return;
      }
      const now = Date.now();
      const lastActivity = current.lastEventAt ?? current.startedAt;
      const stalled =
        now - lastActivity >= AGENT_STREAM_TIMING.STALL_RECOVER_MS;
      const expired =
        now - current.startedAt >= AGENT_STREAM_TIMING.HARD_TIMEOUT_MS;
      if (!stalled && !expired) return;
      finalizeAgentStream(conversationId);
    }, AGENT_STREAM_TIMING.WATCHDOG_TICK_MS);
    return () => window.clearInterval(timer);
  }, [conversationId, state?.finalized, state?.startedAt]);

  return state;
}

export function isAgentMessageEvent(
  event: AgentStreamEventPayload,
  conversationId?: number,
): boolean {
  if (!conversationId) return false;
  if (
    event.conversationId != null &&
    Number(event.conversationId) !== Number(conversationId)
  ) {
    return false;
  }
  return event.senderType === IM_SENDER_TYPE.AGENT;
}
