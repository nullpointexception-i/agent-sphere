export const DOCK_LAYOUT = {
  MIN_WIDTH: 280,
  DEFAULT_WIDTH: 390,
  MAX_RATIO: 0.62,
  MAX_WIDTH: 980,
  RESIZE_HANDLE_WIDTH: 12,
  COMPACT_BREAKPOINT: 900,
  COMPACT_DRAWER_WIDTH: 420,
} as const;

export const UI_STORAGE_KEYS = {
  DOCK_WIDTH: 'agent-sphere-ui-next:dock-width',
  BROWSER_DOCK_WIDTH: 'agent-sphere-ui-next:browser-dock-width',
  SELECTED_INSTANCE: 'agent-sphere-ui-next:selected-instance',
  SESSION_LIST_OPEN: 'agent-sphere-ui-next:session-list-open',
  OPEN_SESSION_TABS: 'agent-sphere-ui-next:open-session-tabs',
  ACTIVE_SESSION_BY_INSTANCE: 'agent-sphere-ui-next:active-session-by-instance',
} as const;

export const TENANT_ID_UNKNOWN = 0;

export const SSE_EVENT_DEFAULT = 'message';

export const SSE_HEADER_EVENT_PREFIX = 'event:';
export const SSE_HEADER_DATA_PREFIX = 'data:';

export const UPLOAD_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif';

export const ATTACHMENT_MAX_BYTES = 5 * 1024 * 1024;

export const TOOL_RESULT_PREVIEW_LIMIT = 12;

export const SKILL_DEFINITION_VERSION = 1;

export const MODEL_TOKEN_UNIT = 1000;

export const PASSWORD_MIN_LENGTH = 6;
export const USERNAME_MIN_LENGTH = 5;
export const USERNAME_PATTERN = /^[a-zA-Z0-9]+$/;

export const DEFAULT_SESSION_TITLE_IDS = [
  'chat.newSessionTitle',
  'chat.untitledSession',
] as const;

export const TENANT_DEFAULT_NAME_IDS = [
  'tenant.platformName',
  'tenant.defaultName',
] as const;
