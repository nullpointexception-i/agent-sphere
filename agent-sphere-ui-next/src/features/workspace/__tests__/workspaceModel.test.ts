import type { WorkspaceTabDescriptor } from '@/features/workspace/types';
import {
  FLOATING_WINDOW_DEFAULT_HEIGHT,
  FLOATING_WINDOW_DEFAULT_WIDTH,
  FLOATING_WINDOW_DESKTOP_TOP_INSET,
  FLOATING_WINDOW_MIN_HEIGHT,
  FLOATING_WINDOW_MIN_WIDTH,
  FLOATING_WINDOW_VIEWPORT_MARGIN,
  FLOATING_WINDOW_Z_INDEX_BASE,
  RIGHT_WORKSPACE_MODE,
  WORKSPACE_STORAGE_PREFIX,
} from '@/features/workspace/workspaceConstants';
import {
  boundsOverlap,
  clampWindowBounds,
  clampWindowPosition,
  createDefaultFloatingBounds,
  createInitialWorkspaceState,
  maximizedWindowBounds,
  parsePersistedWorkspaceState,
  resizeWindowBoundsByDelta,
  serializeWorkspaceState,
  type WorkspaceState,
  windowDisplayBounds,
  workspaceReducer,
  workspaceStorageKey,
} from '@/features/workspace/workspaceModel';

const VIEWPORT = { width: 1200, height: 800 };

function makeTab(
  id: string,
  patch: Partial<WorkspaceTabDescriptor> = {},
): WorkspaceTabDescriptor {
  return {
    id,
    kind: 'session',
    title: `Tab ${id}`,
    payload: { sessionId: Number(id) },
    closable: true,
    detachable: true,
    ...patch,
  };
}

function stateWithTabs(ids: string[]): WorkspaceState {
  return createInitialWorkspaceState({
    tabs: ids.map((id) => makeTab(id)),
    activeTabId: ids[0],
    viewport: VIEWPORT,
  });
}

