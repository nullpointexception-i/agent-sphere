import {
  APPROVAL_SCOPE,
  SECURITY_LEVEL,
  TOOL_APPROVAL_DECISION,
} from '@/constants/status';
import { TIMELINE_KIND } from '@/constants/timeline';

export const CHAT_DEVICE_AUTO_VALUE = 0;
export const CHAT_MESSAGE_MAX_LENGTH = 5000;
export const SESSION_TITLE_MAX_LENGTH = 255;
export const CHAT_ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;
export const CHAT_ATTACHMENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;
export const CHAT_ATTACHMENT_ACCEPT = CHAT_ATTACHMENT_TYPES.join(',');
export const CHAT_ATTACHMENT_TYPE_SET = new Set<string>(CHAT_ATTACHMENT_TYPES);
export const CHAT_TIMELINE_REFRESH_MAX_ROUNDS = 20;
export const CHAT_TIMELINE_STICK_THRESHOLD = 80;
export const CHAT_TIMELINE_LOAD_EARLIER_THRESHOLD = 80;
export const CHAT_COMPACTION_PREVIEW_MAX_HEIGHT = 240;
export const TOOL_CALL_REASON_KEY = '_reason';
export const CHAT_NAV_JUMP_OFFSET = 16;

export const CLARIFICATION_TYPE_CONFIRM = 'confirm';
export const CLARIFICATION_CONFIRMED = 'confirmed';
export const CLARIFICATION_CANCELLED = 'cancelled';
export const CLARIFICATION_RESPONSE_DISMISSED = '__dismissed__';

export const REASONING_LEVEL_LABEL_KEYS: Record<string, string> = {
  none: 'chat.reasoningNone',
  minimal: 'chat.reasoningMinimal',
  low: 'chat.reasoningLow',
  medium: 'chat.reasoningMedium',
  high: 'chat.reasoningHigh',
  xhigh: 'chat.reasoningXHigh',
  max: 'chat.reasoningMax',
};

export const REASONING_DEFAULT_LABEL_KEY = 'chat.reasoningDefault';

export const TIMELINE_STATE_LABEL_KEYS: Record<string, string> = {
  RUNNING: 'chat.timelineState.running',
  COMPLETED: 'chat.timelineState.completed',
  FAILED: 'chat.timelineState.failed',
  CANCELLED: 'chat.timelineState.cancelled',
  PENDING: 'chat.timelineState.pending',
  WAITING: 'chat.timelineState.waiting',
  RESUMED: 'chat.timelineState.resumed',
  AWAITING_USER: 'chat.timelineState.awaitingUser',
  IN_PROGRESS: 'chat.timelineState.inProgress',
  SUCCEEDED: 'chat.timelineState.succeeded',
  ANSWERED: 'chat.timelineState.answered',
  TIMEOUT: 'chat.timelineState.timeout',
  QUEUED: 'chat.timelineState.queued',
  INTERRUPTING: 'chat.timelineState.interrupting',
};

export const TIMELINE_KIND_LABEL_KEYS: Record<string, string> = {
  [TIMELINE_KIND.USER]: 'chat.timelineKind.user',
  [TIMELINE_KIND.ASSISTANT]: 'chat.timelineKind.assistant',
  [TIMELINE_KIND.TOOL]: 'chat.timelineKind.tool',
  [TIMELINE_KIND.CLARIFICATION]: 'chat.timelineKind.clarification',
  [TIMELINE_KIND.TOOL_APPROVAL]: 'chat.timelineKind.tool_approval',
  [TIMELINE_KIND.SUBAGENT]: 'chat.timelineKind.subagent',
  [TIMELINE_KIND.COMPACTION]: 'chat.timelineKind.compaction',
  [TIMELINE_KIND.RUN_STATUS]: 'chat.timelineKind.run_status',
  [TIMELINE_KIND.ERROR]: 'chat.timelineKind.error',
  [TIMELINE_KIND.BACKGROUND_JOB]: 'chat.timelineKind.background_job',
};

