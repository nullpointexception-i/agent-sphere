import type { TagTone } from '@/components/ui/TagPill';
import { WORK_ITEM_STATUS } from '@/constants/status';
import { tenantQueryKey } from '@/utils/queryKeys';

export const COLLAB_TAB = {
  CONVERSATIONS: 'conversations',
  AVATARS: 'avatars',
  CONTACTS: 'contacts',
} as const;

export type CollabTab = (typeof COLLAB_TAB)[keyof typeof COLLAB_TAB];

export const COLLAB_QUERY_KEYS = {
  conversations: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'im-conversations'),
  conversationDetail: (tenantId: number | null | undefined, id?: number) =>
    tenantQueryKey(tenantId, 'im-conversation-detail', id),
  conversationDetails: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'im-conversation-detail'),
  conversationAgents: (tenantId: number | null | undefined, id?: number) =>
    tenantQueryKey(tenantId, 'im-conversation-agents', id),
  messages: (tenantId: number | null | undefined, id?: number) =>
    tenantQueryKey(tenantId, 'im-messages', id),
  contacts: (
    tenantId: number | null | undefined,
    page: number,
    keyword: string,
    size: number,
  ) => tenantQueryKey(tenantId, 'collab-contacts', page, keyword, size),
  contactPicker: (
    tenantId: number | null | undefined,
    page: number,
    keyword: string,
    size: number,
  ) => tenantQueryKey(tenantId, 'collab-contact-picker', page, keyword, size),
  conversationSetting: (tenantId: number | null | undefined, id?: number) =>
    tenantQueryKey(tenantId, 'im-conversation-setting', id),
  conversationGateConfig: (tenantId: number | null | undefined, id?: number) =>
    tenantQueryKey(tenantId, 'im-conversation-gate-config', id),
  superAgents: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'collab-super-agents'),
  avatarDetail: (tenantId: number | null | undefined, agentId?: number) =>
    tenantQueryKey(tenantId, 'collab-avatar-detail', agentId),
  contactGroups: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'collab-contact-groups'),
  positions: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'collab-positions'),
  training: (tenantId: number | null | undefined, agentId?: number) =>
    tenantQueryKey(tenantId, 'collab-training', agentId),
  groupCreateAvatars: (tenantId: number | null | undefined, userId?: number) =>
    tenantQueryKey(tenantId, 'collab-group-create-avatars', userId),
  groupAddAvatars: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'collab-group-add-avatars'),
  avatarActivityAll: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'collab-avatar-activity'),
  avatarActivity: (tenantId: number | null | undefined, agentId?: number) =>
    tenantQueryKey(tenantId, 'collab-avatar-activity', agentId),
  avatarActivityDetail: (
    tenantId: number | null | undefined,
    agentId?: number,
  ) => tenantQueryKey(tenantId, 'collab-avatar-activity', agentId, 'detail'),
  avatarActivityInstances: (
    tenantId: number | null | undefined,
    agentId?: number,
  ) => tenantQueryKey(tenantId, 'collab-avatar-activity', agentId, 'instances'),
  avatarActivityRoutes: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'collab-avatar-activity', 'model-routes'),
  avatarActivityWorkItemsRoot: (
    tenantId: number | null | undefined,
    agentId?: number,
  ) =>
    tenantQueryKey(tenantId, 'collab-avatar-activity', agentId, 'work-items'),
  avatarActivityWorkItems: (
    tenantId: number | null | undefined,
    agentId: number | undefined,
    status: string,
    page: number,
  ) =>
    tenantQueryKey(
      tenantId,
      'collab-avatar-activity',
      agentId,
      'work-items',
      status,
      page,
    ),
  builtinInstanceDetail: (
    tenantId: number | null | undefined,
    instanceId?: number,
  ) => tenantQueryKey(tenantId, 'collab-builtin-instance-detail', instanceId),
  builtinInstanceCapabilities: (
    tenantId: number | null | undefined,
    instanceId?: number,
  ) =>
    tenantQueryKey(
      tenantId,
      'collab-builtin-instance-capabilities',
      instanceId,
    ),
  builtinInstanceTimeline: (
    tenantId: number | null | undefined,
    instanceId: number | undefined,
    page: number,
    keyword: string,
  ) =>
    tenantQueryKey(
      tenantId,
      'collab-builtin-instance-timeline',
      instanceId,
      page,
      keyword,
    ),
  workItemDetail: (
    tenantId: number | null | undefined,
    agentId: number | undefined,
    itemId?: number,
  ) => tenantQueryKey(tenantId, 'collab-work-item-detail', agentId, itemId),
} as const;

export const AVATAR_CREATE_LIMITS = {
  nameMaxLength: 32,
  descriptionMaxLength: 200,
  modalWidth: 520,
} as const;

