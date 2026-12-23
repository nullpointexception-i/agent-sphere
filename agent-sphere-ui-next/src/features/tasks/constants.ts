import type { TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';

export const TASK_CENTER_TAB = {
  SINGLE: 'single',
  PERIODIC: 'periodic',
} as const;

export type TaskCenterTab =
  (typeof TASK_CENTER_TAB)[keyof typeof TASK_CENTER_TAB];

export const TASK_QUERY_PARAM = {
  TAB: 'tab',
  INSTANCE_ID: 'instanceId',
  SESSION_ID: 'sessionId',
  ID: 'id',
  TASK_ID: 'taskId',
} as const;

export const INSTANCE_DETAIL_VIEW_PARAM = 'viewId';

export const TASK_STATUS = {
  QUEUED: 'QUEUED',
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;

export const TASK_STATUS_VALUES = [
  TASK_STATUS.QUEUED,
  TASK_STATUS.RUNNING,
  TASK_STATUS.COMPLETED,
  TASK_STATUS.FAILED,
  TASK_STATUS.CANCELLED,
] as const;

export const TASK_AUTOMATION_STATUS = {
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
  CANCELLED: 'CANCELLED',
  COMPLETED: 'COMPLETED',
} as const;

export const TASK_AUTOMATION_STATUS_VALUES = [
  TASK_AUTOMATION_STATUS.ACTIVE,
  TASK_AUTOMATION_STATUS.PAUSED,
  TASK_AUTOMATION_STATUS.CANCELLED,
  TASK_AUTOMATION_STATUS.COMPLETED,
] as const;

export const TASK_AUTOMATION_LOG_STATUS = {
  TRIGGERED: 'TRIGGERED',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  SKIPPED: 'SKIPPED',
  BLOCKED: 'BLOCKED',
} as const;

export const TASK_LOG_TYPE = {
  LLM: 'LLM',
  TOOL: 'TOOL',
} as const;

export const TASK_FILTER_ALL = 'ALL';

export const TASK_STATUS_LABEL_KEYS: Record<string, string> = {
  [TASK_STATUS.QUEUED]: 'tasks.status.queued',
  [TASK_STATUS.RUNNING]: 'tasks.status.running',
  [TASK_STATUS.COMPLETED]: 'tasks.status.completed',
  [TASK_STATUS.FAILED]: 'tasks.status.failed',
  [TASK_STATUS.CANCELLED]: 'tasks.status.cancelled',
};

export const TASK_STATUS_FALLBACK_LABEL_KEY = 'tasks.status.unknown';

export const TASK_STATUS_TONE: Record<string, TagTone> = {
  [TASK_STATUS.QUEUED]: 'amber',
  [TASK_STATUS.RUNNING]: 'blue',
  [TASK_STATUS.COMPLETED]: 'green',
  [TASK_STATUS.FAILED]: 'red',
  [TASK_STATUS.CANCELLED]: 'default',
};

export const TASK_STATUS_FALLBACK_TONE: TagTone = 'default';

export const TASK_AUTOMATION_STATUS_LABEL_KEYS: Record<string, string> = {
  [TASK_AUTOMATION_STATUS.ACTIVE]: 'tasks.automation.status.active',
  [TASK_AUTOMATION_STATUS.PAUSED]: 'tasks.automation.status.paused',
  [TASK_AUTOMATION_STATUS.CANCELLED]: 'tasks.automation.status.cancelled',
  [TASK_AUTOMATION_STATUS.COMPLETED]: 'tasks.automation.status.completed',
};

export const TASK_AUTOMATION_STATUS_FALLBACK_LABEL_KEY =
  'tasks.automation.status.unknown';

export const TASK_AUTOMATION_STATUS_TONE: Record<string, TagTone> = {
  [TASK_AUTOMATION_STATUS.ACTIVE]: 'green',
  [TASK_AUTOMATION_STATUS.PAUSED]: 'amber',
  [TASK_AUTOMATION_STATUS.CANCELLED]: 'red',
  [TASK_AUTOMATION_STATUS.COMPLETED]: 'blue',
};

export const TASK_AUTOMATION_STATUS_FALLBACK_TONE: TagTone = 'default';

export const TASK_AUTOMATION_LOG_STATUS_LABEL_KEYS: Record<string, string> = {
  [TASK_AUTOMATION_LOG_STATUS.TRIGGERED]: 'tasks.logs.status.triggered',
  [TASK_AUTOMATION_LOG_STATUS.SUCCEEDED]: 'tasks.logs.status.succeeded',
  [TASK_AUTOMATION_LOG_STATUS.FAILED]: 'tasks.logs.status.failed',
  [TASK_AUTOMATION_LOG_STATUS.SKIPPED]: 'tasks.logs.status.skipped',
  [TASK_AUTOMATION_LOG_STATUS.BLOCKED]: 'tasks.logs.status.blocked',
};

export const TASK_AUTOMATION_LOG_STATUS_FALLBACK_LABEL_KEY =
  'tasks.logs.status.unknown';

export const TASK_AUTOMATION_LOG_STATUS_TONE: Record<string, TagTone> = {
  [TASK_AUTOMATION_LOG_STATUS.TRIGGERED]: 'blue',
  [TASK_AUTOMATION_LOG_STATUS.SUCCEEDED]: 'green',
  [TASK_AUTOMATION_LOG_STATUS.FAILED]: 'red',
  [TASK_AUTOMATION_LOG_STATUS.SKIPPED]: 'amber',
  [TASK_AUTOMATION_LOG_STATUS.BLOCKED]: 'purple',
};

export const TASK_AUTOMATION_LOG_STATUS_FALLBACK_TONE: TagTone = 'default';

export const TASK_EXECUTION_LOG_STATUS_LABEL_KEYS: Record<string, string> = {
  PENDING: 'tasks.logs.execStatus.pending',
  RUNNING: 'tasks.logs.execStatus.running',
  SUCCEEDED: 'tasks.logs.execStatus.succeeded',
  FAILED: 'tasks.logs.execStatus.failed',
  CANCELLED: 'tasks.logs.execStatus.cancelled',
  COMPLETED: 'tasks.logs.execStatus.completed',
};

export const TASK_EXECUTION_LOG_STATUS_FALLBACK_LABEL_KEY =
  'tasks.logs.execStatus.unknown';

export const TASK_EXECUTION_LOG_STATUS_TONE: Record<string, TagTone> = {
  PENDING: 'amber',
  RUNNING: 'blue',
  SUCCEEDED: 'green',
  FAILED: 'red',
  CANCELLED: 'default',
  COMPLETED: 'green',
};

export const TASK_EXECUTION_LOG_STATUS_FALLBACK_TONE: TagTone = 'default';

export const TASK_AUTOMATION_FIELD_LIMITS = {
  NAME_MAX: 120,
  PROMPT_MAX: 4000,
  CRON_MAX: 120,
  TIMEZONE_MAX: 64,
} as const;

export const TASK_AUTOMATION_LIMITS = {
  PREVIEW_COUNT: 3,
  MAX_PREVIEW_COUNT: 10,
  LOGS_LIMIT: 50,
  DEFAULT_TIMEZONE: 'Asia/Shanghai',
  END_AT_FORMAT: 'YYYY-MM-DDTHH:mm:ss',
  DISPLAY_DATE_TIME_FORMAT: 'YYYY-MM-DD HH:mm:ss',
  CARD_SUMMARY_MAX_LENGTH: 160,
} as const;

export const TASK_CARD_TEXT_MAX_LINES = 2;

export const TASK_DURATION_UNITS = {
  MS_PER_SECOND: 1000,
  SECONDS_PER_MINUTE: 60,
  MINUTES_PER_HOUR: 60,
  HOURS_PER_DAY: 24,
} as const;

export const TASK_DRAWER_WIDTH = 'min(860px, 100vw)';
export const TASK_LOGS_DRAWER_WIDTH = 'min(760px, 100vw)';

export const TASK_QUERY_DEFAULTS = {
  PAGE: PAGINATION.DEFAULT_PAGE,
  PAGE_SIZE: PAGINATION.DEFAULT_PAGE_SIZE,
} as const;