describe('workspace layout helpers', () => {
  test('computes storage key by prefix/namespace/tenant/user', () => {
    expect(
      workspaceStorageKey({
        namespace: 'chat',
        tenantId: 3,
        userId: 'alice',
      }),
    ).toBe(`${WORKSPACE_STORAGE_PREFIX}:chat:3:alice`);
    expect(workspaceStorageKey({ namespace: 'apps' })).toBe(
      `${WORKSPACE_STORAGE_PREFIX}:apps:0:anonymous`,
    );
  });

  test('default floating bounds fit viewport and cascade', () => {
    const first = createDefaultFloatingBounds(VIEWPORT, 0);
    expect(first.width).toBe(FLOATING_WINDOW_DEFAULT_WIDTH);
    expect(first.height).toBe(FLOATING_WINDOW_DEFAULT_HEIGHT);
    expect(first.x).toBeGreaterThanOrEqual(FLOATING_WINDOW_VIEWPORT_MARGIN);
    expect(first.y).toBeGreaterThanOrEqual(FLOATING_WINDOW_VIEWPORT_MARGIN);
    expect(first.x + first.width).toBeLessThanOrEqual(
      VIEWPORT.width - FLOATING_WINDOW_VIEWPORT_MARGIN,
    );
    const second = createDefaultFloatingBounds(VIEWPORT, 1);
    expect(second.x).toBeGreaterThan(first.x);
    expect(second.y).toBeGreaterThan(first.y);
  });

  test('reserves the desktop titlebar inset for floating windows', () => {
    window.__AS_RUNTIME__ = { desktop: true };
    try {
      const maximized = maximizedWindowBounds(VIEWPORT);
      expect(maximized.y).toBe(
        FLOATING_WINDOW_VIEWPORT_MARGIN + FLOATING_WINDOW_DESKTOP_TOP_INSET,
      );
      expect(maximized.y + maximized.height).toBe(
        VIEWPORT.height - FLOATING_WINDOW_VIEWPORT_MARGIN,
      );
      const defaults = createDefaultFloatingBounds(VIEWPORT, 0);
      expect(defaults.y).toBeGreaterThanOrEqual(
        FLOATING_WINDOW_VIEWPORT_MARGIN + FLOATING_WINDOW_DESKTOP_TOP_INSET,
      );
      const clamped = clampWindowBounds(
        { x: 100, y: 0, width: 600, height: 400 },
        VIEWPORT,
      );
      expect(clamped.y).toBe(
        FLOATING_WINDOW_VIEWPORT_MARGIN + FLOATING_WINDOW_DESKTOP_TOP_INSET,
      );
    } finally {
      window.__AS_RUNTIME__ = undefined;
    }
  });

  test('clamps window position and bounds inside viewport', () => {
    const moved = clampWindowPosition(
      { x: -100, y: 9999, width: 600, height: 400 },
      VIEWPORT,
    );
    expect(moved.x).toBe(FLOATING_WINDOW_VIEWPORT_MARGIN);
    expect(moved.y).toBe(
      VIEWPORT.height - 400 - FLOATING_WINDOW_VIEWPORT_MARGIN,
    );
    const shrunk = clampWindowBounds(
      { x: 10, y: 10, width: 100, height: 100 },
      VIEWPORT,
    );
    expect(shrunk.width).toBe(FLOATING_WINDOW_MIN_WIDTH);
    expect(shrunk.height).toBe(FLOATING_WINDOW_MIN_HEIGHT);
  });

  test('resizes from each edge with minimum size', () => {
    const start = { x: 200, y: 150, width: 600, height: 400 };
    const east = resizeWindowBoundsByDelta(start, 'e', 100, 0, VIEWPORT);
    expect(east).toEqual({ x: 200, y: 150, width: 700, height: 400 });
    const westMin = resizeWindowBoundsByDelta(start, 'w', 900, 0, VIEWPORT);
    expect(westMin.width).toBe(FLOATING_WINDOW_MIN_WIDTH);
    expect(westMin.x + westMin.width).toBe(start.x + start.width);
    const north = resizeWindowBoundsByDelta(start, 'n', 0, -50, VIEWPORT);
    expect(north).toEqual({ x: 200, y: 100, width: 600, height: 450 });
    const southMin = resizeWindowBoundsByDelta(start, 's', 0, -900, VIEWPORT);
    expect(southMin.height).toBe(FLOATING_WINDOW_MIN_HEIGHT);
    const southEast = resizeWindowBoundsByDelta(start, 'se', 80, 60, VIEWPORT);
    expect(southEast).toEqual({ x: 200, y: 150, width: 680, height: 460 });
  });

  test('detects rectangle overlap only for positive intersection', () => {
    expect(
      boundsOverlap(
        { x: 0, y: 0, width: 100, height: 100 },
        { x: 50, y: 50, width: 100, height: 100 },
      ),
    ).toBe(true);
    expect(
      boundsOverlap(
        { x: 0, y: 0, width: 100, height: 100 },
        { x: 100, y: 0, width: 100, height: 100 },
      ),
    ).toBe(false);
    expect(boundsOverlap(null, { x: 0, y: 0, width: 10, height: 10 })).toBe(
      false,
    );
    expect(
      boundsOverlap(
        { x: 0, y: 0, width: 0, height: 100 },
        { x: 0, y: 0, width: 100, height: 100 },
      ),
    ).toBe(false);
  });

  test('maximized bounds preserve viewport margin', () => {
    expect(maximizedWindowBounds(VIEWPORT)).toEqual({
      x: FLOATING_WINDOW_VIEWPORT_MARGIN,
      y: FLOATING_WINDOW_VIEWPORT_MARGIN,
      width: VIEWPORT.width - FLOATING_WINDOW_VIEWPORT_MARGIN * 2,
      height: VIEWPORT.height - FLOATING_WINDOW_VIEWPORT_MARGIN * 2,
    });
    const window = {
      bounds: { x: 20, y: 20, width: 500, height: 400 },
      maximized: true,
    };
    expect(windowDisplayBounds(window, VIEWPORT)).toEqual(
      maximizedWindowBounds(VIEWPORT),
    );
  });
});

