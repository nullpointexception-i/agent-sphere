import type { TagTone } from '@/components/ui/TagPill';
import { ROUTES } from '@/constants/routes';
import type {
  TaskAutomationVO,
  TaskExecutionLogVO,
  TaskVO,
  UpdateTaskAutomationDTO,
} from '@/services/agentSphere/tasks';
import { parsePositiveInt } from '@/utils/number';
import {
  INSTANCE_DETAIL_VIEW_PARAM,
  TASK_AUTOMATION_FIELD_LIMITS,
  TASK_AUTOMATION_LIMITS,
  TASK_AUTOMATION_LOG_STATUS_FALLBACK_LABEL_KEY,
  TASK_AUTOMATION_LOG_STATUS_FALLBACK_TONE,
  TASK_AUTOMATION_LOG_STATUS_LABEL_KEYS,
  TASK_AUTOMATION_LOG_STATUS_TONE,
  TASK_AUTOMATION_STATUS,
  TASK_AUTOMATION_STATUS_FALLBACK_LABEL_KEY,
  TASK_AUTOMATION_STATUS_FALLBACK_TONE,
  TASK_AUTOMATION_STATUS_LABEL_KEYS,
  TASK_AUTOMATION_STATUS_TONE,
  TASK_CENTER_TAB,
  TASK_DURATION_UNITS,
  TASK_EXECUTION_LOG_STATUS_FALLBACK_LABEL_KEY,
  TASK_EXECUTION_LOG_STATUS_FALLBACK_TONE,
  TASK_EXECUTION_LOG_STATUS_LABEL_KEYS,
  TASK_EXECUTION_LOG_STATUS_TONE,
  TASK_LOG_TYPE,
  TASK_QUERY_PARAM,
  TASK_STATUS,
  TASK_STATUS_FALLBACK_LABEL_KEY,
  TASK_STATUS_FALLBACK_TONE,
  TASK_STATUS_LABEL_KEYS,
  TASK_STATUS_TONE,
  type TaskCenterTab,
} from './constants';

export interface TaskCenterQuery {
  tab: TaskCenterTab;
  instanceId?: number;
  sessionId?: number;
  id?: number;
  taskId?: number;
}

export interface TaskCenterQueryInput {
  tab?: TaskCenterTab;
  instanceId?: number;
  sessionId?: number;
  id?: number | string;
  taskId?: number;
}

export interface AutomationEditorPayloadInput {
  name?: string | null;
  prompt?: string | null;
  cron?: string | null;
  timezone?: string | null;
  maxRuns?: number | string | null;
  endAt?: unknown;
}

export function normalizeStatus(status?: string | null): string {
  return String(status ?? '')
    .trim()
    .toUpperCase();
}

export function taskStatusLabelKey(status?: string | null): string {
  return (
    TASK_STATUS_LABEL_KEYS[normalizeStatus(status)] ??
    TASK_STATUS_FALLBACK_LABEL_KEY
  );
}

export function taskStatusTone(status?: string | null): TagTone {
  return TASK_STATUS_TONE[normalizeStatus(status)] ?? TASK_STATUS_FALLBACK_TONE;
}

export function automationStatusLabelKey(status?: string | null): string {
  return (
    TASK_AUTOMATION_STATUS_LABEL_KEYS[normalizeStatus(status)] ??
    TASK_AUTOMATION_STATUS_FALLBACK_LABEL_KEY
  );
}

export function automationStatusTone(status?: string | null): TagTone {
  return (
    TASK_AUTOMATION_STATUS_TONE[normalizeStatus(status)] ??
    TASK_AUTOMATION_STATUS_FALLBACK_TONE
  );
}

export function automationLogStatusLabelKey(status?: string | null): string {
  return (
    TASK_AUTOMATION_LOG_STATUS_LABEL_KEYS[normalizeStatus(status)] ??
    TASK_AUTOMATION_LOG_STATUS_FALLBACK_LABEL_KEY
  );
}

export function automationLogStatusTone(status?: string | null): TagTone {
  return (
    TASK_AUTOMATION_LOG_STATUS_TONE[normalizeStatus(status)] ??
    TASK_AUTOMATION_LOG_STATUS_FALLBACK_TONE
  );
}

