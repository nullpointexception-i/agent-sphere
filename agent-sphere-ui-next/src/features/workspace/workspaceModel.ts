import { isDesktop } from '@/utils/runtimeEnv';
import type {
  FloatingWindowBounds,
  FloatingWindowResizeDirection,
  RightWorkspaceMode,
  WorkspaceFloatingWindow,
  WorkspaceFocus,
  WorkspaceTabDescriptor,
  WorkspaceViewport,
} from './types';
import {
  FLOATING_WINDOW_CASCADE_OFFSET,
  FLOATING_WINDOW_DEFAULT_HEIGHT,
  FLOATING_WINDOW_DEFAULT_WIDTH,
  FLOATING_WINDOW_DESKTOP_TOP_INSET,
  FLOATING_WINDOW_MIN_HEIGHT,
  FLOATING_WINDOW_MIN_WIDTH,
  FLOATING_WINDOW_RESIZE_DIRECTIONS,
  FLOATING_WINDOW_VIEWPORT_MARGIN,
  FLOATING_WINDOW_Z_INDEX_BASE,
  RIGHT_WORKSPACE_MODE,
  WORKSPACE_COMPACT_BREAKPOINT_PX,
  WORKSPACE_STORAGE_PREFIX,
} from './workspaceConstants';

export interface WorkspaceState {
  tabs: WorkspaceTabDescriptor[];
  activeTabId?: string;
  floatingWindows: WorkspaceFloatingWindow[];
  focusedSurface: WorkspaceFocus;
  rightWorkspaceMode: RightWorkspaceMode;
  viewport: WorkspaceViewport;
}

export interface PersistedWorkspaceState {
  tabs: WorkspaceTabDescriptor[];
  activeTabId?: string;
  floatingWindows: WorkspaceFloatingWindow[];
  rightWorkspaceMode: RightWorkspaceMode;
}

export type WorkspaceAction =
  | { type: 'setViewport'; viewport: WorkspaceViewport }
  | { type: 'setRightWorkspaceMode'; mode: RightWorkspaceMode }
  | {
      type: 'addTab';
      tab: WorkspaceTabDescriptor;
      activate?: boolean;
    }
  | {
      type: 'updateTab';
      tabId: string;
      patch: Partial<
        Pick<
          WorkspaceTabDescriptor,
          'title' | 'icon' | 'payload' | 'closable' | 'detachable' | 'kind'
        >
      >;
    }
  | { type: 'removeTab'; tabId: string }
  | { type: 'activateTab'; tabId?: string }
  | { type: 'reorderTab'; tabId: string; toIndex: number }
  | { type: 'detachTab'; tabId: string }
  | { type: 'dockWindow'; windowId: string; index?: number }
  | { type: 'closeWindow'; windowId: string }
  | { type: 'minimizeWindow'; windowId: string }
  | { type: 'restoreWindow'; windowId: string }
  | { type: 'toggleMaximizeWindow'; windowId: string }
  | { type: 'moveWindow'; windowId: string; x: number; y: number }
  | { type: 'resizeWindow'; windowId: string; bounds: FloatingWindowBounds }
  | { type: 'focusWindow'; windowId: string }
  | { type: 'focusWorkspace' }
  | {
      type: 'reconcileTabs';
      descriptors: WorkspaceTabDescriptor[];
      keepTabIds?: string[];
    };

const DEFAULT_VIEWPORT: WorkspaceViewport = { width: 1280, height: 800 };

const VALID_RIGHT_WORKSPACE_MODES = new Set<string>(
  Object.values(RIGHT_WORKSPACE_MODE),
);

const VALID_RESIZE_DIRECTIONS = new Set<string>(
  FLOATING_WINDOW_RESIZE_DIRECTIONS,
);

export function isWorkspaceCompact(viewport: WorkspaceViewport): boolean {
  return viewport.width <= WORKSPACE_COMPACT_BREAKPOINT_PX;
}

export function normalizeViewport(viewport?: Partial<WorkspaceViewport>) {
  const width = Number(viewport?.width);
  const height = Number(viewport?.height);
  return {
    width: Number.isFinite(width) && width > 0 ? width : DEFAULT_VIEWPORT.width,
    height:
      Number.isFinite(height) && height > 0 ? height : DEFAULT_VIEWPORT.height,
  };
}

export function createFloatingWindowId(tabId: string): string {
  return `floating-${tabId}`;
}

