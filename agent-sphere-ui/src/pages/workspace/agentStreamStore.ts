import { useEffect, useSyncExternalStore } from 'react';
import { TIMELINE_STATE } from '@/constants/timeline';
import type { ImStreamPayload } from '@/hooks/useReconnectingSse';

/** UI phases of the workspace streaming bubble. */
export const AGENT_STREAM_PHASE = {
  WAITING: 'waiting',
  THINKING: 'thinking',
  TOOL: 'tool',
  REPLY: 'reply',
  AWAITING: 'awaiting',
  DONE: 'done',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
} as const;

export type AgentStreamPhase =
  (typeof AGENT_STREAM_PHASE)[keyof typeof AGENT_STREAM_PHASE];

/** Phase field of a raw `agent_stream` SSE event. */
export const STREAM_EVENT_PHASE = {
  THINKING: 'thinking',
  REPLY: 'reply',
  STATUS: 'status',
} as const;

export interface AgentStreamState {
  conversationId: number;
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
  /** Wall clock of the last applied stream fragment; drives the stall watchdog. */
  lastEventAt?: number;
  lastStreamSeq: number;
  finalized: boolean;
  finalSeq?: number;
  /**
   * Optimistic text pushed straight from the desktop driver over IPC. The
   * backend relays the same fragments over SSE into the server fields below.
   */
  localReply?: string;
  localThinking?: string;
  /** Authoritative text received on the IM `agent_stream` SSE stream. */
  serverReply?: string;
  serverThinking?: string;
}

interface Store {
  states: Map<number, AgentStreamState>;
  versions: Map<number, number>;
  listeners: Set<() => void>;
}

/**
 * SSE fragments may be silently lost when the client reconnects (focus /
 * visibilitychange aborts the stream; the server never replays). A run that has
 * produced nothing for this long is finalized into the authoritative-message
 * recovery path. Thinking gaps shorter than this are normal model latency.
 */
const STREAM_STALL_RECOVER_MS = 30_000;
/** Absolute ceiling: a stream this old without finalizing is abandoned. */
const STREAM_HARD_TIMEOUT_MS = 5 * 60_000;
/** How often the watchdog re-checks commodity stalls. */
const STREAM_WATCHDOG_TICK_MS = 2_000;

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

/** One optimistic fragment received from the desktop driver over IPC. */
export interface LocalStreamChunk {
  taskId: number;
  agentId?: number;
  phase: 'reply' | 'thinking';
  delta: string;
}

/**
 * Both channels append the same fragments. The server copy can lag behind the
 * local one (200ms upload batch) or resume mid-run after an SSE reconnect, so
 * the longer text is shown: it never rewinds, and the authoritative message
 * still replaces the bubble at the end.
 */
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

/**
 * Marks the stream as superseded by the authoritative agent message. The bubble
 * stays visible (phase=done) until the caller clears it after merging messages.
 */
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

function phaseFromEvent(state: AgentStreamState, event: ImStreamPayload) {
  const status = event.streamStatus;
  if (status === TIMELINE_STATE.TOOL_FAILED) return AGENT_STREAM_PHASE.FAILED;
  if (status === TIMELINE_STATE.TOOL_CANCELLED)
    return AGENT_STREAM_PHASE.CANCELLED;
  if (status === TIMELINE_STATE.TOOL_COMPLETED) return AGENT_STREAM_PHASE.DONE;
  // Router parked on a clarification/approval: keep the bubble as "waiting for
  // the user"; the resumed run re-emits STARTED and later phases take over.
  if (status === TIMELINE_STATE.TOOL_AWAITING_USER)
    return AGENT_STREAM_PHASE.AWAITING;
  if (event.phase === STREAM_EVENT_PHASE.THINKING)
    return AGENT_STREAM_PHASE.THINKING;
  if (event.phase === STREAM_EVENT_PHASE.REPLY) return AGENT_STREAM_PHASE.REPLY;
  if (
    event.phase === STREAM_EVENT_PHASE.STATUS &&
    String(status ?? '').startsWith('tool_')
  ) {
    return AGENT_STREAM_PHASE.TOOL;
  }
  return state.phase;
}

/** Consumes one `agent_stream` SSE payload for its conversation. */
export function applyAgentStreamEvent(event: ImStreamPayload) {
  const conversationId = event.conversationId;
  if (!conversationId) return;
  const existing = currentState(conversationId);
  if (!existing) return;
  if (existing.finalized && event.runId && event.runId === existing.runId) {
    return;
  }
  if (event.runId && existing.runId && event.runId !== existing.runId) {
    // A newer run replaced the current one: restart the bubble.
    store.states.set(conversationId, {
      ...beginState(conversationId),
      runId: event.runId,
    });
    notify(conversationId);
    return;
  }

  const seq = event.streamSeq ?? 0;
  const streamSeq =
    event.phase === STREAM_EVENT_PHASE.STATUS ? existing.lastStreamSeq : seq;
  if (event.phase !== 'status' && seq && seq <= existing.lastStreamSeq) {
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

  if (event.phase === STREAM_EVENT_PHASE.THINKING) {
    const serverThinking =
      (existing.serverThinking ?? '') + (event.delta ?? '');
    next.serverThinking = serverThinking;
    next.thinking = mergeText(existing.localThinking ?? '', serverThinking);
  } else if (event.phase === STREAM_EVENT_PHASE.REPLY) {
    const serverReply = (existing.serverReply ?? '') + (event.delta ?? '');
    next.serverReply = serverReply;
    next.reply = mergeText(existing.localReply ?? '', serverReply);
  } else if (event.phase === STREAM_EVENT_PHASE.STATUS) {
    const status = String(event.streamStatus ?? '');
    if (status.startsWith('tool_')) {
      next.toolName = event.toolName ?? undefined;
      next.displayName = event.displayName ?? undefined;
      if (status === TIMELINE_STATE.TOOL_PENDING) {
        // Tool turn started: the reply draft restarts after the tool completes.
        next.reply = '';
        next.serverReply = '';
        next.localReply = '';
      }
    } else if (status === TIMELINE_STATE.TOOL_FAILED) {
      next.errorMessage = event.errorMessage ?? undefined;
      next.finalized = true;
    } else if (status === TIMELINE_STATE.TOOL_CANCELLED) {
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
export function useAgentStream(conversationId: number) {
  const state = useSyncExternalStore(
    subscribe,
    () => currentState(conversationId),
    () => currentState(conversationId),
  );

  useEffect(() => {
    // Prune finalized streams once the authoritative message has been merged.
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
      }, 600);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [conversationId, state?.finalized, state?.phase, state?.startedAt]);

  useEffect(() => {
    // Stall watchdog: SSE is lossy (reconnects on focus/visibility abort the
    // connection mid-stream and the server never replays), so a stream that
    // stops emitting fragments for too long is finalized here. Finalizing
    // routes the bubble into the authoritative-message recovery path, which
    // refetches what the SSE gap swallowed. Deliberately skipped for phases
    // that legitimately park for minutes (tool dispatch, awaiting user).
    if (!state || state.finalized) return undefined;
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
      const stalled = now - lastActivity >= STREAM_STALL_RECOVER_MS;
      const expired = now - current.startedAt >= STREAM_HARD_TIMEOUT_MS;
      if (!stalled && !expired) {
        return;
      }
      finalizeAgentStream(conversationId);
    }, STREAM_WATCHDOG_TICK_MS);
    return () => window.clearInterval(timer);
  }, [conversationId, state?.finalized, state?.startedAt]);

  return state;
}