export function isTaskStopEligible(status?: string | null): boolean {
  const normalized = normalizeStatus(status);
  return (
    normalized === TASK_STATUS.QUEUED || normalized === TASK_STATUS.RUNNING
  );
}

export function isTaskActive(status?: string | null): boolean {
  return isTaskStopEligible(status);
}

export function canEditAutomation(status?: string | null): boolean {
  const normalized = normalizeStatus(status);
  return (
    normalized === TASK_AUTOMATION_STATUS.ACTIVE ||
    normalized === TASK_AUTOMATION_STATUS.PAUSED
  );
}

export function canPauseAutomation(status?: string | null): boolean {
  return normalizeStatus(status) === TASK_AUTOMATION_STATUS.ACTIVE;
}

export function canResumeAutomation(status?: string | null): boolean {
  return normalizeStatus(status) === TASK_AUTOMATION_STATUS.PAUSED;
}

export function canCancelAutomation(status?: string | null): boolean {
  return (
    canPauseAutomation(status) ||
    normalizeStatus(status) === TASK_AUTOMATION_STATUS.PAUSED
  );
}

export function parseTaskCenterQuery(search?: string | null): TaskCenterQuery {
  const params = new URLSearchParams(search || '');
  const rawTab = String(params.get(TASK_QUERY_PARAM.TAB) || '')
    .trim()
    .toLowerCase();
  const id = parsePositiveInt(params.get(TASK_QUERY_PARAM.ID));
  let tab: TaskCenterTab = TASK_CENTER_TAB.SINGLE;
  if (rawTab === TASK_CENTER_TAB.PERIODIC) {
    tab = TASK_CENTER_TAB.PERIODIC;
  } else if (rawTab === TASK_CENTER_TAB.SINGLE) {
    tab = TASK_CENTER_TAB.SINGLE;
  } else if (id !== undefined) {
    tab = TASK_CENTER_TAB.PERIODIC;
  }
  return {
    tab,
    instanceId: parsePositiveInt(params.get(TASK_QUERY_PARAM.INSTANCE_ID)),
    sessionId: parsePositiveInt(params.get(TASK_QUERY_PARAM.SESSION_ID)),
    id,
    taskId: parsePositiveInt(params.get(TASK_QUERY_PARAM.TASK_ID)),
  };
}

function appendPositiveNumber(
  params: URLSearchParams,
  key: string,
  value?: number,
): void {
  if (value == null || !Number.isFinite(value)) return;
  const normalized = Math.trunc(value);
  if (normalized > 0) params.set(key, String(normalized));
}

export function buildTaskCenterSearch(query: TaskCenterQueryInput): string {
  const params = new URLSearchParams();
  if (query.tab === TASK_CENTER_TAB.PERIODIC) {
    params.set(TASK_QUERY_PARAM.TAB, TASK_CENTER_TAB.PERIODIC);
  } else if (query.tab === TASK_CENTER_TAB.SINGLE) {
    params.set(TASK_QUERY_PARAM.TAB, TASK_CENTER_TAB.SINGLE);
  }
  appendPositiveNumber(params, TASK_QUERY_PARAM.INSTANCE_ID, query.instanceId);
  appendPositiveNumber(params, TASK_QUERY_PARAM.SESSION_ID, query.sessionId);
  if (query.id != null) {
    const idText = String(query.id).trim();
    if (idText) params.set(TASK_QUERY_PARAM.ID, idText);
  }
  appendPositiveNumber(params, TASK_QUERY_PARAM.TASK_ID, query.taskId);
  return params.toString();
}

export function buildTaskCenterUrl(query: TaskCenterQueryInput): string {
  const search = buildTaskCenterSearch(query);
  return search ? `${ROUTES.TASKS}?${search}` : ROUTES.TASKS;
}

export function buildInstanceDetailUrl(instanceId: number): string {
  return `${ROUTES.INSTANCES}?${INSTANCE_DETAIL_VIEW_PARAM}=${encodeURIComponent(
    String(instanceId),
  )}`;
}

