import { RUN_EVENT_HINT } from '@/constants/status';
import { TIMELINE_KIND } from '@/constants/timeline';
import {
  compareTimelineRows,
  rowKind,
  rowText,
  type TimelineRow,
} from '@/models/timeline';

export const RUNTIME_EVENT = {
  HEARTBEAT: 'heartbeat',
  BACKGROUND_JOB_UPDATED: 'background_job_updated',
  INPUT_MESSAGE_UPDATED: 'input_message_updated',
  CONTENT_TOKEN: 'content_token',
  REASONING_TOKEN: 'reasoning_token',
} as const;

export const RUNTIME_SUBTYPE = {
  SESSION_UPDATED: 'session_updated',
  COMPACTION_RUNNING: 'compaction_running',
  COMPACTION_OUTPUT: 'compaction_output',
  COMPACTION_COMPLETED: 'compaction_completed',
  COMPACTION_FAILED: 'compaction_failed',
} as const;

export const COMPACTION_STATE = {
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
} as const;

export type CompactionState =
  (typeof COMPACTION_STATE)[keyof typeof COMPACTION_STATE];

const COMPACTION_SUBTYPE_STATES: Record<string, CompactionState> = {
  [RUNTIME_SUBTYPE.COMPACTION_RUNNING]: COMPACTION_STATE.RUNNING,
  [RUNTIME_SUBTYPE.COMPACTION_COMPLETED]: COMPACTION_STATE.COMPLETED,
  [RUNTIME_SUBTYPE.COMPACTION_FAILED]: COMPACTION_STATE.FAILED,
};

export interface CompactionStreamEntry {
  seq: number;
  text: string;
  state: CompactionState;
}

export type CompactionStreamMap = Record<string, CompactionStreamEntry>;

export const REASONING_TYPE_LLM = 'llm';

export const STREAM_DELTA_KIND = {
  CONTENT: 'content',
  REASONING: 'reasoning',
  COMPACTION: 'compaction',
} as const;

export type StreamDeltaKind =
  (typeof STREAM_DELTA_KIND)[keyof typeof STREAM_DELTA_KIND];

export const STREAM_DELTA_FIELD = {
  REPLY: 'reply',
  THINKING: 'thinking',
} as const;

export type StreamDeltaField =
  (typeof STREAM_DELTA_FIELD)[keyof typeof STREAM_DELTA_FIELD];

export interface StreamingDelta {
  reply?: string;
  thinking?: string;
}

export type StreamingDeltaMap = Record<string, StreamingDelta>;

export interface StreamDelta {
  kind: StreamDeltaKind;
  field: StreamDeltaField;
  key: string;
  text: string;
}

export interface RuntimeStreamEnvelope {
  eventType?: string;
  type?: string;
  data?: Record<string, any>;
  [key: string]: any;
}

export function parseRuntimeEnvelope(
  raw: string,
  eventName: string,
): RuntimeStreamEnvelope {
  let parsed: RuntimeStreamEnvelope = {};
  try {
    const candidate = JSON.parse(raw);
    if (candidate && typeof candidate === 'object') parsed = candidate;
  } catch {
    parsed = {};
  }
  const data =
    parsed.data && typeof parsed.data === 'object'
      ? (parsed.data as Record<string, any>)
      : parsed;
  const eventType = String(parsed.eventType || parsed.type || eventName || '');
  return { ...parsed, eventType, data };
}

export function normalizeEventTokens(
  eventType: string,
  data: Record<string, any>,
): string {
  return `${eventType} ${data?.reasoningSubType || ''} ${data?.status || ''}`.toLowerCase();
}

export function isContentDeltaEvent(
  eventType: string,
  data: Record<string, any>,
): boolean {
  const normalized = normalizeEventTokens(eventType, data);
  return (
    normalized.includes(RUN_EVENT_HINT.CONTENT) &&
    !normalized.includes(RUN_EVENT_HINT.REASONING)
  );
}

export function isTerminalRunEvent(
  eventType: string,
  data: Record<string, any>,
): boolean {
  if (isCompactionEventData(data)) return false;
  const normalized = normalizeEventTokens(eventType, data);
  return (
    normalized.includes(RUN_EVENT_HINT.COMPLETED) ||
    normalized.includes(RUN_EVENT_HINT.FAILED) ||
    normalized.includes(RUN_EVENT_HINT.CANCELLED)
  );
}

export function extractContentDelta(data: Record<string, any>): string | null {
  const delta = data?.response ?? data?.delta ?? data?.content ?? data?.text;
  return typeof delta === 'string' && delta.length > 0 ? delta : null;
}

