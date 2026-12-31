import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  FloatingWindowBounds,
  RightWorkspaceMode,
  WorkspaceFloatingWindow,
  WorkspaceFocus,
  WorkspaceTabDescriptor,
  WorkspaceViewport,
} from './types';
import {
  boundsOverlap,
  createInitialWorkspaceState,
  isPointInBounds,
  isWorkspaceCompact,
  normalizeViewport,
  type WorkspaceAction,
  type WorkspaceState,
  windowDisplayBounds,
  workspaceReducer,
  workspaceStorageKey,
} from './workspaceModel';
import {
  loadWorkspaceState,
  resolveWorkspaceStorage,
  saveWorkspaceState,
  type WorkspaceStorageKind,
} from './workspaceStorage';

export interface WorkspaceProviderProps {
  namespace: string;
  tenantId?: string | number;
  userId?: string | number;
  storage?: WorkspaceStorageKind;
  persist?: boolean;
  initialTabs?: WorkspaceTabDescriptor[];
  initialActiveTabId?: string;
  initialRightWorkspaceMode?: RightWorkspaceMode;
  onTabDetached?: (
    tab: WorkspaceTabDescriptor,
    window: WorkspaceFloatingWindow,
    state: WorkspaceState,
  ) => void;
  onWindowClosed?: (
    window: WorkspaceFloatingWindow,
    state: WorkspaceState,
  ) => void;
  onWindowDocked?: (
    window: WorkspaceFloatingWindow,
    tab: WorkspaceTabDescriptor,
    state: WorkspaceState,
  ) => void;
  onTabClosed?: (tab: WorkspaceTabDescriptor, state: WorkspaceState) => void;
  children: ReactNode;
}

