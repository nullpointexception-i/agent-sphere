import { parseMaybeJson } from '@/features/chat/toolModel';

export const AUTOMATION_TOOL_NAME = 'builtin_27';

export const AUTOMATION_ACTION = {
  CREATE: 'CREATE',
  LIST: 'LIST',
  UPDATE: 'UPDATE',
  PAUSE: 'PAUSE',
  RESUME: 'RESUME',
  CANCEL: 'CANCEL',
} as const;

export const AUTOMATION_STATUS = {
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
} as const;

export interface AutomationDetailView {
  id: string;
  name: string;
  prompt: string;
  cron: string;
  timezone: string;
  status: string;
  fireCount: number | null;
  maxRuns: number | null;
  endAt: string;
  lastError: string;
  nextFireTimes: string[];
}

export interface AutomationView {
  action: string;
  success: boolean | null;
  message: string;
  automation: AutomationDetailView | null;
  automations: AutomationDetailView[];
  requestedAutomationId: string;
}

function asRecord(value: unknown): Record<string, any> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, any>)
    : null;
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function formatAutomationFireTime(raw: unknown): string {
  if (typeof raw === 'string') {
    const normalized = raw.trim().replace('T', ' ');
    if (!normalized) return '';
    return normalized.length >= 16 ? normalized.slice(0, 16) : normalized;
  }
  if (!Array.isArray(raw) || raw.length < 5) return '';
  const [year, month, day, hour, minute] = raw.map((item) => Number(item));
  if (
    ![year, month, day, hour, minute].every((item) => Number.isFinite(item))
  ) {
    return '';
  }
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)} ${pad(hour)}:${pad(minute)}`;
}

function normalizeAutomation(raw: unknown): AutomationDetailView | null {
  const record = asRecord(raw);
  if (!record) return null;
  const nextFireTimesRaw = Array.isArray(record.nextFireTimes)
    ? record.nextFireTimes
    : [];
  const nextFireTimes = nextFireTimesRaw
    .map(formatAutomationFireTime)
    .filter(Boolean);
  const nextFireAt = formatAutomationFireTime(record.nextFireAt);
  if (nextFireAt && !nextFireTimes.includes(nextFireAt)) {
    nextFireTimes.unshift(nextFireAt);
  }
  return {
    id: asString(record.id),
    name: asString(record.name),
    prompt: asString(record.prompt),
    cron: asString(record.cron),
    timezone: asString(record.timezone),
    status: asString(record.status).toUpperCase(),
    fireCount: asNumber(record.fireCount),
    maxRuns: asNumber(record.maxRuns),
    endAt: formatAutomationFireTime(record.endAt),
    lastError: asString(record.lastError),
    nextFireTimes,
  };
}

function automationFromArgs(
  args: Record<string, any> | null,
): AutomationDetailView | null {
  if (!args) return null;
  const name = asString(args.name);
  const prompt = asString(args.prompt);
  const cron = asString(args.cron);
  const timezone = asString(args.timezone);
  const endAt = formatAutomationFireTime(args.endAt);
  if (!name && !prompt && !cron && !timezone && !endAt) return null;
  return {
    id: asString(args.automationId),
    name,
    prompt,
    cron,
    timezone,
    status: '',
    fireCount: null,
    maxRuns: asNumber(args.maxRuns),
    endAt,
    lastError: '',
    nextFireTimes: [],
  };
}

export function isAutomationToolContent(
  content: Record<string, any> | null | undefined,
): boolean {
  if (!content) return false;
  if (content.toolName === AUTOMATION_TOOL_NAME) return true;
  return [content.displayNameEn, content.displayName].some(
    (value) =>
      typeof value === 'string' && /periodic\s*automation/i.test(value),
  );
}

export function extractAutomationView(
  content: Record<string, any> | null | undefined,
): AutomationView | null {
  if (!isAutomationToolContent(content)) return null;
  const args = asRecord(parseMaybeJson(content?.args));
  const artifactParsed = parseMaybeJson(content?.artifact);
  const artifact = asRecord(artifactParsed);
  const action = asString(artifact?.action || args?.action).toUpperCase();
  const success =
    typeof artifact?.success === 'boolean' ? artifact.success : null;
  const message =
    asString(artifact?.message) ||
    (typeof artifactParsed === 'string' ? artifactParsed.trim() : '');
  const automation =
    normalizeAutomation(artifact?.automation) ?? automationFromArgs(args);
  const automations = Array.isArray(artifact?.automations)
    ? artifact.automations
        .map(normalizeAutomation)
        .filter((item): item is AutomationDetailView => item !== null)
    : [];
  return {
    action,
    success,
    message,
    automation,
    automations,
    requestedAutomationId: asString(args?.automationId),
  };
}
