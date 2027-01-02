export const RUN_MODE = {
  WRITE: 'WRITE',
  READ_ONLY: 'READ_ONLY',
} as const;

export type RunMode = (typeof RUN_MODE)[keyof typeof RUN_MODE];

export const ACTIVE_INPUT_MODE = {
  APPEND: 'APPEND',
  INTERRUPT: 'INTERRUPT',
} as const;

export type ActiveInputMode =
  (typeof ACTIVE_INPUT_MODE)[keyof typeof ACTIVE_INPUT_MODE];

export const RUN_STATUS = {
  QUEUED: 'QUEUED',
  INTERRUPTING: 'INTERRUPTING',
  PENDING: 'PENDING',
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
  AWAITING_USER: 'AWAITING_USER',
  WAITING: 'WAITING',
} as const;

export const ACTIVE_RUN_STATUSES = new Set<string>([
  RUN_STATUS.QUEUED,
  RUN_STATUS.PENDING,
  RUN_STATUS.RUNNING,
  RUN_STATUS.WAITING,
  RUN_STATUS.AWAITING_USER,
]);

export const TERMINAL_RUN_STATUSES = new Set<string>([
  RUN_STATUS.COMPLETED,
  RUN_STATUS.FAILED,
  RUN_STATUS.CANCELLED,
]);

export const CAPABILITY_TYPE = {
  MCP: 'MCP',
  SKILL: 'Skill',
  CLI: 'CLI',
  BUILTIN: 'Builtin',
} as const;

export type CapabilityType =
  (typeof CAPABILITY_TYPE)[keyof typeof CAPABILITY_TYPE];

export const CAPABILITY_TYPES = [
  CAPABILITY_TYPE.MCP,
  CAPABILITY_TYPE.SKILL,
  CAPABILITY_TYPE.CLI,
  CAPABILITY_TYPE.BUILTIN,
] as const;

export const CAPABILITY_LABEL_KEYS: Record<CapabilityType, string> = {
  [CAPABILITY_TYPE.MCP]: 'capabilities.mcp',
  [CAPABILITY_TYPE.SKILL]: 'capabilities.skill',
  [CAPABILITY_TYPE.CLI]: 'capabilities.cli',
  [CAPABILITY_TYPE.BUILTIN]: 'capabilities.builtin',
};

export const ACCESS_MODE = {
  READ: 'READ',
  WRITE: 'WRITE',
  READ_WRITE: 'READ_WRITE',
} as const;

export const ACCESS_MODE_LABEL_KEYS: Record<string, string> = {
  [ACCESS_MODE.READ]: 'capabilities.accessRead',
  [ACCESS_MODE.WRITE]: 'capabilities.accessWrite',
  [ACCESS_MODE.READ_WRITE]: 'capabilities.accessReadWrite',
};

export const SECURITY_LEVEL = {
  L1: 'L1',
  L2: 'L2',
  L3: 'L3',
} as const;

export const SECURITY_LEVEL_LABEL_KEYS: Record<string, string> = {
  [SECURITY_LEVEL.L1]: 'capabilities.securityL1',
  [SECURITY_LEVEL.L2]: 'capabilities.securityL2',
  [SECURITY_LEVEL.L3]: 'capabilities.securityL3',
};

export const APPROVAL_SCOPE = {
  ONCE: 'ONCE',
  RUN: 'RUN',
  SESSION: 'SESSION',
} as const;

export const APPROVAL_SCOPE_OPTIONS = [
  APPROVAL_SCOPE.ONCE,
  APPROVAL_SCOPE.RUN,
  APPROVAL_SCOPE.SESSION,
] as const;

export const APPROVAL_SCOPE_LABEL_KEYS: Record<string, string> = {
  [APPROVAL_SCOPE.ONCE]: 'capabilities.approvalOnce',
  [APPROVAL_SCOPE.RUN]: 'capabilities.approvalRun',
  [APPROVAL_SCOPE.SESSION]: 'capabilities.approvalSession',
};

export const ACCESS_MODE_OPTIONS = [
  ACCESS_MODE.READ,
  ACCESS_MODE.WRITE,
  ACCESS_MODE.READ_WRITE,
] as const;

