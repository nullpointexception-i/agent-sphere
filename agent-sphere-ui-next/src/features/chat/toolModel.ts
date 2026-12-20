import {
  ACTIVE_TOOL_STATES,
  TODO_ITEM_STATUS,
  TODO_PRIORITY_ORDER,
  TODO_WRITE_TOOL_NAME,
  TOOL_CALL_REASON_KEY,
  WAIT_TOOL_CANCELLED_STATES,
  WAIT_TOOL_COMPLETED_STATES,
  WAIT_TOOL_DISPLAY_NAMES,
  WAIT_TOOL_FAILED_STATES,
  WAIT_TOOL_NAME,
} from './constants';

export type ToolTone = 'green' | 'red' | 'blue' | 'amber' | 'default';

export type WaitPhase = 'waiting' | 'completed' | 'failed' | 'cancelled';

export interface WaitView {
  waitMs: number | null;
  elapsedMs: number | null;
  startedAtMs: number | null;
  resumedAtMs: number | null;
  resumedAtRaw: string | null;
  error: string | null;
}

export function stateTone(state: string): ToolTone {
  const normalized = state.toUpperCase();
  if (
    ['SUCCEEDED', 'COMPLETED', 'SUCCESS', 'ANSWERED', 'RESUMED'].includes(
      normalized,
    )
  ) {
    return 'green';
  }
  if (['FAILED', 'ERROR', 'TIMEOUT'].includes(normalized)) return 'red';
  if (['RUNNING', 'IN_PROGRESS'].includes(normalized)) return 'blue';
  if (['PENDING', 'WAITING', 'AWAITING_USER'].includes(normalized)) {
    return 'amber';
  }
  return 'default';
}

export function isActiveToolState(state?: string | null): boolean {
  return ACTIVE_TOOL_STATES.has(String(state || '').toUpperCase());
}

export function parseMaybeJson(raw: unknown): unknown {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '{}' || trimmed === '[]' || trimmed === 'null') {
    return null;
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return trimmed;
  }
}

export function prettyRaw(raw: unknown): string {
  const parsed = parseMaybeJson(raw);
  if (parsed === null) return '';
  if (typeof parsed === 'string') return parsed;
  try {
    return JSON.stringify(parsed, null, 2);
  } catch {
    return String(parsed);
  }
}

function normalizeReason(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim();
}

/**
 * Tool call reason supplied by the runtime: prefer the backend-normalized
 * content.meta.reason and fall back to the legacy args._reason field.
 */
export function toolCallReason(
  content: Record<string, any> | null | undefined,
): string {
  if (!content) return '';
  const meta = content.meta;
  if (meta && typeof meta === 'object' && !Array.isArray(meta)) {
    const reason = normalizeReason(meta.reason);
    if (reason) return reason;
  }
  const args = parseMaybeJson(content.args);
  if (args && typeof args === 'object' && !Array.isArray(args)) {
    return normalizeReason(
      (args as Record<string, unknown>)[TOOL_CALL_REASON_KEY],
    );
  }
  return '';
}

