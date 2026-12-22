export const DESKTOP_SHELL = {
  TAB_BAR_HEIGHT: 38,
  CONTENT_HEIGHT_VAR: '--as-desktop-content-height',
  FILE_TEXT_MAX_BYTES: 500_000,
  RECENT_HISTORY_LIMIT: 8,
  NEW_TAB_BOOKMARK_LIMIT: 6,
  NEW_TAB_BRAND_SIZE: 52,
  OMNIBOX_SUGGESTION_LIMIT: 6,
  DATA_REFRESH_DEBOUNCE_MS: 180,
  SEARCH_DEBOUNCE_MS: 250,
  TAB_AGENT_MARK_SIZE: 14,
  DIRECTORY_SEARCH_DEBOUNCE_MS: 250,
  BYTES_PER_KB: 1024,
  PANEL_WIDTH: 320,
  DIRECTORY_WIDTH: 280,
  MAX_USED_TAB_DEPTH: 20,
  SPLIT_DEFAULT_PERCENT: 58,
  SPLIT_MIN_PERCENT: 35,
  SPLIT_MAX_PERCENT: 72,
  SPLIT_STORAGE_KEY: 'agent-sphere-desktop:split-percent',
} as const;

export const DESKTOP_RUNTIME_STATE_LABEL_KEYS: Record<string, string> = {
  UNCONFIGURED: 'desktop.status.UNCONFIGURED',
  CONNECTING: 'desktop.status.CONNECTING',
  ONLINE: 'desktop.status.ONLINE',
  DEGRADED: 'desktop.status.DEGRADED',
  OFFLINE: 'desktop.status.OFFLINE',
  AUTH_FAILED: 'desktop.status.AUTH_FAILED',
  PAUSED: 'desktop.status.PAUSED',
};

export const DESKTOP_RUNTIME_TONE: Record<
  string,
  'default' | 'blue' | 'green' | 'amber' | 'red'
> = {
  UNCONFIGURED: 'default',
  CONNECTING: 'blue',
  ONLINE: 'green',
  DEGRADED: 'amber',
  OFFLINE: 'red',
  AUTH_FAILED: 'red',
  PAUSED: 'default',
};

export const DESKTOP_TOOL_RUN_ACTIVE_STATUSES = new Set<string>([
  'QUEUED',
  'RUNNING',
]);