export const SECURITY_LEVEL_OPTIONS = [
  SECURITY_LEVEL.L1,
  SECURITY_LEVEL.L2,
] as const;

export const CAPABILITY_STATUS = {
  ENABLED: 'ENABLED',
  DISABLED: 'DISABLED',
} as const;

export const SKILL_VISIBILITY = {
  PRIVATE: 'PRIVATE',
  PUBLIC: 'PUBLIC',
} as const;

export const COMPLETION_PROTOCOL = {
  STRICT_FINISH: 'STRICT_FINISH',
  IMPLICIT_TEXT: 'IMPLICIT_TEXT',
} as const;

export const COMPLETION_PROTOCOL_OPTIONS = [
  COMPLETION_PROTOCOL.STRICT_FINISH,
  COMPLETION_PROTOCOL.IMPLICIT_TEXT,
] as const;

export const MCP_SERVER_TYPE = {
  HTTP: 'http',
  SSE: 'sse',
} as const;

export const MCP_SERVER_TYPE_OPTIONS = [
  MCP_SERVER_TYPE.HTTP,
  MCP_SERVER_TYPE.SSE,
] as const;

export const REASONING_SETTING = {
  INHERIT: 'inherit',
  ENABLED: 'true',
  DISABLED: 'false',
} as const;

export const TOOL_AUTHORIZATION = {
  PROMPT: 'PROMPT',
  ALLOW_ALL: 'ALLOW_ALL',
} as const;

export const DEVICE_CONNECTION_KIND = {
  OPENCODE: 'OPENCODE',
  CODEX: 'CODEX',
} as const;

export const DEVICE_CONNECTION_KIND_OPTIONS = [
  DEVICE_CONNECTION_KIND.OPENCODE,
  DEVICE_CONNECTION_KIND.CODEX,
] as const;

export const DEVICE_CONNECTION_STATUS = {
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
} as const;

export const COMMON_STATUS = {
  ACTIVE: 'ACTIVE',
  ENABLED: 'ENABLED',
  DISABLED: 'DISABLED',
  UNKNOWN: 'UNKNOWN',
} as const;

export const DEVICE_DRIVER_STATE_LABEL_KEYS: Record<string, string> = {
  MISSING: 'devices.driverState.missing',
  DETECTED: 'devices.driverState.detected',
  AUTH_REQUIRED: 'devices.driverState.authRequired',
  READY: 'devices.driverState.ready',
  VERSION_MISMATCH: 'devices.driverState.versionMismatch',
  ERROR: 'devices.driverState.error',
  UNKNOWN: 'devices.driverState.unknown',
};

export const TOOL_RISK = {
  READ: 'READ',
  WRITE: 'WRITE',
  CRITICAL: 'CRITICAL',
} as const;

export const HUB_KIND = {
  MCP: 'MCP',
  SKILL: 'SKILL',
  CLI: 'CLI',
} as const;

export type HubKind = (typeof HUB_KIND)[keyof typeof HUB_KIND];

export const HUB_KIND_LABEL_KEYS: Record<HubKind, string> = {
  [HUB_KIND.MCP]: 'hub.kind.MCP',
  [HUB_KIND.SKILL]: 'hub.kind.SKILL',
  [HUB_KIND.CLI]: 'hub.kind.CLI',
};

export const TENANT_KIND = {
  PLATFORM: 'PLATFORM',
  ENTERPRISE: 'ENTERPRISE',
  ORGANIZATION: 'ORGANIZATION',
} as const;

/**
 * Resource ownership scopes.
 * ORGANIZATION applies to organization-owned applications, projects, and documents;
 * enterprise shared models, instances, completions, and hub entries use ENTERPRISE or PLATFORM only.
 */
export const RESOURCE_SCOPE = {
  USER: 'USER',
  ENTERPRISE: 'ENTERPRISE',
  ORGANIZATION: 'ORGANIZATION',
  PLATFORM: 'PLATFORM',
} as const;

export type ResourceScope =
  (typeof RESOURCE_SCOPE)[keyof typeof RESOURCE_SCOPE];

