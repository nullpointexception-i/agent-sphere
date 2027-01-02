export const WORKSPACE_DRAG_THRESHOLD_PX = 6;
export const FLOATING_WINDOW_MIN_WIDTH = 480;
export const FLOATING_WINDOW_MIN_HEIGHT = 360;
export const FLOATING_WINDOW_DEFAULT_WIDTH = 720;
export const FLOATING_WINDOW_DEFAULT_HEIGHT = 560;
export const FLOATING_WINDOW_Z_INDEX_BASE = 1200;
export const FLOATING_WINDOW_VIEWPORT_MARGIN = 12;
export const FLOATING_WINDOW_DESKTOP_TOP_INSET = 38;
export const FLOATING_WINDOW_CASCADE_OFFSET = 28;
export const WORKSPACE_FOCUS_DIM_OPACITY = 0.55;
export const WORKSPACE_COMPACT_BREAKPOINT_PX = 900;

export const WORKSPACE_STORAGE_PREFIX = 'agent-sphere-ui-next:workspace-v1';

export const FLOATING_WINDOW_RESIZE_DIRECTIONS = [
  'n',
  's',
  'e',
  'w',
  'ne',
  'nw',
  'se',
  'sw',
] as const;

export const RIGHT_WORKSPACE_MODE = {
  NONE: 'none',
  OBSERVABILITY: 'observability',
  DESKTOP_BROWSER: 'desktop-browser',
} as const;