export function extractSummary(
  content: Record<string, any>,
  body: string,
): string {
  const explicit = body?.trim();
  if (explicit) return explicit;
  const artifact = parseMaybeJson(content.artifact);
  const candidates = [
    'summary',
    'message',
    'text',
    'content',
    'result',
    'output',
    'preview',
    'answer',
    'error',
  ];
  if (artifact && typeof artifact === 'object' && !Array.isArray(artifact)) {
    for (const key of candidates) {
      const value = (artifact as Record<string, unknown>)[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  }
  if (typeof artifact === 'string') return artifact;
  const args = parseMaybeJson(content.args);
  if (args && typeof args === 'object' && !Array.isArray(args)) {
    for (const key of [
      'query',
      'url',
      'command',
      'prompt',
      'path',
      'title',
      'name',
    ]) {
      const value = (args as Record<string, unknown>)[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
  }
  return '';
}

export interface TodoItemView {
  content: string;
  status: string;
  priority?: string;
  skillId?: number | null;
  stepId?: string | null;
}

export interface TodoView {
  items: TodoItemView[];
  done: number;
  total: number;
}

function todoSource(
  payload: unknown,
): { list: unknown[]; count?: number } | null {
  if (Array.isArray(payload)) return { list: payload };
  if (!payload || typeof payload !== 'object') return null;
  const record = payload as Record<string, any>;
  const source = record.todos ?? record.items;
  if (Array.isArray(source)) {
    return {
      list: source,
      count: typeof record._count === 'number' ? record._count : undefined,
    };
  }
  if (source && typeof source === 'object') {
    const nested = source as Record<string, any>;
    if (Array.isArray(nested.items)) {
      return {
        list: nested.items,
        count: typeof nested._count === 'number' ? nested._count : undefined,
      };
    }
  }
  return null;
}

export function isTodoToolContent(
  content: Record<string, any> | null | undefined,
): boolean {
  if (!content) return false;
  if (content.toolName === TODO_WRITE_TOOL_NAME) return true;
  return [
    content.toolName,
    content.displayName,
    content.displayNameEn,
    content.name,
  ]
    .filter((value): value is string => typeof value === 'string')
    .some((value) => /todo/i.test(value));
}

export function extractTodoView(
  content: Record<string, any> | null | undefined,
): TodoView | null {
  if (!content) return null;
  const args = parseMaybeJson(content.args);
  const artifact = parseMaybeJson(content.artifact);
  const source = todoSource(args) ?? todoSource(artifact);
  if (!source && !isTodoToolContent(content)) return null;
  const rawList = source?.list ?? [];
  const items = rawList.map((raw) => {
    const record =
      raw && typeof raw === 'object' ? (raw as Record<string, any>) : null;
    const text =
      record && typeof record.content === 'string'
        ? record.content
        : typeof raw === 'string'
          ? raw
          : '';
    const rawStatus =
      record && typeof record.status === 'string'
        ? record.status.toLowerCase()
        : TODO_ITEM_STATUS.PENDING;
    const status = [
      TODO_ITEM_STATUS.COMPLETED,
      TODO_ITEM_STATUS.IN_PROGRESS,
      TODO_ITEM_STATUS.PENDING,
      TODO_ITEM_STATUS.CANCELLED,
    ].includes(rawStatus as any)
      ? rawStatus
      : TODO_ITEM_STATUS.PENDING;
    const priority =
      record && typeof record.priority === 'string'
        ? record.priority.toLowerCase()
        : undefined;
    return {
      content: text,
      status,
      priority,
      skillId: toFiniteNumber(record?.skillId),
      stepId:
        typeof record?.stepId === 'string' && record.stepId.trim()
          ? record.stepId.trim()
          : null,
    } satisfies TodoItemView;
  });
  const sorted = [...items].sort(
    (a, b) =>
      (TODO_PRIORITY_ORDER[a.priority ?? ''] ?? 99) -
      (TODO_PRIORITY_ORDER[b.priority ?? ''] ?? 99),
  );
  const done = sorted.filter(
    (item) => item.status === TODO_ITEM_STATUS.COMPLETED,
  ).length;
  const total = Math.max(source?.count ?? 0, sorted.length);
  return { items: sorted, done, total };
}

export function formatDuration(ms?: number | null): string {
  if (ms == null || Number.isNaN(ms) || ms < 0) return '';
  if (ms < 1000) return '<1s';
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  return seconds ? `${minutes}m${seconds}s` : `${minutes}m`;
}

export function isWaitToolContent(
  content: Record<string, any> | null | undefined,
): boolean {
  if (!content) return false;
  if (content.toolName === WAIT_TOOL_NAME) return true;
  for (const field of [content.displayName, content.displayNameEn]) {
    if (
      typeof field === 'string' &&
      WAIT_TOOL_DISPLAY_NAMES.has(field.trim().toLowerCase())
    ) {
      return true;
    }
  }
  return false;
}

export function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function parseWaitView(content: Record<string, any> | null | undefined) {
  const source = content || {};
  const meta = source.meta ?? {};
  const args = parseMaybeJson(source.args);
  const artifact = parseMaybeJson(source.artifact);
  const argsRecord =
    args && typeof args === 'object' && !Array.isArray(args)
      ? (args as Record<string, any>)
      : {};
  const artifactRecord =
    artifact && typeof artifact === 'object' && !Array.isArray(artifact)
      ? (artifact as Record<string, any>)
      : {};
  const metaRecord =
    meta && typeof meta === 'object' && !Array.isArray(meta)
      ? (meta as Record<string, any>)
      : {};
  return {
    waitMs: toFiniteNumber(metaRecord.waitMs) ?? toFiniteNumber(argsRecord.ms),
    elapsedMs:
      toFiniteNumber(metaRecord.elapsedMs) ??
      toFiniteNumber(artifactRecord.elapsed_ms) ??
      toFiniteNumber(metaRecord.durationMs) ??
      toFiniteNumber(argsRecord.ms),
    startedAtMs: toFiniteNumber(metaRecord.startedAtMs),
    resumedAtMs:
      toFiniteNumber(metaRecord.resumedAtMs) ??
      toFiniteNumber(artifactRecord.resumed_at_ms),
    resumedAtRaw:
      typeof metaRecord.resumedAt === 'string'
        ? metaRecord.resumedAt
        : typeof artifactRecord.resumed_at === 'string'
          ? artifactRecord.resumed_at
          : null,
    error: typeof metaRecord.error === 'string' ? metaRecord.error : null,
  } satisfies WaitView;
}

export function waitPhase(state?: string | null): WaitPhase {
  const normalized = String(state || '').toUpperCase();
  if (WAIT_TOOL_FAILED_STATES.has(normalized)) return 'failed';
  if (WAIT_TOOL_CANCELLED_STATES.has(normalized)) return 'cancelled';
  if (WAIT_TOOL_COMPLETED_STATES.has(normalized)) return 'completed';
  return 'waiting';
}

export function formatWaitDuration(ms?: number | null): string | null {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return null;
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest === 0 ? `${minutes}m` : `${minutes}m${rest}s`;
}

export function formatWaitClock(
  value: string | null,
  epochMs: number | null,
  locale?: string,
): string | null {
  const date =
    epochMs != null
      ? new Date(epochMs)
      : value
        ? new Date(value.replace(' ', 'T'))
        : null;
  if (!date || Number.isNaN(date.getTime())) return null;
  return date.toLocaleTimeString(locale || undefined, { hour12: false });
}