export const RESOURCE_SCOPE_OPTIONS = [
  RESOURCE_SCOPE.USER,
  RESOURCE_SCOPE.ENTERPRISE,
  RESOURCE_SCOPE.ORGANIZATION,
  RESOURCE_SCOPE.PLATFORM,
] as const;

/** Valid scope kinds for platform and enterprise hub entries. */
export const HUB_SCOPE_KINDS = [
  RESOURCE_SCOPE.PLATFORM,
  RESOURCE_SCOPE.ENTERPRISE,
] as const;

export type HubScopeKind = (typeof HUB_SCOPE_KINDS)[number];

export const RESOURCE_SCOPE_LABEL_KEYS: Record<string, string> = {
  [RESOURCE_SCOPE.USER]: 'resources.scope.USER',
  [RESOURCE_SCOPE.ENTERPRISE]: 'resources.scope.ENTERPRISE',
  [RESOURCE_SCOPE.ORGANIZATION]: 'resources.scope.ORGANIZATION',
  [RESOURCE_SCOPE.PLATFORM]: 'resources.scope.PLATFORM',
};

export const RESOURCE_SCOPE_UNKNOWN_LABEL_KEY = 'resources.scope.UNKNOWN';
export const RESOURCE_SCOPE_READ_ONLY_INHERITED_KEY =
  'resources.scope.readOnlyInherited';

/** @deprecated Use RESOURCE_SCOPE instead. Kept for legacy imports. */
export const PROVIDER_SCOPE = RESOURCE_SCOPE;

export const SYSTEM_CONFIG_VALUE_TYPE = {
  STRING: 'STRING',
  NUMBER: 'NUMBER',
  BOOLEAN: 'BOOLEAN',
} as const;

export const TENANT_STATUS = {
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
} as const;

export const FEEDBACK_VALUE = {
  LIKE: 'LIKE',
  DISLIKE: 'DISLIKE',
  NONE: 'NONE',
} as const;

export const TOOL_APPROVAL_DECISION = {
  DENY: 'DENY',
  ALLOW_ONCE: 'ALLOW_ONCE',
  ALLOW_RUN: 'ALLOW_RUN',
  ALLOW_SESSION: 'ALLOW_SESSION',
} as const;

export const TOOL_APPROVAL_STATUS = {
  APPROVED: 'APPROVED',
  DENIED: 'DENIED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
} as const;

export const SSE_STATUS = {
  CONNECTING: 'connecting',
  OPEN: 'open',
  RECONNECTING: 'reconnecting',
} as const;

export const RUN_EVENT_HINT = {
  COMPLETED: 'run_completed',
  FAILED: 'run_failed',
  CANCELLED: 'run_cancelled',
  CONTENT: 'content',
  REASONING: 'reasoning',
} as const;

export const APPLICATION_TYPE = {
  SYSTEM: 'SYSTEM',
  CUSTOM: 'CUSTOM',
  EXTERNAL: 'EXTERNAL',
} as const;

export const APPLICATION_TYPE_OPTIONS = [
  APPLICATION_TYPE.CUSTOM,
  APPLICATION_TYPE.EXTERNAL,
] as const;

export const APPLICATION_ENTRY_MODE = {
  WORKBENCH: 'WORKBENCH',
  MICRO: 'MICRO',
  IFRAME: 'IFRAME',
  NEW_TAB: 'NEW_TAB',
  NATIVE: 'NATIVE',
} as const;

export const APPLICATION_ENTRY_MODE_OPTIONS = [
  APPLICATION_ENTRY_MODE.WORKBENCH,
  APPLICATION_ENTRY_MODE.MICRO,
  APPLICATION_ENTRY_MODE.IFRAME,
  APPLICATION_ENTRY_MODE.NEW_TAB,
] as const;

export const APPLICATION_VISIBILITY_OPTIONS = ['TENANT', 'PRIVATE'] as const;

export const APPLICATION_STATUS = {
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
} as const;

export const SCENE_TYPE = {
  CHAT: 'CHAT',
  QA: 'QA',
  PAGE: 'PAGE',
  PERIODIC: 'PERIODIC',
  ACTION: 'ACTION',
} as const;

export const SCENE_TYPE_OPTIONS = [
  SCENE_TYPE.CHAT,
  SCENE_TYPE.QA,
  SCENE_TYPE.PAGE,
  SCENE_TYPE.PERIODIC,
  SCENE_TYPE.ACTION,
] as const;