export const TRAINING_CAPABILITY_TYPES = [
  'skill',
  'mcp',
  'mcp_hub',
  'cli',
  'builtin',
] as const;

export const CAPABILITY_BINDING_TYPES = [
  'mcp',
  'skill',
  'cli',
  'builtin',
] as const;

export const LOCAL_RUNTIME_CONNECT = {
  attempts: 20,
  intervalMs: 1000,
} as const;

export const TASK_STATUS = {
  RUNNING: 'RUNNING',
  WAITING_APPROVAL: 'WAITING_APPROVAL',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;

export const TASK_STATUS_SET = new Set<string>(Object.values(TASK_STATUS));

export const TASK_TABLE_SCROLL_Y = 320;

export const COLLAB_CONVERSATION_ACTION = {
  PIN: 'pin',
  UNPIN: 'unpin',
  CLEAR_HISTORY: 'clear',
  HIDE: 'hide',
} as const;

export type CollabConversationAction =
  (typeof COLLAB_CONVERSATION_ACTION)[keyof typeof COLLAB_CONVERSATION_ACTION];

export const COLLAB_CARD_TYPE = {
  ROUTER_APPROVAL: 'ROUTER_APPROVAL',
  ROUTER_CLARIFICATION: 'ROUTER_CLARIFICATION',
  TASK_RESULT: 'TASK_RESULT',
  TASK: 'TASK',
} as const;

export const COLLAB_CARD_STATUS = {
  PENDING: 'PENDING',
  ANSWERED: 'ANSWERED',
  CANCELLED: 'CANCELLED',
  QUEUED: 'QUEUED',
  DISPATCHING: 'DISPATCHING',
  RUNNING: 'RUNNING',
  WAITING: 'WAITING',
  COMPLETED: 'COMPLETED',
  DONE: 'DONE',
  FAILED: 'FAILED',
  BLOCKED: 'BLOCKED',
} as const;

export const COLLAB_CARD_CLARIFICATION_MODE = {
  SINGLE_OPTION: 'SINGLE_OPTION',
  MULTI_OPTION: 'MULTI_OPTION',
  FREE_TEXT: 'FREE_TEXT',
} as const;

export const COLLAB_CARD_ARGS_MAX_LENGTH = 200;
export const COLLAB_CARD_MAX_OPTIONS = 12;
export const COLLAB_CARD_MAX_TOOL_CALLS = 20;
export const COLLAB_CARD_TEXT_MAX_LENGTH = 8000;
export const COLLAB_CARD_COLLAPSE_MAX_HEIGHT = 260;

export const IM_CONVERSATION_TYPE = {
  DM: 'DM',
  GROUP: 'GROUP',
} as const;

export const IM_MESSAGE_TYPE = {
  TEXT: 'TEXT',
  MARKDOWN: 'MARKDOWN',
  CARD: 'CARD',
  FILE: 'FILE',
  IMAGE: 'IMAGE',
  SYSTEM: 'SYSTEM',
} as const;

export const IM_SENDER_TYPE = {
  USER: 'USER',
  AGENT: 'AGENT',
  SYSTEM: 'SYSTEM',
} as const;

export const IM_PARTICIPANT_ROLE = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  MEMBER: 'MEMBER',
  BOT: 'BOT',
} as const;

export const IM_GATE_TRIGGER = {
  MENTION: 'MENTION',
  RELEVANCE: 'RELEVANCE',
  ALL: 'ALL',
} as const;

export type ImGateTrigger =
  (typeof IM_GATE_TRIGGER)[keyof typeof IM_GATE_TRIGGER];

export const IM_MESSAGE_STATUS = {
  SENT: 'SENT',
  EDITED: 'EDITED',
  RECALLED: 'RECALLED',
  DELETED: 'DELETED',
} as const;

export const SUPER_AGENT_TYPE = {
  CLOUD: 'CLOUD',
  LOCAL: 'LOCAL',
} as const;

export const SUPER_AGENT_STATUS = {
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
  ARCHIVED: 'ARCHIVED',
} as const;

export const SUPER_AGENT_ACTION = {
  PAUSE: 'pause',
  RESUME: 'resume',
} as const;

export const AVATAR_BUSY_ACTION = {
  CHAT: 'chat',
  STATUS: 'status',
} as const;

export type AvatarBusyAction =
  (typeof AVATAR_BUSY_ACTION)[keyof typeof AVATAR_BUSY_ACTION];