export function isSubAgentStreamData(
  data: Record<string, any> | null | undefined,
): boolean {
  return data?.subAgentRunId !== null && data?.subAgentRunId !== undefined;
}

export function isCompactionStreamData(
  data: Record<string, any> | null | undefined,
): boolean {
  if (!data) return false;
  if (
    String(data.reasoningSubType || '').toLowerCase() ===
    RUNTIME_SUBTYPE.COMPACTION_OUTPUT
  ) {
    return true;
  }
  return String(data.kind || '') === TIMELINE_KIND.COMPACTION;
}

export function compactionSubtype(
  data: Record<string, any> | null | undefined,
): string {
  return String(data?.reasoningSubType || '').toLowerCase();
}

export function compactionStatusState(
  data: Record<string, any> | null | undefined,
): CompactionState | null {
  return COMPACTION_SUBTYPE_STATES[compactionSubtype(data)] ?? null;
}

export function isCompactionEventData(
  data: Record<string, any> | null | undefined,
): boolean {
  return isCompactionStreamData(data) || compactionStatusState(data) !== null;
}

export function compactionSeq(
  data: Record<string, any> | null | undefined,
): number | null {
  if (data?.seq === null || data?.seq === undefined || data.seq === '') {
    return null;
  }
  const value = Number(data.seq);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function streamKeyForSeq(
  seq: number | string | null | undefined,
): string | undefined {
  if (seq === null || seq === undefined || seq === '') return undefined;
  const value = Number(seq);
  return Number.isFinite(value) ? `seq-${value}` : undefined;
}

export function parseStreamKey(key: string): number | null {
  if (!key.startsWith('seq-')) return null;
  const value = Number(key.slice(4));
  return Number.isFinite(value) ? value : null;
}

export function streamingKeyForData(
  data: Record<string, any> | null | undefined,
): string {
  return streamKeyForSeq(data?.seq) ?? 'live';
}

export function classifyStreamDelta(
  eventType: string,
  data: Record<string, any> | null | undefined,
): StreamDelta | null {
  if (!data) return null;
  if (isSubAgentStreamData(data)) return null;
  const text = extractContentDelta(data);
  if (!text) return null;
  const key = streamingKeyForData(data);
  if (isCompactionStreamData(data)) {
    if (compactionStatusState(data) !== null) return null;
    return {
      kind: STREAM_DELTA_KIND.COMPACTION,
      field: STREAM_DELTA_FIELD.REPLY,
      key,
      text,
    };
  }
  const normalized = normalizeEventTokens(eventType, data);
  if (normalized.includes(RUN_EVENT_HINT.REASONING)) {
    if (String(data.reasoningType || '').toLowerCase() !== REASONING_TYPE_LLM)
      return null;
    if (data.kind && data.kind !== TIMELINE_KIND.ASSISTANT) return null;
    return {
      kind: STREAM_DELTA_KIND.REASONING,
      field: STREAM_DELTA_FIELD.THINKING,
      key,
      text,
    };
  }
  if (normalized.includes(RUN_EVENT_HINT.CONTENT)) {
    if (data.kind && data.kind !== TIMELINE_KIND.ASSISTANT) return null;
    return {
      kind: STREAM_DELTA_KIND.CONTENT,
      field: STREAM_DELTA_FIELD.REPLY,
      key,
      text,
    };
  }
  return null;
}

export function appendStreamingDelta(
  state: StreamingDeltaMap,
  key: string,
  field: StreamDeltaField,
  delta: string,
): StreamingDeltaMap {
  if (!delta) return state;
  const current = state[key] ?? {};
  return {
    ...state,
    [key]: {
      ...current,
      [field]: `${current[field] ?? ''}${delta}`,
    },
  };
}

export function applyCompactionStatus(
  state: CompactionStreamMap,
  seq: number,
  nextState: CompactionState,
): CompactionStreamMap {
  const key = String(seq);
  const current = state[key];
  if (current && current.state === nextState) return state;
  return {
    ...state,
    [key]: {
      seq,
      text: current?.text ?? '',
      state: nextState,
    },
  };
}

export function appendCompactionStreamDelta(
  state: CompactionStreamMap,
  seq: number,
  delta: string,
): CompactionStreamMap {
  if (!delta) return state;
  const key = String(seq);
  const current = state[key] ?? {
    seq,
    text: '',
    state: COMPACTION_STATE.RUNNING,
  };
  return {
    ...state,
    [key]: {
      ...current,
      text: `${current.text}${delta}`,
    },
  };
}

/**
 * Overlay live compaction updates (status events + streamed summary tokens) onto
 * the persisted timeline rows. Once a terminal persisted row carries its
 * authoritative summary text, it wins over the local stream buffer.
 */
export function mergeCompactionStreamRows(
  rows: TimelineRow[],
  streams: CompactionStreamMap,
): TimelineRow[] {
  const entries = Object.values(streams);
  if (!entries.length) return rows;
  const bySeq = new Map<number, TimelineRow>();
  const unsequenced: TimelineRow[] = [];
  for (const row of rows) {
    const seq =
      row?.seq === null || row?.seq === undefined
        ? Number.NaN
        : Number(row.seq);
    if (Number.isFinite(seq)) bySeq.set(seq, row);
    else unsequenced.push(row);
  }
  let changed = false;
  for (const entry of entries) {
    const existing = bySeq.get(entry.seq);
    if (!existing) {
      bySeq.set(entry.seq, {
        seq: entry.seq,
        kind: TIMELINE_KIND.COMPACTION,
        state: entry.state,
        content: { state: entry.state, text: entry.text },
      });
      changed = true;
      continue;
    }
    const existingContent = existing.content || {};
    const existingText =
      typeof existingContent.text === 'string' ? existingContent.text : '';
    const existingState = String(
      existingContent.state ?? existing.state ?? '',
    ).toUpperCase();
    const authoritative =
      Boolean(existingText.trim()) &&
      (existingState === COMPACTION_STATE.COMPLETED ||
        existingState === COMPACTION_STATE.FAILED);
    const nextState = authoritative ? existingState : entry.state;
    const nextText = authoritative ? existingText : existingText || entry.text;
    if (
      rowKind(existing) === TIMELINE_KIND.COMPACTION &&
      existingContent.text === nextText &&
      String(existingContent.state ?? existing.state ?? '').toUpperCase() ===
        nextState
    ) {
      continue;
    }
    bySeq.set(entry.seq, {
      ...existing,
      kind: TIMELINE_KIND.COMPACTION,
      state: nextState,
      content: {
        ...existingContent,
        state: nextState,
        text: nextText,
      },
    });
    changed = true;
  }
  if (!changed) return rows;
  return [...bySeq.values(), ...unsequenced].sort(compareTimelineRows);
}

export function pruneCompactionStreams(
  streams: CompactionStreamMap,
  rows: TimelineRow[] | null | undefined,
): CompactionStreamMap {
  const keys = Object.keys(streams);
  if (!keys.length) return streams;
  const bySeq = new Map<number, TimelineRow>();
  for (const row of rows ?? []) {
    if (rowKind(row) !== TIMELINE_KIND.COMPACTION) continue;
    if (row?.seq === null || row?.seq === undefined) continue;
    const seq = Number(row.seq);
    if (Number.isFinite(seq)) bySeq.set(seq, row);
  }
  let changed = false;
  const next: CompactionStreamMap = {};
  for (const key of keys) {
    const entry = streams[key];
    const row = bySeq.get(entry.seq);
    if (row) {
      const state = String(row.content?.state ?? row.state ?? '').toUpperCase();
      const text =
        typeof row.content?.text === 'string' ? row.content.text.trim() : '';
      if (
        text &&
        (state === COMPACTION_STATE.COMPLETED ||
          state === COMPACTION_STATE.FAILED)
      ) {
        changed = true;
        continue;
      }
    }
    next[key] = entry;
  }
  return changed ? next : streams;
}

export function pruneStreamingDeltas(
  state: StreamingDeltaMap,
  rows: TimelineRow[] | null | undefined,
): StreamingDeltaMap {
  const keys = Object.keys(state);
  if (!keys.length) return state;
  const rowsBySeq = new Map<number, TimelineRow>();
  for (const row of rows ?? []) {
    if (row?.seq === null || row?.seq === undefined) continue;
    const seq = Number(row.seq);
    if (Number.isFinite(seq)) rowsBySeq.set(seq, row);
  }
  let changed = false;
  const next: StreamingDeltaMap = {};
  for (const key of keys) {
    const seq = parseStreamKey(key);
    const row = seq != null ? rowsBySeq.get(seq) : undefined;
    if (
      row &&
      rowKind(row) === TIMELINE_KIND.ASSISTANT &&
      rowText(row).trim()
    ) {
      changed = true;
      continue;
    }
    next[key] = state[key];
  }
  return changed ? next : state;
}