describe('workspaceReducer', () => {
  test('detachTab moves the tab into a focused floating window', () => {
    const initial = stateWithTabs(['1', '2']);
    const next = workspaceReducer(initial, { type: 'detachTab', tabId: '1' });
    expect(next.tabs.map((tab) => tab.id)).toEqual(['2']);
    expect(next.floatingWindows).toHaveLength(1);
    expect(next.floatingWindows[0].tabId).toBe('1');
    expect(next.floatingWindows[0].minimized).toBe(false);
    expect(next.floatingWindows[0].maximized).toBe(false);
    expect(next.floatingWindows[0].zIndex).toBe(FLOATING_WINDOW_Z_INDEX_BASE);
    expect(next.focusedSurface).toBe(`floating:${next.floatingWindows[0].id}`);
    expect(next.activeTabId).toBe('2');
  });

  test('detachTab ignores non-detachable tabs', () => {
    const initial = createInitialWorkspaceState({
      tabs: [makeTab('1', { detachable: false })],
      viewport: VIEWPORT,
    });
    expect(workspaceReducer(initial, { type: 'detachTab', tabId: '1' })).toBe(
      initial,
    );
  });

  test('dockWindow restores the tab and clears floating state', () => {
    const detached = workspaceReducer(stateWithTabs(['1', '2']), {
      type: 'detachTab',
      tabId: '1',
    });
    const windowId = detached.floatingWindows[0].id;
    const docked = workspaceReducer(detached, {
      type: 'dockWindow',
      windowId,
      index: 0,
    });
    expect(docked.floatingWindows).toHaveLength(0);
    expect(docked.tabs.map((tab) => tab.id)).toEqual(['1', '2']);
    expect(docked.activeTabId).toBe('1');
    expect(docked.focusedSurface).toBe('workspace');
  });

  test('focusWindow raises z-index and updates focus', () => {
    let state = stateWithTabs(['1', '2', '3']);
    state = workspaceReducer(state, { type: 'detachTab', tabId: '1' });
    state = workspaceReducer(state, { type: 'detachTab', tabId: '2' });
    const [first, second] = state.floatingWindows;
    expect(second.zIndex).toBeGreaterThan(first.zIndex);
    state = workspaceReducer(state, {
      type: 'focusWindow',
      windowId: first.id,
    });
    const raised = state.floatingWindows.find(
      (window) => window.id === first.id,
    );
    expect(state.focusedSurface).toBe(`floating:${first.id}`);
    expect(raised?.zIndex).toBeGreaterThan(second.zIndex);
    const again = workspaceReducer(state, {
      type: 'focusWindow',
      windowId: first.id,
    });
    expect(again).toBe(state);
  });

  test('minimize, restore, maximize and restore bounds', () => {
    let state = workspaceReducer(stateWithTabs(['1']), {
      type: 'detachTab',
      tabId: '1',
    });
    const windowId = state.floatingWindows[0].id;
    const originalBounds = state.floatingWindows[0].bounds;

    state = workspaceReducer(state, { type: 'minimizeWindow', windowId });
    expect(state.floatingWindows[0].minimized).toBe(true);
    expect(state.focusedSurface).toBe('workspace');
    state = workspaceReducer(state, { type: 'minimizeWindow', windowId });
    expect(state.floatingWindows[0].minimized).toBe(true);

    state = workspaceReducer(state, { type: 'restoreWindow', windowId });
    expect(state.floatingWindows[0].minimized).toBe(false);
    expect(state.focusedSurface).toBe(`floating:${windowId}`);

    state = workspaceReducer(state, { type: 'toggleMaximizeWindow', windowId });
    expect(state.floatingWindows[0].maximized).toBe(true);
    expect(state.floatingWindows[0].restoredBounds).toEqual(originalBounds);
    expect(windowDisplayBounds(state.floatingWindows[0], VIEWPORT)).toEqual(
      maximizedWindowBounds(VIEWPORT),
    );
    const movedWhileMax = workspaceReducer(state, {
      type: 'moveWindow',
      windowId,
      x: 100,
      y: 100,
    });
    expect(movedWhileMax).toBe(state);

    state = workspaceReducer(state, { type: 'toggleMaximizeWindow', windowId });
    expect(state.floatingWindows[0].maximized).toBe(false);
    expect(state.floatingWindows[0].bounds).toEqual(originalBounds);
  });

  test('moveWindow and resizeWindow clamp to viewport', () => {
    let state = workspaceReducer(stateWithTabs(['1']), {
      type: 'detachTab',
      tabId: '1',
    });
    const windowId = state.floatingWindows[0].id;
    state = workspaceReducer(state, {
      type: 'moveWindow',
      windowId,
      x: -500,
      y: 3000,
    });
    expect(state.floatingWindows[0].bounds.x).toBe(
      FLOATING_WINDOW_VIEWPORT_MARGIN,
    );
    state = workspaceReducer(state, {
      type: 'resizeWindow',
      windowId,
      bounds: { x: 10, y: 10, width: 10, height: 10 },
    });
    expect(state.floatingWindows[0].bounds.width).toBe(
      FLOATING_WINDOW_MIN_WIDTH,
    );
    expect(state.floatingWindows[0].bounds.height).toBe(
      FLOATING_WINDOW_MIN_HEIGHT,
    );
  });

  test('closeWindow and removeTab remove floating windows safely', () => {
    let state = stateWithTabs(['1', '2']);
    state = workspaceReducer(state, { type: 'detachTab', tabId: '1' });
    const windowId = state.floatingWindows[0].id;
    const closed = workspaceReducer(state, { type: 'closeWindow', windowId });
    expect(closed.floatingWindows).toHaveLength(0);
    expect(closed.focusedSurface).toBe('workspace');

    const removed = workspaceReducer(state, { type: 'removeTab', tabId: '1' });
    expect(removed.floatingWindows).toHaveLength(0);
    expect(removed.tabs.map((tab) => tab.id)).toEqual(['2']);
  });

  test('updateTab updates docked tabs and matching floating windows', () => {
    let state = stateWithTabs(['1']);
    state = workspaceReducer(state, { type: 'detachTab', tabId: '1' });
    state = workspaceReducer(state, {
      type: 'updateTab',
      tabId: '1',
      patch: { title: 'Renamed' },
    });
    expect(state.floatingWindows[0].title).toBe('Renamed');
  });

  test('reconcileTabs adds missing tabs, updates metadata and removes stale', () => {
    let state = workspaceReducer(stateWithTabs(['1', '2']), {
      type: 'detachTab',
      tabId: '2',
    });
    const next = workspaceReducer(state, {
      type: 'reconcileTabs',
      descriptors: [
        makeTab('1', { title: 'Updated 1' }),
        makeTab('2', { title: 'Updated 2' }),
        makeTab('3', { title: 'New 3' }),
      ],
    });
    state = next;
    expect(state.tabs.map((tab) => tab.id)).toEqual(['1', '3']);
    expect(state.tabs[0].title).toBe('Updated 1');
    expect(state.floatingWindows[0].title).toBe('Updated 2');
    expect(state.floatingWindows).toHaveLength(1);

    const removed = workspaceReducer(state, {
      type: 'reconcileTabs',
      descriptors: [makeTab('1')],
    });
    expect(removed.tabs.map((tab) => tab.id)).toEqual(['1']);
    expect(removed.floatingWindows).toHaveLength(0);
    expect(removed.activeTabId).toBe('1');
  });

  test('reconcileTabs does not duplicate floating tabs into docked tabs', () => {
    const state = workspaceReducer(stateWithTabs(['1']), {
      type: 'detachTab',
      tabId: '1',
    });
    const next = workspaceReducer(state, {
      type: 'reconcileTabs',
      descriptors: [makeTab('1', { title: 'Same tab' })],
    });
    expect(next === state || next.tabs.length === 0).toBe(true);
    expect(next.floatingWindows).toHaveLength(1);
    expect(next.floatingWindows[0].title).toBe('Same tab');
  });

  test('setRightWorkspaceMode validates mode', () => {
    const initial = stateWithTabs([]);
    const next = workspaceReducer(initial, {
      type: 'setRightWorkspaceMode',
      mode: RIGHT_WORKSPACE_MODE.OBSERVABILITY,
    });
    expect(next.rightWorkspaceMode).toBe('observability');
    const fallback = workspaceReducer(next, {
      type: 'setRightWorkspaceMode',
      mode: 'invalid' as never,
    });
    expect(fallback.rightWorkspaceMode).toBe('none');
  });
});