export const APPLICATION_RUN_STATUS = {
  QUEUED: 'QUEUED',
  RUNNING: 'RUNNING',
  WAITING_APPROVAL: 'WAITING_APPROVAL',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
} as const;

export const APPLICATION_RUN_CANCELLABLE = new Set<string>([
  APPLICATION_RUN_STATUS.QUEUED,
  APPLICATION_RUN_STATUS.RUNNING,
  APPLICATION_RUN_STATUS.WAITING_APPROVAL,
]);

export const APPLICATION_RUN_RESUMABLE = new Set<string>([
  APPLICATION_RUN_STATUS.WAITING_APPROVAL,
]);

export const APPLICATION_TRIGGER = {
  MANUAL: 'MANUAL',
} as const;

export const ENTITY_TYPE = {
  APPLICATION: 'APPLICATION',
  APPLICATION_SCENE: 'APPLICATION_SCENE',
  PROJECT: 'PROJECT',
  REQUIREMENT: 'REQUIREMENT',
} as const;

export const ENTITY_CONVERSATION_PURPOSE = {
  CHAT: 'CHAT',
  DISCUSSION: 'DISCUSSION',
  RUN: 'RUN',
} as const;

export const SYSTEM_PROJECTS_APP_KEY = 'system-projects';

export const SCHEMA_DATA_SOURCE = {
  APPLICATION_RUNS: 'APPLICATION_RUNS',
} as const;

export const SESSION_TYPE = {
  CONSOLE: 'CONSOLE',
  WIDGET: 'WIDGET',
  TASK: 'TASK',
  GROUP_ROUTER: 'GROUP_ROUTER',
  ROUTER: 'ROUTER',
  WORKER: 'WORKER',
  TRAINING: 'TRAINING',
  WATCHDOG: 'WATCHDOG',
  PROJECT_ROUTER: 'PROJECT_ROUTER',
} as const;

export const SESSION_LIST_SCOPE = {
  USER: 'USER',
  TENANT: 'TENANT',
  GROUP: 'GROUP',
} as const;

export const WORK_ITEM_STATUS = {
  QUEUED: 'QUEUED',
  DISPATCHING: 'DISPATCHING',
  RUNNING: 'RUNNING',
  WAITING: 'WAITING',
  BLOCKED: 'BLOCKED',
  COMPLETED: 'COMPLETED',
  DONE: 'DONE',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
  SPECULATING: 'SPECULATING',
} as const;

export const WORK_ITEM_RETRYABLE_STATUSES = new Set<string>([
  WORK_ITEM_STATUS.FAILED,
  WORK_ITEM_STATUS.CANCELLED,
]);

export const WORK_ITEM_CANCELLABLE_STATUSES = new Set<string>([
  WORK_ITEM_STATUS.QUEUED,
  WORK_ITEM_STATUS.DISPATCHING,
  WORK_ITEM_STATUS.RUNNING,
  WORK_ITEM_STATUS.WAITING,
]);

export const WORK_ITEM_CONFIRMABLE_STATUSES = new Set<string>([
  WORK_ITEM_STATUS.SPECULATING,
]);

export const WORK_ITEM_TERMINAL_STATUSES = new Set<string>([
  WORK_ITEM_STATUS.COMPLETED,
  WORK_ITEM_STATUS.DONE,
  WORK_ITEM_STATUS.FAILED,
  WORK_ITEM_STATUS.CANCELLED,
]);

export const WORK_ITEM_FILTER_STATUSES = [
  WORK_ITEM_STATUS.QUEUED,
  WORK_ITEM_STATUS.DISPATCHING,
  WORK_ITEM_STATUS.RUNNING,
  WORK_ITEM_STATUS.WAITING,
  WORK_ITEM_STATUS.BLOCKED,
  WORK_ITEM_STATUS.SPECULATING,
  WORK_ITEM_STATUS.COMPLETED,
  WORK_ITEM_STATUS.DONE,
  WORK_ITEM_STATUS.FAILED,
  WORK_ITEM_STATUS.CANCELLED,
] as const;