export const TIMELINE_KIND_FALLBACK_LABEL_KEY = 'chat.timelineKind.row';

export const CONTEXT_CATEGORY_LABEL_KEYS: Record<string, string> = {
  system: 'chat.contextCategory.system',
  tools: 'chat.contextCategory.tools',
  contextRules: 'chat.contextCategory.contextRules',
  messages: 'chat.contextCategory.messages',
  toolResults: 'chat.contextCategory.toolResults',
  summary: 'chat.contextCategory.summary',
  thinking: 'chat.contextCategory.thinking',
  images: 'chat.contextCategory.images',
};

export const TOOL_APPROVAL_DECISION_LABEL_KEYS: Record<string, string> = {
  [TOOL_APPROVAL_DECISION.DENY]: 'chat.approvalDecision.deny',
  [TOOL_APPROVAL_DECISION.ALLOW_ONCE]: 'chat.approvalDecision.allowOnce',
  [TOOL_APPROVAL_DECISION.ALLOW_RUN]: 'chat.approvalDecision.allowRun',
  [TOOL_APPROVAL_DECISION.ALLOW_SESSION]: 'chat.approvalDecision.allowSession',
};

export const APPROVAL_STATE_LABEL_KEYS: Record<string, string> = {
  PENDING: 'chat.approvalState.pending',
  ANSWERED: 'chat.approvalState.handled',
  CANCELLED: 'chat.approvalState.cancelled',
};

export const APPROVAL_STATE_FALLBACK_LABEL_KEY = 'chat.approvalState.unknown';

export const AUTOMATION_ACTION_LABEL_KEYS: Record<string, string> = {
  CREATE: 'chat.automation.action.create',
  LIST: 'chat.automation.action.list',
  UPDATE: 'chat.automation.action.update',
  PAUSE: 'chat.automation.action.pause',
  RESUME: 'chat.automation.action.resume',
  CANCEL: 'chat.automation.action.cancel',
};

export const AUTOMATION_STATUS_LABEL_KEYS: Record<string, string> = {
  ACTIVE: 'chat.automation.status.active',
  PAUSED: 'chat.automation.status.paused',
  CANCELLED: 'chat.automation.status.cancelled',
  COMPLETED: 'chat.automation.status.completed',
};

export const SECURITY_LEVEL_LABEL_KEYS: Record<string, string> = {
  [SECURITY_LEVEL.L1]: 'chat.securityLevel.l1',
  [SECURITY_LEVEL.L2]: 'chat.securityLevel.l2',
  [SECURITY_LEVEL.L3]: 'chat.securityLevel.l3',
};

export const SECURITY_LEVEL_FALLBACK_LABEL_KEY = 'chat.securityLevel.unknown';

export const APPROVAL_SCOPE_LABEL_KEYS: Record<string, string> = {
  [APPROVAL_SCOPE.ONCE]: 'chat.approvalScope.once',
  [APPROVAL_SCOPE.RUN]: 'chat.approvalScope.run',
  [APPROVAL_SCOPE.SESSION]: 'chat.approvalScope.session',
};

export const APPROVAL_SCOPE_FALLBACK_LABEL_KEY = 'chat.approvalScope.unknown';

export const CONTEXT_CATEGORY_FALLBACK_LABEL_KEY =
  'chat.contextCategory.unknown';

export const TOOL_STATUS_LABEL_KEYS: Record<string, string> = {
  PENDING: 'chat.toolStatus.pending',
  RUNNING: 'chat.toolStatus.running',
  SUCCEEDED: 'chat.toolStatus.succeeded',
  FAILED: 'chat.toolStatus.failed',
  CANCELLED: 'chat.toolStatus.cancelled',
  TIMEOUT: 'chat.toolStatus.timeout',
};

export const TOOL_STATUS_FALLBACK_LABEL_KEY = 'chat.toolStatus.unknown';

export const ACTIVE_TOOL_STATES = new Set<string>([
  'RUNNING',
  'PENDING',
  'IN_PROGRESS',
  'WAITING',
  'TOOL_PENDING',
  'TOOL_RUNNING',
]);

