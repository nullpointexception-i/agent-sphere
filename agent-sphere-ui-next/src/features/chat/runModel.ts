import type { TagTone } from '@/components/ui/TagPill';
import { TIMELINE_STATE_LABEL_KEYS } from './constants';

export const RUN_ACTIVITY_TYPE = {
  LLM: 'llm_interaction',
  TOOL: 'tool_call',
} as const;

export const RUN_USAGE_SERIES_LIMIT = 300;
export const RUN_TREND_MAIN_INTERACTION = 'CHAT_REPLY';
export const RUN_TREND_SERIES = [
  {
    key: 'promptTokens',
    labelKey: 'chat.runTrend.seriesPrompt',
    color: '#4f7cff',
  },
  {
    key: 'cacheHitTokens',
    labelKey: 'chat.runTrend.seriesCacheHit',
    color: '#2bc48a',
  },
  {
    key: 'cacheMissTokens',
    labelKey: 'chat.runTrend.seriesCacheMiss',
    color: '#f05a7e',
  },
  {
    key: 'completionTokens',
    labelKey: 'chat.runTrend.seriesCompletion',
    color: '#b176e8',
  },
  {
    key: 'totalTokens',
    labelKey: 'chat.runTrend.seriesTotal',
    color: '#7f8da8',
  },
] as const;

export interface RunUsagePoint {
  id: number;
  interactionType?: string | null;
  modelName?: string | null;
  createdAt?: string | null;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  cacheHitTokens?: number | null;
  cacheMissTokens?: number | null;
  [key: string]: any;
}

export function tokenTrendWindowUsage(points: RunUsagePoint[]) {
  return points.reduce(
    (sum, point) => ({
      cacheHitTokens: sum.cacheHitTokens + (Number(point.cacheHitTokens) || 0),
      cacheMissTokens:
        sum.cacheMissTokens + (Number(point.cacheMissTokens) || 0),
    }),
    { cacheHitTokens: 0, cacheMissTokens: 0 },
  );
}

export function tokenTrendStats(points: RunUsagePoint[]) {
  const mainPoints = points.filter(
    (point) => point.interactionType === RUN_TREND_MAIN_INTERACTION,
  );
  const latest = mainPoints[mainPoints.length - 1];
  const peak = mainPoints.reduce(
    (max, point) => Math.max(max, Number(point.promptTokens) || 0),
    0,
  );
  const average = mainPoints.length
    ? Math.round(
        mainPoints.reduce(
          (sum, point) => sum + (Number(point.promptTokens) || 0),
          0,
        ) / mainPoints.length,
      )
    : 0;
  return { mainPoints, latest, peak, average };
}

export function niceTrendMax(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const rough = value / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / magnitude;
  const step =
    (normalized <= 1
      ? 1
      : normalized <= 2
        ? 2
        : normalized <= 2.5
          ? 2.5
          : normalized <= 5
            ? 5
            : 10) * magnitude;
  return Math.ceil(value / step) * step;
}

export function formatTrendTick(value: number): string {
  if (!Number.isFinite(value)) return '-';
  if (Number.isInteger(value)) return String(value);
  return String(Math.round(value * 10) / 10);
}

export const RUN_INTERACTION_TONES: Record<string, TagTone> = {
  LLM_REPLY: 'blue',
  CLASSIFICATION: 'purple',
  CHAT_REPLY: 'blue',
  COMPACTION: 'amber',
  TITLE: 'teal',
  TOOL_ARGUMENT: 'amber',
  TOOL_RESULT_SUMMARIZE: 'green',
  AGENT_EXECUTION: 'purple',
  SKILL_EXECUTION: 'purple',
};

export const RUN_TOOL_STATUS_TONES: Record<string, TagTone> = {
  PENDING: 'amber',
  RUNNING: 'blue',
  SUCCEEDED: 'green',
  COMPLETED: 'green',
  SUCCESS: 'green',
  FAILED: 'red',
  ERROR: 'red',
  TIMEOUT: 'red',
  CANCELLED: 'amber',
};

export const RUN_STATUS_TONES: Record<string, TagTone> = {
  COMPLETED: 'green',
  SUCCEEDED: 'green',
  FAILED: 'red',
  ERROR: 'red',
  TIMEOUT: 'red',
  RUNNING: 'blue',
  IN_PROGRESS: 'blue',
  CANCELLED: 'amber',
  PENDING: 'amber',
  WAITING: 'amber',
  AWAITING_USER: 'amber',
  QUEUED: 'amber',
  INTERRUPTING: 'amber',
};

export function runStatusTone(status?: string | null): TagTone {
  return RUN_STATUS_TONES[String(status || '').toUpperCase()] || 'default';
}

export function runStatusLabelKey(status?: string | null): string | undefined {
  return TIMELINE_STATE_LABEL_KEYS[String(status || '').toUpperCase()];
}

export function isLlmActivity(record: any): boolean {
  return record?.activityType === RUN_ACTIVITY_TYPE.LLM;
}

export function isToolActivity(record: any): boolean {
  return record?.activityType === RUN_ACTIVITY_TYPE.TOOL;
}

export function activityInteractionTone(
  interactionType?: string | null,
): TagTone {
  return (
    RUN_INTERACTION_TONES[String(interactionType || '').toUpperCase()] ||
    'default'
  );
}

export function toolStatusTone(status?: string | null): TagTone {
  return RUN_TOOL_STATUS_TONES[String(status || '').toUpperCase()] || 'default';
}

export function formatActivityDuration(ms?: number | string | null): string {
  if (ms === null || ms === undefined || ms === '') return '-';
  const value = typeof ms === 'number' ? ms : Number(ms);
  if (!Number.isFinite(value) || value < 0) return '-';
  return `${Math.round(value)}ms`;
}

export function prettyActivityBody(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '-';
  if (typeof raw !== 'string') {
    try {
      return JSON.stringify(raw, null, 2);
    } catch {
      return String(raw);
    }
  }
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}