export function nextFloatingZIndex(
  windows: Array<Pick<WorkspaceFloatingWindow, 'zIndex'>>,
): number {
  let highest = FLOATING_WINDOW_Z_INDEX_BASE - 1;
  for (const item of windows) {
    if (Number.isFinite(item.zIndex) && item.zIndex > highest) {
      highest = item.zIndex;
    }
  }
  return highest + 1;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function floatingTopInset(): number {
  return isDesktop() ? FLOATING_WINDOW_DESKTOP_TOP_INSET : 0;
}

export function maximizedWindowBounds(
  viewportInput?: Partial<WorkspaceViewport>,
): FloatingWindowBounds {
  const viewport = normalizeViewport(viewportInput);
  const margin = FLOATING_WINDOW_VIEWPORT_MARGIN;
  const top = margin + floatingTopInset();
  return {
    x: margin,
    y: top,
    width: Math.max(0, viewport.width - margin * 2),
    height: Math.max(0, viewport.height - top - margin),
  };
}

export function windowDisplayBounds(
  window: Pick<WorkspaceFloatingWindow, 'bounds' | 'maximized'>,
  viewport: WorkspaceViewport,
): FloatingWindowBounds {
  return window.maximized ? maximizedWindowBounds(viewport) : window.bounds;
}

export function createDefaultFloatingBounds(
  viewportInput: Partial<WorkspaceViewport> | undefined,
  cascadeIndex = 0,
): FloatingWindowBounds {
  const viewport = normalizeViewport(viewportInput);
  const margin = FLOATING_WINDOW_VIEWPORT_MARGIN;
  const topMargin = margin + floatingTopInset();
  const availableWidth = Math.max(0, viewport.width - margin * 2);
  const availableHeight = Math.max(0, viewport.height - topMargin - margin);
  const width = Math.min(FLOATING_WINDOW_DEFAULT_WIDTH, availableWidth);
  const height = Math.min(FLOATING_WINDOW_DEFAULT_HEIGHT, availableHeight);
  const cascade =
    (Math.max(0, cascadeIndex) % 8) * FLOATING_WINDOW_CASCADE_OFFSET;
  const centeredX = margin + Math.max(0, (availableWidth - width) / 2);
  const centeredY = topMargin + Math.max(0, (availableHeight - height) / 2);
  return {
    x: Math.round(
      clamp(centeredX + cascade, margin, viewport.width - width - margin),
    ),
    y: Math.round(
      clamp(
        centeredY + cascade,
        topMargin,
        Math.max(topMargin, viewport.height - height - margin),
      ),
    ),
    width: Math.round(width),
    height: Math.round(height),
  };
}

export function clampWindowPosition(
  bounds: FloatingWindowBounds,
  viewportInput?: Partial<WorkspaceViewport>,
): FloatingWindowBounds {
  const viewport = normalizeViewport(viewportInput);
  const margin = FLOATING_WINDOW_VIEWPORT_MARGIN;
  const topMargin = margin + floatingTopInset();
  const width = Math.max(FLOATING_WINDOW_MIN_WIDTH, bounds.width);
  const height = Math.max(FLOATING_WINDOW_MIN_HEIGHT, bounds.height);
  const maxX = Math.max(margin, viewport.width - width - margin);
  const maxY = Math.max(topMargin, viewport.height - height - margin);
  return {
    x: clamp(Math.round(bounds.x), margin, maxX),
    y: clamp(Math.round(bounds.y), topMargin, maxY),
    width: Math.round(width),
    height: Math.round(height),
  };
}

export function clampWindowBounds(
  bounds: FloatingWindowBounds,
  viewportInput?: Partial<WorkspaceViewport>,
): FloatingWindowBounds {
  const viewport = normalizeViewport(viewportInput);
  const margin = FLOATING_WINDOW_VIEWPORT_MARGIN;
  const topMargin = margin + floatingTopInset();
  const availableWidth = Math.max(0, viewport.width - margin * 2);
  const availableHeight = Math.max(0, viewport.height - topMargin - margin);
  const minWidth = Math.min(FLOATING_WINDOW_MIN_WIDTH, availableWidth);
  const minHeight = Math.min(FLOATING_WINDOW_MIN_HEIGHT, availableHeight);
  const maxWidth = Math.max(minWidth, availableWidth);
  const maxHeight = Math.max(minHeight, availableHeight);
  const width = clamp(Math.round(bounds.width), minWidth, maxWidth);
  const height = clamp(Math.round(bounds.height), minHeight, maxHeight);
  const maxX = Math.max(margin, viewport.width - width - margin);
  const maxY = Math.max(topMargin, viewport.height - height - margin);
  return {
    x: clamp(Math.round(bounds.x), margin, maxX),
    y: clamp(Math.round(bounds.y), topMargin, maxY),
    width,
    height,
  };
}

export function isResizeDirection(
  value: string,
): value is FloatingWindowResizeDirection {
  return VALID_RESIZE_DIRECTIONS.has(value);
}

export function resizeWindowBoundsByDelta(
  start: FloatingWindowBounds,
  direction: FloatingWindowResizeDirection,
  dx: number,
  dy: number,
  viewportInput?: Partial<WorkspaceViewport>,
): FloatingWindowBounds {
  const viewport = normalizeViewport(viewportInput);
  const margin = FLOATING_WINDOW_VIEWPORT_MARGIN;
  const topMargin = margin + floatingTopInset();
  const minWidth = FLOATING_WINDOW_MIN_WIDTH;
  const minHeight = FLOATING_WINDOW_MIN_HEIGHT;
  let left = start.x;
  let top = Math.max(start.y, topMargin);
  let right = start.x + start.width;
  let bottom = Math.max(start.y + start.height, top + minHeight);

  if (direction.includes('e')) {
    right = clamp(
      start.x + start.width + dx,
      left + minWidth,
      Math.max(left + minWidth, viewport.width - margin),
    );
  }
  if (direction.includes('w')) {
    left = clamp(start.x + dx, margin, right - minWidth);
  }
  if (direction.includes('s')) {
    bottom = clamp(
      top + (start.y + start.height - top) + dy,
      top + minHeight,
      Math.max(top + minHeight, viewport.height - margin),
    );
  }
  if (direction.includes('n')) {
    top = clamp(start.y + dy, topMargin, bottom - minHeight);
  }

  return {
    x: Math.round(left),
    y: Math.round(top),
    width: Math.round(right - left),
    height: Math.round(bottom - top),
  };
}

export function boundsOverlap(
  a: FloatingWindowBounds | null | undefined,
  b: FloatingWindowBounds | null | undefined,
): boolean {
  if (!a || !b) return false;
  if (a.width <= 0 || a.height <= 0 || b.width <= 0 || b.height <= 0) {
    return false;
  }
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

export function isPointInBounds(
  x: number,
  y: number,
  rect: { left: number; top: number; width: number; height: number },
): boolean {
  return (
    x >= rect.left &&
    x <= rect.left + rect.width &&
    y >= rect.top &&
    y <= rect.top + rect.height
  );
}

function sameTabMeta(
  current: WorkspaceTabDescriptor,
  next: WorkspaceTabDescriptor,
): boolean {
  return (
    current.title === next.title &&
    current.kind === next.kind &&
    current.payload === next.payload
  );
}

function nextActiveTabAfterRemoval(
  tabs: WorkspaceTabDescriptor[],
  removedId: string,
  activeTabId?: string,
): string | undefined {
  if (activeTabId !== removedId) return activeTabId;
  if (!tabs.length) return undefined;
  return tabs[tabs.length - 1].id;
}

function focusAfterWindowRemoval(
  state: WorkspaceState,
  windowId: string,
): WorkspaceFocus {
  return state.focusedSurface === `floating:${windowId}`
    ? 'workspace'
    : state.focusedSurface;
}

function updateFloatingWindowMeta(
  windows: WorkspaceFloatingWindow[],
  descriptor: WorkspaceTabDescriptor,
): WorkspaceFloatingWindow[] {
  let changed = false;
  const next = windows.map((window) => {
    if (window.tabId !== descriptor.id) return window;
    if (
      window.title === descriptor.title &&
      window.kind === descriptor.kind &&
      window.payload === descriptor.payload
    ) {
      return window;
    }
    changed = true;
    return {
      ...window,
      title: descriptor.title,
      kind: descriptor.kind,
      payload: descriptor.payload,
    };
  });
  return changed ? next : windows;
}

function reduceAddTab(
  state: WorkspaceState,
  action: Extract<WorkspaceAction, { type: 'addTab' }>,
): WorkspaceState {
  const existsInTabs = state.tabs.some((tab) => tab.id === action.tab.id);
  const existsInWindows = state.floatingWindows.some(
    (window) => window.tabId === action.tab.id,
  );
  if (existsInWindows) {
    const windows = updateFloatingWindowMeta(state.floatingWindows, action.tab);
    return windows === state.floatingWindows
      ? state
      : { ...state, floatingWindows: windows };
  }
  if (existsInTabs) {
    return reduceUpdateTab(state, {
      type: 'updateTab',
      tabId: action.tab.id,
      patch: {
        title: action.tab.title,
        kind: action.tab.kind,
        payload: action.tab.payload,
      },
    });
  }
  const tabs = [...state.tabs, action.tab];
  return {
    ...state,
    tabs,
    activeTabId: action.activate ? action.tab.id : state.activeTabId,
  };
}

function reduceUpdateTab(
  state: WorkspaceState,
  action: Extract<WorkspaceAction, { type: 'updateTab' }>,
): WorkspaceState {
  let tabsChanged = false;
  const tabs = state.tabs.map((tab) => {
    if (tab.id !== action.tabId) return tab;
    const next = { ...tab, ...action.patch };
    if (
      next.title === tab.title &&
      next.kind === tab.kind &&
      next.payload === tab.payload &&
      next.closable === tab.closable &&
      next.detachable === tab.detachable &&
      next.icon === tab.icon
    ) {
      return tab;
    }
    tabsChanged = true;
    return next;
  });
  let windowsChanged = false;
  const floatingWindows = state.floatingWindows.map((window) => {
    if (window.tabId !== action.tabId) return window;
    const title = action.patch.title ?? window.title;
    const kind = action.patch.kind ?? window.kind;
    const payload = action.patch.payload ?? window.payload;
    if (
      title === window.title &&
      kind === window.kind &&
      payload === window.payload
    ) {
      return window;
    }
    windowsChanged = true;
    return { ...window, title, kind, payload };
  });
  if (!tabsChanged && !windowsChanged) return state;
  return { ...state, tabs, floatingWindows };
}

function reduceDetachTab(state: WorkspaceState, tabId: string): WorkspaceState {
  const index = state.tabs.findIndex((tab) => tab.id === tabId);
  if (index < 0) return state;
  const tab = state.tabs[index];
  if (tab.detachable === false) return state;
  if (state.floatingWindows.some((window) => window.tabId === tabId)) {
    return state;
  }
  const tabs = state.tabs.filter((item) => item.id !== tabId);
  const windowId = createFloatingWindowId(tabId);
  const window: WorkspaceFloatingWindow = {
    id: windowId,
    tabId: tab.id,
    kind: tab.kind,
    title: tab.title,
    payload: tab.payload,
    bounds: createDefaultFloatingBounds(
      state.viewport,
      state.floatingWindows.length,
    ),
    minimized: false,
    maximized: false,
    zIndex: nextFloatingZIndex(state.floatingWindows),
  };
  const floatingWindows = [...state.floatingWindows, window];
  const activeTabId =
    state.activeTabId === tab.id
      ? tabs[tabs.length - 1]?.id
      : state.activeTabId;
  return {
    ...state,
    tabs,
    activeTabId,
    floatingWindows,
    focusedSurface: `floating:${windowId}`,
  };
}

function reduceDockWindow(
  state: WorkspaceState,
  action: Extract<WorkspaceAction, { type: 'dockWindow' }>,
): WorkspaceState {
  const index = state.floatingWindows.findIndex(
    (window) => window.id === action.windowId,
  );
  if (index < 0) return state;
  const window = state.floatingWindows[index];
  const floatingWindows = state.floatingWindows.filter(
    (item) => item.id !== action.windowId,
  );
  const existingIndex = state.tabs.findIndex((tab) => tab.id === window.tabId);
  let tabs = state.tabs;
  if (existingIndex < 0) {
    const descriptor: WorkspaceTabDescriptor = {
      id: window.tabId,
      kind: window.kind,
      title: window.title,
      payload: window.payload,
      closable: true,
      detachable: true,
    };
    const insertAt =
      action.index == null
        ? state.tabs.length
        : clamp(action.index, 0, state.tabs.length);
    tabs = [
      ...state.tabs.slice(0, insertAt),
      descriptor,
      ...state.tabs.slice(insertAt),
    ];
  } else {
    tabs = state.tabs.map((tab) =>
      tab.id === window.tabId
        ? {
            ...tab,
            kind: window.kind,
            title: window.title,
            payload: window.payload,
          }
        : tab,
    );
  }
  return {
    ...state,
    tabs,
    activeTabId: window.tabId,
    floatingWindows,
    focusedSurface: focusAfterWindowRemoval(state, window.id),
  };
}

function reduceReconcileTabs(
  state: WorkspaceState,
  action: Extract<WorkspaceAction, { type: 'reconcileTabs' }>,
): WorkspaceState {
  const descriptorsById = new Map<string, WorkspaceTabDescriptor>();
  for (const descriptor of action.descriptors) {
    if (descriptor?.id) descriptorsById.set(descriptor.id, descriptor);
  }
  const keepIds = new Set(
    action.keepTabIds ?? action.descriptors.map((item) => item.id),
  );
  const floatingTabIds = new Set(
    state.floatingWindows
      .filter((window) => keepIds.has(window.tabId))
      .map((window) => window.tabId),
  );

  let changed = false;
  const nextTabs: WorkspaceTabDescriptor[] = [];
  for (const tab of state.tabs) {
    if (!keepIds.has(tab.id) || floatingTabIds.has(tab.id)) {
      changed = true;
      continue;
    }
    const descriptor = descriptorsById.get(tab.id);
    if (descriptor && !sameTabMeta(tab, descriptor)) {
      changed = true;
      nextTabs.push({
        ...tab,
        kind: descriptor.kind,
        title: descriptor.title,
        payload: descriptor.payload,
        closable: descriptor.closable ?? tab.closable,
        detachable: descriptor.detachable ?? tab.detachable,
        icon: descriptor.icon ?? tab.icon,
      });
    } else {
      nextTabs.push(tab);
    }
  }
  const dockedIds = new Set(nextTabs.map((tab) => tab.id));
  for (const descriptor of action.descriptors) {
    if (!descriptor?.id) continue;
    if (!keepIds.has(descriptor.id)) continue;
    if (dockedIds.has(descriptor.id) || floatingTabIds.has(descriptor.id)) {
      continue;
    }
    nextTabs.push(descriptor);
    dockedIds.add(descriptor.id);
    changed = true;
  }

  let nextWindows = state.floatingWindows;
  const seenWindowIds = new Set<string>();
  const seenWindowTabIds = new Set<string>();
  const filteredWindows: WorkspaceFloatingWindow[] = [];
  for (const window of state.floatingWindows) {
    if (
      !keepIds.has(window.tabId) ||
      seenWindowIds.has(window.id) ||
      seenWindowTabIds.has(window.tabId)
    ) {
      changed = true;
      continue;
    }
    seenWindowIds.add(window.id);
    seenWindowTabIds.add(window.tabId);
    filteredWindows.push(window);
  }
  if (filteredWindows.length !== state.floatingWindows.length) {
    nextWindows = filteredWindows;
  }
  for (const descriptor of action.descriptors) {
    if (!descriptor?.id) continue;
    const windowIndex = nextWindows.findIndex(
      (window) => window.tabId === descriptor.id,
    );
    if (windowIndex < 0) continue;
    const window = nextWindows[windowIndex];
    if (
      window.title === descriptor.title &&
      window.kind === descriptor.kind &&
      window.payload === descriptor.payload
    ) {
      continue;
    }
    if (nextWindows === state.floatingWindows) nextWindows = [...nextWindows];
    nextWindows[windowIndex] = {
      ...window,
      title: descriptor.title,
      kind: descriptor.kind,
      payload: descriptor.payload,
    };
    changed = true;
  }
  if (!changed) return state;

  let activeTabId = state.activeTabId;
  if (activeTabId && !dockedIds.has(activeTabId)) {
    activeTabId = nextTabs[nextTabs.length - 1]?.id;
  }
  let focusedSurface = state.focusedSurface;
  if (focusedSurface.startsWith('floating:')) {
    const focusedId = focusedSurface.slice('floating:'.length);
    if (!nextWindows.some((window) => window.id === focusedId)) {
      focusedSurface = 'workspace';
    }
  }
  return {
    ...state,
    tabs: nextTabs,
    activeTabId,
    floatingWindows: nextWindows,
    focusedSurface,
  };
}

export function workspaceReducer(
  state: WorkspaceState,
  action: WorkspaceAction,
): WorkspaceState {
  switch (action.type) {
    case 'setViewport': {
      const viewport = normalizeViewport(action.viewport);
      if (
        viewport.width === state.viewport.width &&
        viewport.height === state.viewport.height
      ) {
        return state;
      }
      return { ...state, viewport };
    }
    case 'setRightWorkspaceMode': {
      const mode = VALID_RIGHT_WORKSPACE_MODES.has(action.mode)
        ? action.mode
        : RIGHT_WORKSPACE_MODE.NONE;
      if (mode === state.rightWorkspaceMode) return state;
      return { ...state, rightWorkspaceMode: mode };
    }
    case 'addTab':
      return reduceAddTab(state, action);
    case 'updateTab':
      return reduceUpdateTab(state, action);
    case 'removeTab': {
      const hasTab = state.tabs.some((tab) => tab.id === action.tabId);
      const removedWindow = state.floatingWindows.find(
        (window) => window.tabId === action.tabId,
      );
      if (!hasTab && !removedWindow) return state;
      const tabs = state.tabs.filter((tab) => tab.id !== action.tabId);
      const floatingWindows = state.floatingWindows.filter(
        (window) => window.tabId !== action.tabId,
      );
      const activeTabId = hasTab
        ? nextActiveTabAfterRemoval(tabs, action.tabId, state.activeTabId)
        : state.activeTabId;
      const focusedSurface = removedWindow
        ? focusAfterWindowRemoval(state, removedWindow.id)
        : state.focusedSurface;
      return { ...state, tabs, activeTabId, floatingWindows, focusedSurface };
    }
    case 'activateTab': {
      const tabId =
        action.tabId && state.tabs.some((tab) => tab.id === action.tabId)
          ? action.tabId
          : action.tabId == null
            ? undefined
            : state.activeTabId;
      if (tabId === state.activeTabId) return state;
      return { ...state, activeTabId: tabId };
    }
    case 'reorderTab': {
      const from = state.tabs.findIndex((tab) => tab.id === action.tabId);
      if (from < 0) return state;
      const to = clamp(action.toIndex, 0, state.tabs.length - 1);
      if (to === from) return state;
      const tabs = [...state.tabs];
      const [moved] = tabs.splice(from, 1);
      tabs.splice(to, 0, moved);
      return { ...state, tabs };
    }
    case 'detachTab':
      return reduceDetachTab(state, action.tabId);
    case 'dockWindow':
      return reduceDockWindow(state, action);
    case 'closeWindow': {
      const index = state.floatingWindows.findIndex(
        (window) => window.id === action.windowId,
      );
      if (index < 0) return state;
      const floatingWindows = state.floatingWindows.filter(
        (window) => window.id !== action.windowId,
      );
      return {
        ...state,
        floatingWindows,
        focusedSurface: focusAfterWindowRemoval(state, action.windowId),
      };
    }
    case 'minimizeWindow': {
      const window = state.floatingWindows.find(
        (item) => item.id === action.windowId,
      );
      if (!window || window.minimized) return state;
      return {
        ...state,
        floatingWindows: state.floatingWindows.map((item) =>
          item.id === action.windowId ? { ...item, minimized: true } : item,
        ),
        focusedSurface: focusAfterWindowRemoval(state, action.windowId),
      };
    }
    case 'restoreWindow': {
      const window = state.floatingWindows.find(
        (item) => item.id === action.windowId,
      );
      if (!window) return state;
      const zIndex = Math.max(
        window.zIndex,
        nextFloatingZIndex(state.floatingWindows),
      );
      return {
        ...state,
        floatingWindows: state.floatingWindows.map((item) =>
          item.id === action.windowId
            ? { ...item, minimized: false, zIndex }
            : item,
        ),
        focusedSurface: `floating:${action.windowId}`,
      };
    }
    case 'toggleMaximizeWindow': {
      const window = state.floatingWindows.find(
        (item) => item.id === action.windowId,
      );
      if (!window) return state;
      const next = window.maximized
        ? {
            ...window,
            bounds: window.restoredBounds ?? window.bounds,
            restoredBounds: undefined,
            maximized: false,
          }
        : {
            ...window,
            restoredBounds: window.bounds,
            maximized: true,
          };
      return {
        ...state,
        floatingWindows: state.floatingWindows.map((item) =>
          item.id === action.windowId ? next : item,
        ),
      };
    }
    case 'moveWindow': {
      const window = state.floatingWindows.find(
        (item) => item.id === action.windowId,
      );
      if (!window || window.maximized) return state;
      const bounds = clampWindowPosition(
        {
          ...window.bounds,
          x: action.x,
          y: action.y,
        },
        state.viewport,
      );
      if (
        bounds.x === window.bounds.x &&
        bounds.y === window.bounds.y &&
        bounds.width === window.bounds.width &&
        bounds.height === window.bounds.height
      ) {
        return state;
      }
      return {
        ...state,
        floatingWindows: state.floatingWindows.map((item) =>
          item.id === action.windowId ? { ...item, bounds } : item,
        ),
      };
    }
    case 'resizeWindow': {
      const window = state.floatingWindows.find(
        (item) => item.id === action.windowId,
      );
      if (!window || window.maximized) return state;
      const bounds = clampWindowBounds(action.bounds, state.viewport);
      if (
        bounds.x === window.bounds.x &&
        bounds.y === window.bounds.y &&
        bounds.width === window.bounds.width &&
        bounds.height === window.bounds.height
      ) {
        return state;
      }
      return {
        ...state,
        floatingWindows: state.floatingWindows.map((item) =>
          item.id === action.windowId ? { ...item, bounds } : item,
        ),
      };
    }
    case 'focusWindow': {
      const window = state.floatingWindows.find(
        (item) => item.id === action.windowId,
      );
      if (!window) return state;
      const focus: WorkspaceFocus = `floating:${action.windowId}`;
      const highestZ = Math.max(
        FLOATING_WINDOW_Z_INDEX_BASE,
        ...state.floatingWindows.map((item) => item.zIndex),
      );
      if (state.focusedSurface === focus && window.zIndex >= highestZ) {
        return state;
      }
      const zIndex = nextFloatingZIndex(state.floatingWindows);
      return {
        ...state,
        focusedSurface: focus,
        floatingWindows: state.floatingWindows.map((item) =>
          item.id === action.windowId ? { ...item, zIndex } : item,
        ),
      };
    }
    case 'focusWorkspace': {
      if (state.focusedSurface === 'workspace') return state;
      return { ...state, focusedSurface: 'workspace' };
    }
    case 'reconcileTabs':
      return reduceReconcileTabs(state, action);
    default:
      return state;
  }
}

export function createInitialWorkspaceState(options?: {
  tabs?: WorkspaceTabDescriptor[];
  activeTabId?: string;
  floatingWindows?: WorkspaceFloatingWindow[];
  rightWorkspaceMode?: RightWorkspaceMode;
  viewport?: Partial<WorkspaceViewport>;
}): WorkspaceState {
  const tabs = options?.tabs ? [...options.tabs] : [];
  const activeTabId =
    options?.activeTabId && tabs.some((tab) => tab.id === options.activeTabId)
      ? options.activeTabId
      : undefined;
  const viewport = normalizeViewport(options?.viewport);
  const floatingWindows = options?.floatingWindows
    ? options.floatingWindows.map((window) => ({
        ...window,
        bounds: clampWindowBounds(window.bounds, viewport),
        restoredBounds: window.restoredBounds
          ? clampWindowBounds(window.restoredBounds, viewport)
          : undefined,
      }))
    : [];
  const rightWorkspaceMode = VALID_RIGHT_WORKSPACE_MODES.has(
    String(options?.rightWorkspaceMode),
  )
    ? (options?.rightWorkspaceMode as RightWorkspaceMode)
    : RIGHT_WORKSPACE_MODE.NONE;
  return {
    tabs,
    activeTabId,
    floatingWindows,
    focusedSurface: 'workspace',
    rightWorkspaceMode,
    viewport,
  };
}

export function workspaceStorageKey(scope: {
  namespace: string;
  tenantId?: string | number;
  userId?: string | number;
}): string {
  const namespace = scope.namespace || 'default';
  const tenant = scope.tenantId == null ? '0' : String(scope.tenantId);
  const user =
    scope.userId == null || scope.userId === ''
      ? 'anonymous'
      : String(scope.userId);
  return `${WORKSPACE_STORAGE_PREFIX}:${namespace}:${tenant}:${user}`;
}

export function serializeWorkspaceState(state: WorkspaceState): string {
  const persisted: PersistedWorkspaceState = {
    tabs: state.tabs,
    activeTabId: state.activeTabId,
    floatingWindows: state.floatingWindows,
    rightWorkspaceMode: state.rightWorkspaceMode,
  };
  return JSON.stringify(persisted);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeBounds(
  value: unknown,
  fallback: FloatingWindowBounds,
): FloatingWindowBounds {
  if (!isRecord(value)) return fallback;
  const x = Number(value.x);
  const y = Number(value.y);
  const width = Number(value.width);
  const height = Number(value.height);
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(width) ||
    !Number.isFinite(height)
  ) {
    return fallback;
  }
  return {
    x,
    y,
    width: Math.max(FLOATING_WINDOW_MIN_WIDTH, width),
    height: Math.max(FLOATING_WINDOW_MIN_HEIGHT, height),
  };
}

function sanitizeTab(value: unknown): WorkspaceTabDescriptor | undefined {
  if (!isRecord(value)) return undefined;
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  if (!id) return undefined;
  const kind =
    typeof value.kind === 'string' && value.kind ? value.kind : 'session';
  const title = typeof value.title === 'string' ? value.title : '';
  const payload = isRecord(value.payload) ? value.payload : {};
  return {
    id,
    kind,
    title,
    payload,
    closable: typeof value.closable === 'boolean' ? value.closable : undefined,
    detachable:
      typeof value.detachable === 'boolean' ? value.detachable : undefined,
  };
}

function sanitizeFloatingWindow(
  value: unknown,
  fallbackIndex: number,
): WorkspaceFloatingWindow | undefined {
  if (!isRecord(value)) return undefined;
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  const tabId = typeof value.tabId === 'string' ? value.tabId.trim() : '';
  if (!id || !tabId) return undefined;
  const kind =
    typeof value.kind === 'string' && value.kind ? value.kind : 'session';
  const title = typeof value.title === 'string' ? value.title : '';
  const payload = isRecord(value.payload) ? value.payload : {};
  const fallbackBounds = createDefaultFloatingBounds(undefined, fallbackIndex);
  const bounds = sanitizeBounds(value.bounds, fallbackBounds);
  const restoredBounds =
    value.restoredBounds == null
      ? undefined
      : sanitizeBounds(value.restoredBounds, bounds);
  const rawZ = Number(value.zIndex);
  const zIndex =
    Number.isFinite(rawZ) && rawZ >= FLOATING_WINDOW_Z_INDEX_BASE
      ? rawZ
      : FLOATING_WINDOW_Z_INDEX_BASE + fallbackIndex;
  return {
    id,
    tabId,
    kind,
    title,
    payload,
    bounds,
    restoredBounds,
    minimized: Boolean(value.minimized),
    maximized: Boolean(value.maximized),
    zIndex,
  };
}

export function parsePersistedWorkspaceState(
  raw: string | null | undefined,
  viewport?: Partial<WorkspaceViewport>,
): WorkspaceState | undefined {
  if (!raw) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!isRecord(parsed)) return undefined;
  const tabs: WorkspaceTabDescriptor[] = [];
  const seenTabs = new Set<string>();
  if (Array.isArray(parsed.tabs)) {
    for (const item of parsed.tabs) {
      const tab = sanitizeTab(item);
      if (!tab || seenTabs.has(tab.id)) continue;
      seenTabs.add(tab.id);
      tabs.push(tab);
    }
  }
  const floatingWindows: WorkspaceFloatingWindow[] = [];
  const seenWindowIds = new Set<string>();
  const seenWindowTabIds = new Set<string>();
  if (Array.isArray(parsed.floatingWindows)) {
    parsed.floatingWindows.forEach((item, index) => {
      const window = sanitizeFloatingWindow(item, index);
      if (!window) return;
      if (seenWindowIds.has(window.id) || seenWindowTabIds.has(window.tabId)) {
        return;
      }
      seenWindowIds.add(window.id);
      seenWindowTabIds.add(window.tabId);
      floatingWindows.push(window);
    });
  }
  const dockedTabs = tabs.filter((tab) => !seenWindowTabIds.has(tab.id));
  const activeTabId =
    typeof parsed.activeTabId === 'string' &&
    dockedTabs.some((tab) => tab.id === parsed.activeTabId)
      ? parsed.activeTabId
      : undefined;
  const rightWorkspaceMode = VALID_RIGHT_WORKSPACE_MODES.has(
    String(parsed.rightWorkspaceMode),
  )
    ? (parsed.rightWorkspaceMode as RightWorkspaceMode)
    : RIGHT_WORKSPACE_MODE.NONE;
  return createInitialWorkspaceState({
    tabs: dockedTabs,
    activeTabId,
    floatingWindows,
    rightWorkspaceMode,
    viewport,
  });
}