describe('workspace persistence', () => {
  test('round-trips state through serialization', () => {
    let state = workspaceReducer(stateWithTabs(['1', '2']), {
      type: 'detachTab',
      tabId: '2',
    });
    state = workspaceReducer(state, {
      type: 'setRightWorkspaceMode',
      mode: 'observability',
    });
    const raw = serializeWorkspaceState(state);
    const parsed = parsePersistedWorkspaceState(raw, VIEWPORT);
    expect(parsed?.tabs.map((tab) => tab.id)).toEqual(['1']);
    expect(parsed?.activeTabId).toBe('1');
    expect(parsed?.floatingWindows).toHaveLength(1);
    expect(parsed?.floatingWindows[0].tabId).toBe('2');
    expect(parsed?.floatingWindows[0].bounds).toEqual(
      state.floatingWindows[0].bounds,
    );
    expect(parsed?.rightWorkspaceMode).toBe('observability');
  });

  test('drops invalid data and returns undefined for broken JSON', () => {
    expect(parsePersistedWorkspaceState('not-json')).toBeUndefined();
    expect(parsePersistedWorkspaceState('[]')).toBeUndefined();
    const parsed = parsePersistedWorkspaceState(
      JSON.stringify({
        tabs: [
          { id: '1', kind: 'session', title: 'One', payload: {} },
          { id: '1', kind: 'session', title: 'Duplicate', payload: {} },
          { id: '', title: 'Bad' },
        ],
        floatingWindows: [
          {
            id: 'fw-2',
            tabId: '2',
            kind: 'session',
            title: 'Two',
            payload: {},
            bounds: { x: 40, y: 50, width: 600, height: 400 },
            minimized: true,
            maximized: false,
            zIndex: 10,
          },
          {
            id: 'fw-2',
            tabId: '3',
            bounds: { x: 0, y: 0, width: 10, height: 10 },
          },
        ],
        rightWorkspaceMode: 'unknown',
      }),
      VIEWPORT,
    );
    expect(parsed?.tabs.map((tab) => tab.id)).toEqual(['1']);
    expect(parsed?.floatingWindows).toHaveLength(1);
    expect(parsed?.floatingWindows[0].zIndex).toBe(
      FLOATING_WINDOW_Z_INDEX_BASE,
    );
    expect(parsed?.floatingWindows[0].minimized).toBe(true);
    expect(parsed?.rightWorkspaceMode).toBe('none');
  });
});