function padNumber(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatTaskDateTime(value?: string | null): string {
  if (value === null || value === undefined) return '-';
  const trimmed = String(value).trim();
  if (!trimmed) return '-';
  const normalized = trimmed.replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(normalized)) {
    return normalized.slice(0, 19);
  }
  return normalized;
}

export function formatAutomationFireTime(value: unknown): string {
  if (typeof value === 'string') {
    if (!value.trim()) return '';
    return formatTaskDateTime(value);
  }
  if (!Array.isArray(value) || value.length < 5) return '';
  const parts = value.map((item) => Number(item));
  if (!parts.slice(0, 5).every((item) => Number.isFinite(item))) return '';
  const [year, month, day, hour, minute, second] = parts;
  const base = `${year}-${padNumber(month)}-${padNumber(day)} ${padNumber(
    hour,
  )}:${padNumber(minute)}`;
  return second != null && Number.isFinite(second)
    ? `${base}:${padNumber(second)}`
    : base;
}

export function normalizeFireTimes(times?: unknown[] | null): string[] {
  if (!Array.isArray(times)) return [];
  return times.map(formatAutomationFireTime).filter(Boolean);
}

export function normalizeDateTimeInput(value?: unknown): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) {
    const raw = formatAutomationFireTime(value);
    if (!raw) return '';
    return raw.replace(' ', 'T');
  }
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}$/.test(trimmed)) {
    return `${trimmed.replace(' ', 'T')}:00`;
  }
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(trimmed)) {
    return trimmed.replace(' ', 'T').slice(0, 19);
  }
  return trimmed;
}

export function formatDurationMs(durationMs?: number | null): string {
  if (
    durationMs === null ||
    durationMs === undefined ||
    !Number.isFinite(durationMs) ||
    durationMs < 0
  ) {
    return '-';
  }
  const ms = Math.round(durationMs);
  if (ms < TASK_DURATION_UNITS.MS_PER_SECOND) {
    return `${ms}ms`;
  }
  const totalSeconds = ms / TASK_DURATION_UNITS.MS_PER_SECOND;
  if (totalSeconds < TASK_DURATION_UNITS.SECONDS_PER_MINUTE) {
    const rounded = Math.round(totalSeconds * 10) / 10;
    return `${Number.isInteger(rounded) ? rounded : rounded.toFixed(1)}s`;
  }
  const totalWholeSeconds = Math.floor(totalSeconds);
  const totalMinutes = Math.floor(
    totalWholeSeconds / TASK_DURATION_UNITS.SECONDS_PER_MINUTE,
  );
  const seconds = totalWholeSeconds % TASK_DURATION_UNITS.SECONDS_PER_MINUTE;
  if (totalMinutes < TASK_DURATION_UNITS.MINUTES_PER_HOUR) {
    return seconds ? `${totalMinutes}m ${seconds}s` : `${totalMinutes}m`;
  }
  const totalHours = Math.floor(
    totalMinutes / TASK_DURATION_UNITS.MINUTES_PER_HOUR,
  );
  const minutes = totalMinutes % TASK_DURATION_UNITS.MINUTES_PER_HOUR;
  if (totalHours < TASK_DURATION_UNITS.HOURS_PER_DAY) {
    return minutes ? `${totalHours}h ${minutes}m` : `${totalHours}h`;
  }
  const days = Math.floor(totalHours / TASK_DURATION_UNITS.HOURS_PER_DAY);
  const hours = totalHours % TASK_DURATION_UNITS.HOURS_PER_DAY;
  return hours ? `${days}d ${hours}h` : `${days}d`;
}

function parseDateTimeMs(value?: string | null): number | null {
  if (!value) return null;
  const normalized = normalizeDateTimeInput(value);
  if (!normalized) return null;
  const timestamp = Date.parse(normalized);
  return Number.isNaN(timestamp) ? null : timestamp;
}

export function computeTaskDurationMs(
  createdAt?: string | null,
  updatedAt?: string | null,
): number | null {
  const start = parseDateTimeMs(createdAt);
  const end = parseDateTimeMs(updatedAt);
  if (start === null || end === null || end < start) return null;
  return end - start;
}

export function formatTaskDuration(
  createdAt?: string | null,
  updatedAt?: string | null,
): string {
  return formatDurationMs(computeTaskDurationMs(createdAt, updatedAt));
}