export const BUILTIN_TOOL_NAME = {
  LOCAL: 'builtin_0',
  WEB_FETCH: 'builtin_2',
  TODO_WRITE: 'builtin_3',
  WEB_READ: 'builtin_4',
  BROWSER: 'builtin_5',
  DOC_WRITE: 'builtin_6',
  ASK_CLARIFICATION: 'builtin_7',
  SKILL_LIBRARY: 'builtin_8',
  SKILL_MANAGE: 'builtin_9',
  WAIT: 'builtin_10',
  TEXT_CONTAINS: 'builtin_11',
  FINISH: 'builtin_12',
  CURRENT_TIME: 'builtin_13',
  READ_TOOL_RESULT: 'builtin_14',
  DOC_READ: 'builtin_15',
  PROGRESS: 'builtin_16',
  DISPATCH_WORKER: 'builtin_17',
  SEND_MESSAGE: 'builtin_18',
  RECALL_EVENT: 'builtin_19',
  SUBSCRIBE_THREAD: 'builtin_20',
  CLOSE_THREAD: 'builtin_21',
  WORKER_CAPABILITY: 'builtin_22',
  PROJECT_QUERY: 'builtin_23',
  PROJECT_MUTATE: 'builtin_24',
  PROJECT_AVATAR: 'builtin_25',
  PROJECT_COMMENT: 'builtin_26',
  AUTOMATION: 'builtin_27',
  TOOL_LIBRARY: 'builtin_28',
} as const;

export const LOCAL_TOOL_NAME = {
  SHELL: 'local_shell',
  SHELL_BACKGROUND: 'local_shell_background',
  COMPUTER: 'local_computer',
  VIDEO_GENERATE: 'local_video_generate',
  VIDEO_EDIT: 'local_video_edit',
  TTS: 'local_tts',
  JOB: 'local_job',
} as const;

export const WAIT_TOOL_NAME = BUILTIN_TOOL_NAME.WAIT;
export const WAIT_TOOL_DISPLAY_NAMES = new Set<string>(['wait', 'waiting']);
export const WAIT_TOOL_COMPLETED_STATES = new Set<string>([
  'SUCCEEDED',
  'COMPLETED',
  'SUCCESS',
]);
export const WAIT_TOOL_FAILED_STATES = new Set<string>([
  'FAILED',
  'ERROR',
  'TIMEOUT',
]);
export const WAIT_TOOL_CANCELLED_STATES = new Set<string>(['CANCELLED']);
export const WAIT_PROGRESS_MAX = 100;

export const TODO_WRITE_TOOL_NAME = BUILTIN_TOOL_NAME.TODO_WRITE;
export const TODO_ITEM_STATUS = {
  COMPLETED: 'completed',
  IN_PROGRESS: 'in_progress',
  PENDING: 'pending',
  CANCELLED: 'cancelled',
} as const;
export const TODO_PRIORITY = {
  HIGH: 'high',
  MEDIUM: 'medium',
  LOW: 'low',
} as const;
export const TODO_PRIORITY_ORDER: Record<string, number> = {
  [TODO_PRIORITY.HIGH]: 0,
  [TODO_PRIORITY.MEDIUM]: 1,
  [TODO_PRIORITY.LOW]: 2,
};
export const MESSAGE_NAV_TICK_WIDTH = {
  BASE: 10,
  HIGHLIGHT: 22,
  STEP: 4,
  RANGE: 4,
} as const;

export const TODO_ITEM_STATUS_LABEL_KEYS: Record<string, string> = {
  [TODO_ITEM_STATUS.COMPLETED]: 'chat.todo.statusCompleted',
  [TODO_ITEM_STATUS.IN_PROGRESS]: 'chat.todo.statusInProgress',
  [TODO_ITEM_STATUS.PENDING]: 'chat.todo.statusPending',
  [TODO_ITEM_STATUS.CANCELLED]: 'chat.todo.statusCancelled',
};