export const IM_STREAM_EVENT = {
  CONNECTED: 'connected',
  HEARTBEAT: 'heartbeat',
  MESSAGE_CREATED: 'message_created',
  MESSAGE_UPDATED: 'message_updated',
  MESSAGE_RECALLED: 'message_recalled',
  MESSAGE_PINNED: 'message_pinned',
  MESSAGE_UNPINNED: 'message_unpinned',
  UNREAD_CHANGED: 'unread_changed',
  CONVERSATION_CREATED: 'conversation_created',
  CONVERSATION_UPDATED: 'conversation_updated',
  CONVERSATION_SETTING_CHANGED: 'conversation_setting_changed',
  CONVERSATION_HIDDEN: 'conversation_hidden',
  CONVERSATION_CLEARED: 'conversation_cleared',
  PARTICIPANT_CHANGED: 'participant_changed',
  AGENT_STREAM: 'agent_stream',
  APPROVAL_CHANGED: 'approval_changed',
} as const;

export const IM_STREAM_IGNORED_EVENTS = new Set<string>([
  IM_STREAM_EVENT.CONNECTED,
  IM_STREAM_EVENT.HEARTBEAT,
]);

export const IM_STREAM_REFRESH_EVENTS = new Set<string>([
  IM_STREAM_EVENT.MESSAGE_CREATED,
  IM_STREAM_EVENT.MESSAGE_UPDATED,
  IM_STREAM_EVENT.MESSAGE_RECALLED,
  IM_STREAM_EVENT.MESSAGE_PINNED,
  IM_STREAM_EVENT.MESSAGE_UNPINNED,
  IM_STREAM_EVENT.UNREAD_CHANGED,
  IM_STREAM_EVENT.CONVERSATION_CREATED,
  IM_STREAM_EVENT.CONVERSATION_UPDATED,
  IM_STREAM_EVENT.CONVERSATION_SETTING_CHANGED,
  IM_STREAM_EVENT.CONVERSATION_HIDDEN,
  IM_STREAM_EVENT.CONVERSATION_CLEARED,
  IM_STREAM_EVENT.PARTICIPANT_CHANGED,
]);

export const IM_MESSAGE_RESET_EVENTS = new Set<string>([
  IM_STREAM_EVENT.MESSAGE_UPDATED,
  IM_STREAM_EVENT.CONVERSATION_CLEARED,
]);

export const IM_MESSAGE_CATCH_UP_MAX_PAGES = 5;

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

export const AGENT_STREAM_EVENT_PHASE = {
  THINKING: 'thinking',
  REPLY: 'reply',
  STATUS: 'status',
} as const;

export const AGENT_STREAM_STATUS = {
  STARTED: 'started',
  TOOL_PENDING: 'tool_pending',
  TOOL_COMPLETED: 'completed',
  TOOL_SUCCEEDED: 'succeeded',
  TOOL_FAILED: 'failed',
  TOOL_CANCELLED: 'cancelled',
  TOOL_AWAITING_USER: 'awaiting_user',
} as const;

export const AGENT_STREAM_TERMINAL_TASK_STATUSES = new Set<string>([
  TASK_STATUS.COMPLETED,
  TASK_STATUS.FAILED,
  TASK_STATUS.CANCELLED,
]);

export const AGENT_STREAM_TIMING = {
  STALL_RECOVER_MS: 30_000,
  HARD_TIMEOUT_MS: 5 * 60_000,
  WATCHDOG_TICK_MS: 2_000,
  FINISHED_PRUNE_MS: 600,
  WAITING_FALLBACK_MS: 30_000,
  TASK_COMPLETE_GRACE_MS: 1_500,
  DONE_REFETCH_DELAY_MS: 800,
  MESSAGE_FINALIZE_SKEW_MS: 1_000,
} as const;

export const AGENT_STREAM_LIMITS = {
  FINISHED_TASK_MEMORY: 20,
} as const;

export const AGENT_STREAM_PHASE_LABEL_KEYS: Record<string, string> = {
  [AGENT_STREAM_PHASE.FAILED]: 'collab.stream.failed',
  [AGENT_STREAM_PHASE.CANCELLED]: 'collab.stream.stopped',
  [AGENT_STREAM_PHASE.WAITING]: 'collab.stream.waiting',
  [AGENT_STREAM_PHASE.TOOL]: 'collab.stream.toolCalling',
  [AGENT_STREAM_PHASE.THINKING]: 'collab.stream.thinking',
  [AGENT_STREAM_PHASE.AWAITING]: 'collab.stream.awaitingUser',
  [AGENT_STREAM_PHASE.REPLY]: 'collab.stream.replying',
  [AGENT_STREAM_PHASE.DONE]: 'collab.stream.done',
};

export const ATTACHMENT_IMAGE_CONTENT_TYPE_PREFIX = 'image/';
export const ATTACHMENT_DOWNLOAD_FALLBACK_NAME = 'attachment';