export function parseTaskJson(value?: string | null): unknown {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

export function prettyTaskJson(value: unknown): string {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function truncateText(
  text: string,
  maxLength: number = TASK_AUTOMATION_LIMITS.CARD_SUMMARY_MAX_LENGTH,
): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, Math.max(0, maxLength - 1))}…`;
}

export function summarizeTaskResult(task: TaskVO): string {
  const remark = String(task.remark || '').trim();
  if (remark) return truncateText(remark);
  const resultRaw = String(task.resultJson || '').trim();
  if (!resultRaw) return '';
  const parsed = parseTaskJson(resultRaw);
  if (typeof parsed === 'string') return truncateText(parsed);
  if (parsed === null) return '';
  return truncateText(prettyTaskJson(parsed));
}

export function taskLogTypeLabelKey(logType?: string | null): string {
  const normalized = normalizeStatus(logType);
  if (normalized === TASK_LOG_TYPE.LLM) return 'tasks.logs.type.llm';
  if (normalized === TASK_LOG_TYPE.TOOL) return 'tasks.logs.type.tool';
  return 'tasks.logs.type.unknown';
}

export function taskExecutionLogStatusLabelKey(status?: string | null): string {
  return (
    TASK_EXECUTION_LOG_STATUS_LABEL_KEYS[normalizeStatus(status)] ??
    TASK_EXECUTION_LOG_STATUS_FALLBACK_LABEL_KEY
  );
}

export function taskExecutionLogStatusTone(status?: string | null): TagTone {
  return (
    TASK_EXECUTION_LOG_STATUS_TONE[normalizeStatus(status)] ??
    TASK_EXECUTION_LOG_STATUS_FALLBACK_TONE
  );
}

export function isToolExecutionLog(log: TaskExecutionLogVO): boolean {
  return normalizeStatus(log.logType) === TASK_LOG_TYPE.TOOL;
}

export function buildAutomationUpdatePayload(
  input: AutomationEditorPayloadInput,
): UpdateTaskAutomationDTO {
  const payload: UpdateTaskAutomationDTO = {};
  const name = String(input.name ?? '').trim();
  if (name) payload.name = name;
  const prompt = String(input.prompt ?? '').trim();
  if (prompt) payload.prompt = prompt;
  const cron = String(input.cron ?? '').trim();
  if (cron) payload.cron = cron;
  const timezone = String(input.timezone ?? '').trim();
  if (timezone) payload.timezone = timezone;

  const rawMaxRuns = input.maxRuns;
  const maxRunsText =
    rawMaxRuns === null || rawMaxRuns === undefined
      ? ''
      : String(rawMaxRuns).trim();
  if (!maxRunsText) {
    payload.clearMaxRuns = true;
  } else {
    const maxRuns = Number(maxRunsText);
    if (Number.isFinite(maxRuns) && maxRuns >= 1) {
      payload.maxRuns = Math.trunc(maxRuns);
    } else {
      payload.clearMaxRuns = true;
    }
  }

  const endAt = normalizeDateTimeInput(input.endAt);
  if (endAt) {
    payload.endAt = endAt;
  } else {
    payload.clearEndAt = true;
  }
  return payload;
}

export interface AutomationEditorValues {
  name: string;
  prompt: string;
  cron: string;
  timezone: string;
  maxRuns: number | null;
  endAt: string | null;
}

export function automationToEditorValues(
  automation?: TaskAutomationVO | null,
): AutomationEditorValues {
  return {
    name: automation?.name ?? '',
    prompt: automation?.prompt ?? '',
    cron: automation?.cron ?? '',
    timezone: automation?.timezone || TASK_AUTOMATION_LIMITS.DEFAULT_TIMEZONE,
    maxRuns: automation?.maxRuns ?? null,
    endAt: normalizeDateTimeInput(automation?.endAt) || null,
  };
}

export function clampAutomationText(
  field: keyof typeof TASK_AUTOMATION_FIELD_LIMITS,
  value?: string | null,
): string {
  const limit = TASK_AUTOMATION_FIELD_LIMITS[field];
  return String(value ?? '').slice(0, limit);
}