export interface WorkspaceContextValue {
  state: WorkspaceState;
  tabs: WorkspaceTabDescriptor[];
  activeTabId?: string;
  floatingWindows: WorkspaceFloatingWindow[];
  focusedSurface: WorkspaceFocus;
  rightWorkspaceMode: RightWorkspaceMode;
  viewport: WorkspaceViewport;
  compact: boolean;
  overlapByWindow: Record<string, boolean>;
  isRightWorkspaceDimmed: boolean;
  isWindowDimmed: (windowId: string) => boolean;
  addTab: (tab: WorkspaceTabDescriptor, activate?: boolean) => void;
  updateTab: (
    tabId: string,
    patch: Partial<
      Pick<
        WorkspaceTabDescriptor,
        'title' | 'icon' | 'payload' | 'closable' | 'detachable' | 'kind'
      >
    >,
  ) => void;
  removeTab: (tabId: string) => void;
  activateTab: (tabId?: string) => void;
  reorderTab: (tabId: string, toIndex: number) => void;
  reconcileTabs: (
    descriptors: WorkspaceTabDescriptor[],
    keepTabIds?: string[],
  ) => void;
  detachTab: (tabId: string) => WorkspaceFloatingWindow | undefined;
  dockWindow: (
    windowId: string,
    index?: number,
  ) => WorkspaceTabDescriptor | undefined;
  closeWindow: (windowId: string) => void;
  closeTab: (tabId: string) => void;
  minimizeWindow: (windowId: string) => void;
  restoreWindow: (windowId: string) => void;
  toggleMaximizeWindow: (windowId: string) => void;
  moveWindow: (windowId: string, x: number, y: number) => void;
  resizeWindow: (windowId: string, bounds: FloatingWindowBounds) => void;
  focusWindow: (windowId: string) => void;
  focusWorkspace: () => void;
  setRightWorkspaceMode: (mode: RightWorkspaceMode) => void;
  registerRightWorkspace: (element: HTMLElement | null) => void;
  registerTabStripElement: (element: HTMLElement | null) => void;
  isPointInTabStrip: (x: number, y: number) => boolean;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(
  undefined,
);

function readViewport(): WorkspaceViewport {
  if (typeof window === 'undefined') return normalizeViewport();
  return normalizeViewport({
    width: window.innerWidth,
    height: window.innerHeight,
  });
}

function sameRect(
  a: FloatingWindowBounds | null,
  b: FloatingWindowBounds,
): boolean {
  if (!a) return false;
  return (
    a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
  );
}

export function WorkspaceProvider({
  namespace,
  tenantId,
  userId,
  storage: preferredStorage = 'local',
  persist = true,
  initialTabs,
  initialActiveTabId,
  initialRightWorkspaceMode,
  onTabDetached,
  onWindowClosed,
  onWindowDocked,
  onTabClosed,
  children,
}: WorkspaceProviderProps) {
  const storageKey = useMemo(
    () => workspaceStorageKey({ namespace, tenantId, userId }),
    [namespace, tenantId, userId],
  );
  const storage = useMemo(
    () => resolveWorkspaceStorage(preferredStorage),
    [preferredStorage],
  );
  const [state, setState] = useState<WorkspaceState>(() => {
    const viewport = readViewport();
    if (persist) {
      const loaded = loadWorkspaceState(storage, storageKey, viewport);
      if (loaded) return loaded;
    }
    return createInitialWorkspaceState({
      tabs: initialTabs,
      activeTabId: initialActiveTabId,
      rightWorkspaceMode: initialRightWorkspaceMode,
      viewport,
    });
  });
  const stateRef = useRef(state);
  stateRef.current = state;

  const callbacksRef = useRef({
    onTabDetached,
    onWindowClosed,
    onWindowDocked,
    onTabClosed,
  });
  callbacksRef.current = {
    onTabDetached,
    onWindowClosed,
    onWindowDocked,
    onTabClosed,
  };

  const commit = useCallback(
    (action: WorkspaceAction): WorkspaceState => {
      const previous = stateRef.current;
      const next = workspaceReducer(previous, action);
      if (next !== previous) {
        stateRef.current = next;
        // Persist synchronously before callbacks/route changes can unmount the provider.
        if (persist) saveWorkspaceState(storage, storageKey, next);
        setState(next);
      }
      return next;
    },
    [persist, storage, storageKey],
  );

  const addTab = useCallback(
    (tab: WorkspaceTabDescriptor, activate?: boolean) => {
      commit({ type: 'addTab', tab, activate });
    },
    [commit],
  );

  const updateTab = useCallback(
    (
      tabId: string,
      patch: Partial<
        Pick<
          WorkspaceTabDescriptor,
          'title' | 'icon' | 'payload' | 'closable' | 'detachable' | 'kind'
        >
      >,
    ) => {
      commit({ type: 'updateTab', tabId, patch });
    },
    [commit],
  );

  const removeTab = useCallback(
    (tabId: string) => {
      commit({ type: 'removeTab', tabId });
    },
    [commit],
  );

  const activateTab = useCallback(
    (tabId?: string) => {
      commit({ type: 'activateTab', tabId });
    },
    [commit],
  );

  const reorderTab = useCallback(
    (tabId: string, toIndex: number) => {
      commit({ type: 'reorderTab', tabId, toIndex });
    },
    [commit],
  );

  const reconcileTabs = useCallback(
    (descriptors: WorkspaceTabDescriptor[], keepTabIds?: string[]) => {
      commit({ type: 'reconcileTabs', descriptors, keepTabIds });
    },
    [commit],
  );

  const detachTab = useCallback(
    (tabId: string): WorkspaceFloatingWindow | undefined => {
      const previous = stateRef.current;
      if (isWorkspaceCompact(previous.viewport)) return undefined;
      const tab = previous.tabs.find((item) => item.id === tabId);
      if (!tab || tab.detachable === false) return undefined;
      const next = commit({ type: 'detachTab', tabId });
      if (next === previous) return undefined;
      const window = next.floatingWindows.find((item) => item.tabId === tabId);
      if (!window) return undefined;
      callbacksRef.current.onTabDetached?.(tab, window, next);
      return window;
    },
    [commit],
  );

  const dockWindow = useCallback(
    (windowId: string, index?: number) => {
      const previous = stateRef.current;
      const window = previous.floatingWindows.find(
        (item) => item.id === windowId,
      );
      if (!window) return undefined;
      const next = commit({ type: 'dockWindow', windowId, index });
      if (next === previous) return undefined;
      const tab = next.tabs.find((item) => item.id === window.tabId);
      if (tab) callbacksRef.current.onWindowDocked?.(window, tab, next);
      return tab;
    },
    [commit],
  );

  const closeWindow = useCallback(
    (windowId: string) => {
      const previous = stateRef.current;
      const window = previous.floatingWindows.find(
        (item) => item.id === windowId,
      );
      if (!window) return;
      const next = commit({ type: 'closeWindow', windowId });
      if (next === previous) return;
      callbacksRef.current.onWindowClosed?.(window, next);
    },
    [commit],
  );

  const closeTab = useCallback(
    (tabId: string) => {
      const previous = stateRef.current;
      const tab = previous.tabs.find((item) => item.id === tabId);
      if (!tab) return;
      const next = commit({ type: 'removeTab', tabId });
      if (next === previous) return;
      callbacksRef.current.onTabClosed?.(tab, next);
    },
    [commit],
  );

  const minimizeWindow = useCallback(
    (windowId: string) => {
      commit({ type: 'minimizeWindow', windowId });
    },
    [commit],
  );

  const restoreWindow = useCallback(
    (windowId: string) => {
      commit({ type: 'restoreWindow', windowId });
    },
    [commit],
  );

  const toggleMaximizeWindow = useCallback(
    (windowId: string) => {
      commit({ type: 'toggleMaximizeWindow', windowId });
    },
    [commit],
  );

  const moveWindow = useCallback(
    (windowId: string, x: number, y: number) => {
      commit({ type: 'moveWindow', windowId, x, y });
    },
    [commit],
  );

  const resizeWindow = useCallback(
    (windowId: string, bounds: FloatingWindowBounds) => {
      commit({ type: 'resizeWindow', windowId, bounds });
    },
    [commit],
  );

  const focusWindow = useCallback(
    (windowId: string) => {
      commit({ type: 'focusWindow', windowId });
    },
    [commit],
  );

  const focusWorkspace = useCallback(() => {
    commit({ type: 'focusWorkspace' });
  }, [commit]);

  const setRightWorkspaceMode = useCallback(
    (mode: RightWorkspaceMode) => {
      commit({ type: 'setRightWorkspaceMode', mode });
    },
    [commit],
  );

  // Viewport tracking.
  useEffect(() => {
    const handleResize = () => {
      commit({ type: 'setViewport', viewport: readViewport() });
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, [commit]);

  // Persistence.
  useEffect(() => {
    if (!persist) return;
    saveWorkspaceState(storage, storageKey, state);
  }, [state, persist, storage, storageKey]);

  // Right workspace overlap tracking.
  const rightElementRef = useRef<HTMLElement | null>(null);
  const rightObserverRef = useRef<ResizeObserver | null>(null);
  const tabStripElementRef = useRef<HTMLElement | null>(null);
  const [rightRect, setRightRect] = useState<FloatingWindowBounds | null>(null);

  const measureRightWorkspace = useCallback(() => {
    const element = rightElementRef.current;
    if (!element) {
      setRightRect((previous) => (previous === null ? previous : null));
      return;
    }
    const rect = element.getBoundingClientRect();
    const next: FloatingWindowBounds = {
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height,
    };
    setRightRect((previous) => (sameRect(previous, next) ? previous : next));
  }, []);

  const registerRightWorkspace = useCallback(
    (element: HTMLElement | null) => {
      if (rightObserverRef.current) {
        rightObserverRef.current.disconnect();
        rightObserverRef.current = null;
      }
      rightElementRef.current = element;
      measureRightWorkspace();
      if (element && typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => measureRightWorkspace());
        observer.observe(element);
        rightObserverRef.current = observer;
      }
    },
    [measureRightWorkspace],
  );

  useEffect(() => {
    return () => {
      rightObserverRef.current?.disconnect();
      rightObserverRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (rightElementRef.current) measureRightWorkspace();
  }, [
    state.tabs,
    state.floatingWindows,
    state.viewport,
    measureRightWorkspace,
  ]);

  useEffect(() => {
    window.addEventListener('resize', measureRightWorkspace);
    return () => window.removeEventListener('resize', measureRightWorkspace);
  }, [measureRightWorkspace]);

  const registerTabStripElement = useCallback((element: HTMLElement | null) => {
    tabStripElementRef.current = element;
  }, []);

  const isPointInTabStrip = useCallback((x: number, y: number) => {
    const element = tabStripElementRef.current;
    if (!element) return false;
    const rect = element.getBoundingClientRect();
    return isPointInBounds(x, y, rect);
  }, []);

  const overlapByWindow = useMemo(() => {
    const result: Record<string, boolean> = {};
    for (const window of state.floatingWindows) {
      if (window.minimized) {
        result[window.id] = false;
        continue;
      }
      const displayBounds = windowDisplayBounds(window, state.viewport);
      result[window.id] = boundsOverlap(displayBounds, rightRect);
    }
    return result;
  }, [state.floatingWindows, state.viewport, rightRect]);

  const hasOverlappingWindow = Object.values(overlapByWindow).some(Boolean);
  const isRightWorkspaceDimmed =
    hasOverlappingWindow && state.focusedSurface !== 'workspace';

  const isWindowDimmed = useCallback(
    (windowId: string) =>
      Boolean(overlapByWindow[windowId]) &&
      state.focusedSurface !== `floating:${windowId}`,
    [overlapByWindow, state.focusedSurface],
  );

  const value: WorkspaceContextValue = useMemo(
    () => ({
      state,
      tabs: state.tabs,
      activeTabId: state.activeTabId,
      floatingWindows: state.floatingWindows,
      focusedSurface: state.focusedSurface,
      rightWorkspaceMode: state.rightWorkspaceMode,
      viewport: state.viewport,
      compact: isWorkspaceCompact(state.viewport),
      overlapByWindow,
      isRightWorkspaceDimmed,
      isWindowDimmed,
      addTab,
      updateTab,
      removeTab,
      activateTab,
      reorderTab,
      reconcileTabs,
      detachTab,
      dockWindow,
      closeWindow,
      closeTab,
      minimizeWindow,
      restoreWindow,
      toggleMaximizeWindow,
      moveWindow,
      resizeWindow,
      focusWindow,
      focusWorkspace,
      setRightWorkspaceMode,
      registerRightWorkspace,
      registerTabStripElement,
      isPointInTabStrip,
    }),
    [
      state,
      overlapByWindow,
      isRightWorkspaceDimmed,
      isWindowDimmed,
      addTab,
      updateTab,
      removeTab,
      activateTab,
      reorderTab,
      reconcileTabs,
      detachTab,
      dockWindow,
      closeWindow,
      closeTab,
      minimizeWindow,
      restoreWindow,
      toggleMaximizeWindow,
      moveWindow,
      resizeWindow,
      focusWindow,
      focusWorkspace,
      setRightWorkspaceMode,
      registerRightWorkspace,
      registerTabStripElement,
      isPointInTabStrip,
    ],
  );

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('useWorkspace must be used inside WorkspaceProvider');
  }
  return context;
}

export function useOptionalWorkspace(): WorkspaceContextValue | undefined {
  return useContext(WorkspaceContext);
}