export const GROUP_TITLE_MAX_LENGTH = 1024;
export const GROUP_AUTO_TITLE_MEMBER_LIMIT = 10;
export const GROUP_AUTO_TITLE_SEPARATOR = '、';
export const GROUP_AUTO_TITLE_ELLIPSIS = '…';
export const GROUP_PURPOSE_MAX_LENGTH = 500;
export const GROUP_REMARK_MAX_LENGTH = 64;

export const AVATAR_TONE_COUNT = 6;

export const FILE_SIZE_UNIT = 1024;
export const FILE_SIZE_UNITS = ['B', 'KB', 'MB', 'GB'] as const;

export const COLLAB_UI = {
  SEARCH_WIDTH: 200,
  LOAD_MORE_THRESHOLD: 80,
  COMPOSER_MAX_HEIGHT: 120,
  GROUP_MODAL_WIDTH: 760,
} as const;

export const AGENT_TYPE_LABEL_KEYS: Record<string, string> = {
  [SUPER_AGENT_TYPE.CLOUD]: 'collab.agentType.cloud',
  [SUPER_AGENT_TYPE.LOCAL]: 'collab.agentType.local',
};

export const AGENT_TYPE_TONES: Record<string, 'blue' | 'amber' | 'default'> = {
  [SUPER_AGENT_TYPE.CLOUD]: 'blue',
  [SUPER_AGENT_TYPE.LOCAL]: 'amber',
};

export const AGENT_STATUS_LABEL_KEYS: Record<string, string> = {
  [SUPER_AGENT_STATUS.ACTIVE]: 'collab.agentStatus.active',
  [SUPER_AGENT_STATUS.PAUSED]: 'collab.agentStatus.paused',
  [SUPER_AGENT_STATUS.ARCHIVED]: 'collab.agentStatus.archived',
};

export const AGENT_STATUS_TONES: Record<string, 'green' | 'amber' | 'default'> =
  {
    [SUPER_AGENT_STATUS.ACTIVE]: 'green',
    [SUPER_AGENT_STATUS.PAUSED]: 'amber',
  };

export const MESSAGE_TYPE_FALLBACK_KEYS: Record<string, string> = {
  [IM_MESSAGE_TYPE.IMAGE]: 'collab.messageType.image',
  [IM_MESSAGE_TYPE.FILE]: 'collab.messageType.file',
  [IM_MESSAGE_TYPE.CARD]: 'collab.messageType.card',
  [IM_MESSAGE_TYPE.SYSTEM]: 'collab.messageType.system',
};

export const WORK_ITEM_STATUS_LABEL_KEYS: Record<string, string> = {
  [WORK_ITEM_STATUS.QUEUED]: 'collab.activity.status.QUEUED',
  [WORK_ITEM_STATUS.DISPATCHING]: 'collab.activity.status.DISPATCHING',
  [WORK_ITEM_STATUS.RUNNING]: 'collab.activity.status.RUNNING',
  [WORK_ITEM_STATUS.WAITING]: 'collab.activity.status.WAITING',
  [WORK_ITEM_STATUS.BLOCKED]: 'collab.activity.status.BLOCKED',
  [WORK_ITEM_STATUS.COMPLETED]: 'collab.activity.status.COMPLETED',
  [WORK_ITEM_STATUS.DONE]: 'collab.activity.status.DONE',
  [WORK_ITEM_STATUS.FAILED]: 'collab.activity.status.FAILED',
  [WORK_ITEM_STATUS.CANCELLED]: 'collab.activity.status.CANCELLED',
  [WORK_ITEM_STATUS.SPECULATING]: 'collab.activity.status.SPECULATING',
};

export const WORK_ITEM_STATUS_FALLBACK_LABEL_KEY =
  'collab.activity.status.unknown';

export const WORK_ITEM_STATUS_TONES: Record<string, TagTone> = {
  [WORK_ITEM_STATUS.QUEUED]: 'blue',
  [WORK_ITEM_STATUS.DISPATCHING]: 'blue',
  [WORK_ITEM_STATUS.RUNNING]: 'teal',
  [WORK_ITEM_STATUS.WAITING]: 'amber',
  [WORK_ITEM_STATUS.BLOCKED]: 'red',
  [WORK_ITEM_STATUS.COMPLETED]: 'green',
  [WORK_ITEM_STATUS.DONE]: 'green',
  [WORK_ITEM_STATUS.FAILED]: 'red',
  [WORK_ITEM_STATUS.CANCELLED]: 'default',
  [WORK_ITEM_STATUS.SPECULATING]: 'purple',
};

export const WORK_ITEM_FILTER_ALL_VALUE = '';

export const COLLAB_LAYOUT = {
  NARROW_BREAKPOINT: 900,
} as const;
