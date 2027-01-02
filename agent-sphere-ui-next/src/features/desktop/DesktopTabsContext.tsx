import { getAllLocales, getIntl } from '@umijs/max';
import { App as AntdApp } from 'antd';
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
import type { DesktopBridgeTab } from '@/utils/desktopBridge';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { useDesktopOverlayOcclusion } from '@/utils/desktopOverlay';
import { getDesktopWindowId } from '@/utils/runtimeEnv';
import {
  DESKTOP_ERROR_INVALID_BOOKMARK_URL,
  DESKTOP_ERROR_INVALID_URL,
} from './desktopBrowserModel';

type IntlLike = ReturnType<typeof getIntl>;

function translate(
  intl: IntlLike,
  id: string,
  values?: Record<string, string | number>,
): string {
  return intl.formatMessage({ id }, values);
}

function matchesLocalizedLabel(
  intl: IntlLike,
  ids: readonly string[],
  value?: string,
): boolean {
  if (!value) return false;
  if (ids.some((id) => intl.formatMessage({ id }) === value)) return true;
  for (const locale of getAllLocales()) {
    const localeIntl = getIntl(locale);
    if (ids.some((id) => localeIntl.formatMessage({ id }) === value)) {
      return true;
    }
  }
  return false;
}

function rawErrorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const record = error as { message?: unknown; error?: unknown };
    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message;
    }
    if (typeof record.error === 'string' && record.error.trim()) {
      return record.error;
    }
  }
  return error instanceof Error ? error.message : '';
}

export function desktopErrorMessage(intl: IntlLike, error: unknown): string {
  let raw = rawErrorMessage(error).trim();
  if (raw) {
    if (raw.includes(DESKTOP_ERROR_INVALID_URL)) {
      return translate(intl, 'desktop.browser.invalidUrl');
    }
    if (raw.includes(DESKTOP_ERROR_INVALID_BOOKMARK_URL)) {
      return translate(intl, 'desktop.browser.invalidBookmarkUrl');
    }
    const networkCode = raw.match(/ERR_[A-Z0-9_]+/)?.[0];
    if (networkCode) {
      return translate(intl, 'desktop.browser.loadFailed', {
        reason: networkCode,
      });
    }
    raw = raw
      .replace(/^Error invoking remote method '[^']+':\s*/i, '')
      .replace(/^Error:\s*/i, '')
      .trim();
    if (raw) return raw;
  }
  return translate(intl, 'desktop.common.unknownError');
}

export function desktopTabLabel(tab: DesktopBridgeTab, intl: IntlLike): string {
  if (tab.kind === 'CONSOLE') {
    return translate(intl, 'desktop.nav.console');
  }
  if (tab.kind === 'LOCAL_DIRECTORY') {
    return (
      tab.directoryName || translate(intl, 'desktop.browser.localDirectory')
    );
  }
  if (tab.kind === 'LOCAL_FILE') {
    return tab.fileName || translate(intl, 'desktop.browser.localFile');
  }
  if (tab.kind === 'BROWSER') {
    if (
      tab.blank ||
      !tab.title ||
      matchesLocalizedLabel(intl, ['desktop.browser.newTab'], tab.title)
    ) {
      return translate(intl, 'desktop.browser.newTab');
    }
    if (matchesLocalizedLabel(intl, ['desktop.browser.agentTab'], tab.title)) {
      return translate(intl, 'desktop.browser.agentTab');
    }
  }
  return tab.title || translate(intl, 'desktop.browser.newTab');
}

export interface DesktopBrowserActivationEvent {
  sessionId?: number | null;
  tabId?: string;
  sourceWindowId?: number | null;
}

export function browserSessionKey(sessionId?: number | null): string {
  return sessionId != null ? String(sessionId) : 'global';
}

export interface DesktopTabsContextValue {
  /** True only when the Electron desktop tabs bridge is available. */
  enabled: boolean;
  tabs: DesktopBridgeTab[];
  activeTabId: string;
  activeTabIdBySession: Record<string, string>;
  activeTab?: DesktopBridgeTab;
  activeBrowserTab: DesktopBridgeTab | null;
  /** True while a non-console desktop tab is active and the aux pane is split out. */
  browserSplitActive: boolean;
  /** True when the host layout has no docked sessions and wants the aux pane full-width. */
  consoleCollapsed: boolean;
  /** Where the active desktop browser surface is hosted. */
  browserHost: 'main' | 'chat' | 'floating' | 'external';
  /** Floating window id owning the browser dock while browserHost is floating. */
  browserHostWindowId: string | null;
  /** True while a DOM floating window overlaps the native browser view. */
  browserOccluded: boolean;
  createBrowserTab(options?: {
    url?: string;
    sessionId?: number;
  }): Promise<DesktopBridgeTab | null>;
  createLocalDirectory(): Promise<DesktopBridgeTab | null>;
  openWorkspaceDirectory(sessionId?: number): Promise<DesktopBridgeTab | null>;
  createLocalFile(): Promise<DesktopBridgeTab[]>;
  activateTab(tabId: string, sessionId?: number): Promise<void>;
  closeTab(tabId: string, sessionId?: number): Promise<void>;
  /** Activate the console tab, leaving the browser split layout. */
  showConsole(sessionId?: number): Promise<void>;
  releaseSession(sessionId: number): Promise<void>;
  setBrowserVisibility(visible: boolean): Promise<void>;
  setBrowserOcclusion(occluded: boolean): Promise<void>;
  setConsoleCollapsed(collapsed: boolean): void;
  setBrowserHost(
    host: 'main' | 'chat' | 'floating' | 'external',
    windowId?: string,
  ): void;
  /** Subscribe to browser/local tab activation (new tab, toolbar click, agent-created tab). */
  onBrowserActivated(
    listener: (event?: DesktopBrowserActivationEvent) => void,
  ): () => void;
}

const DISABLED_DESKTOP_TABS: DesktopTabsContextValue = {
  enabled: false,
  tabs: [],
  activeTabId: 'console',
  activeTabIdBySession: {},
  activeTab: undefined,
  activeBrowserTab: null,
  browserSplitActive: false,
  consoleCollapsed: false,
  browserHost: 'main',
  browserHostWindowId: null,
  browserOccluded: false,
  createBrowserTab: async () => null,
  createLocalDirectory: async () => null,
  openWorkspaceDirectory: async () => null,
  createLocalFile: async () => [],
  activateTab: async () => undefined,
  closeTab: async () => undefined,
  showConsole: async () => undefined,
  releaseSession: async () => undefined,
  setBrowserVisibility: async () => undefined,
  setBrowserOcclusion: async () => undefined,
  setConsoleCollapsed: () => undefined,
  setBrowserHost: () => undefined,
  onBrowserActivated: () => () => undefined,
};

export const DesktopTabsContext = createContext<DesktopTabsContextValue>(
  DISABLED_DESKTOP_TABS,
);

export function useDesktopTabs(): DesktopTabsContextValue {
  return useContext(DesktopTabsContext);
}

export function DesktopTabsProvider({ children }: { children: ReactNode }) {
  const bridge = getDesktopBridge();
  const tabsApi = bridge?.tabs;
  const browserApi = bridge?.browser;
  const enabled = Boolean(bridge && tabsApi && browserApi);
  const { message } = AntdApp.useApp();
  const [tabs, setTabs] = useState<DesktopBridgeTab[]>([]);
  const [activeTabId, setActiveTabId] = useState('console');
  const [activeTabIdBySession, setActiveTabIdBySession] = useState<
    Record<string, string>
  >({});
  const [pendingActivationEvents, setPendingActivationEvents] = useState<
    DesktopBrowserActivationEvent[]
  >([]);
  const [consoleCollapsed, setConsoleCollapsedState] = useState(false);
  const [browserHost, setBrowserHostState] = useState<
    'main' | 'chat' | 'floating' | 'external'
  >('main');
  const [browserHostWindowId, setBrowserHostWindowId] = useState<string | null>(
    null,
  );
  const [manualBrowserOccluded, setManualBrowserOccluded] = useState(false);
  const overlayBrowserOccluded = useDesktopOverlayOcclusion();
  const browserOccluded = manualBrowserOccluded || overlayBrowserOccluded;
  const listenersRef = useRef<
    Set<(event?: DesktopBrowserActivationEvent) => void>
  >(new Set());
  const previousActiveRef = useRef('console');
  const activeTabIdRef = useRef('console');
  const previousSessionActiveRef = useRef<Record<string, string>>({});
  const pendingSourceRef = useRef<{
    activeTabId: string;
    sourceWindowId: number | null;
  } | null>(null);
  const browserPresentedRef = useRef(false);

  useEffect(() => {
    if (!enabled || !tabsApi) return;
    let alive = true;
    const apply = (state: {
      tabs: DesktopBridgeTab[];
      activeTabId: string;
      activeTabIdBySession?: Record<string, string>;
      sourceWindowId?: number | null;
    }) => {
      if (!alive) return;
      const nextTabs = state.tabs || [];
      const nextActive = state.activeTabId || 'console';
      const nextSessionMap = state.activeTabIdBySession || {};
      const sessionEvents: DesktopBrowserActivationEvent[] = [];
      for (const [key, tabId] of Object.entries(nextSessionMap)) {
        if (previousSessionActiveRef.current[key] === tabId) continue;
        if (!tabId || tabId === 'console') continue;
        const tab = nextTabs.find((item) => item.id === tabId);
        if (tab?.kind !== 'BROWSER') continue;
        const numericSession =
          key !== 'global' && Number.isFinite(Number(key)) ? Number(key) : null;
        sessionEvents.push({
          sessionId: numericSession,
          tabId,
          sourceWindowId: state.sourceWindowId ?? null,
        });
      }
      previousSessionActiveRef.current = { ...nextSessionMap };
      if (sessionEvents.length) {
        setPendingActivationEvents((previous) => [
          ...previous,
          ...sessionEvents,
        ]);
      }
      if (nextActive !== activeTabIdRef.current) {
        activeTabIdRef.current = nextActive;
        pendingSourceRef.current = {
          activeTabId: nextActive,
          sourceWindowId: state.sourceWindowId ?? null,
        };
        const ownWindowId = getDesktopWindowId();
        if (
          nextActive !== 'console' &&
          state.sourceWindowId != null &&
          ownWindowId != null &&
          state.sourceWindowId !== ownWindowId
        ) {
          // Another renderer window (for example a popout) owns this tab.
          setBrowserHostState('external');
          setBrowserHostWindowId(null);
        }
      }
      setTabs(nextTabs);
      setActiveTabId(nextActive);
      setActiveTabIdBySession(nextSessionMap);
    };
    void Promise.all([
      tabsApi.list(),
      tabsApi.active(),
      tabsApi.activeBySession?.() ?? Promise.resolve({}),
    ])
      .then(([list, activeId, activeMap]) => {
        if (!alive) return;
        activeTabIdRef.current = activeId || 'console';
        pendingSourceRef.current = null;
        const nextMap = activeMap || {};
        previousSessionActiveRef.current = { ...nextMap };
        setTabs(list || []);
        setActiveTabId(activeId || 'console');
        setActiveTabIdBySession(nextMap);
      })
      .catch(() => undefined);
    const off = tabsApi.onChanged(apply);
    return () => {
      alive = false;
      off?.();
    };
  }, [enabled, tabsApi]);

  useEffect(() => {
    if (!pendingActivationEvents.length) return;
    const events = pendingActivationEvents;
    setPendingActivationEvents([]);
    for (const event of events) {
      for (const listener of Array.from(listenersRef.current)) {
        try {
          listener(event);
        } catch {
          // Listeners are best-effort notifications; never break tab state.
        }
      }
    }
  }, [pendingActivationEvents]);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) || tabs[0],
    [tabs, activeTabId],
  );
  const activeBrowserTab = activeTab?.kind === 'BROWSER' ? activeTab : null;
  const browserSplitActive = Boolean(
    enabled && activeTab && activeTab.kind !== 'CONSOLE',
  );
  browserPresentedRef.current = browserSplitActive;

  useEffect(() => {
    if (!enabled || !tabsApi?.setBrowserVisibility) return;
    void Promise.resolve(
      tabsApi.setBrowserVisibility(browserSplitActive),
    ).catch(() => undefined);
  }, [enabled, tabsApi, browserSplitActive, activeTabId]);

  useEffect(() => {
    const previous = previousActiveRef.current;
    if (previous === activeTabId) return;
    previousActiveRef.current = activeTabId;
    if (activeTabId === 'console') return;
    const pending = pendingSourceRef.current;
    const sourceWindowId =
      pending?.activeTabId === activeTabId ? pending.sourceWindowId : null;
    if (activeTab?.kind === 'BROWSER' && activeTab.sessionId != null) {
      // Session-scoped browser activations are delivered through activeTabIdBySession.
      return;
    }
    const event: DesktopBrowserActivationEvent = {
      sessionId: activeTab?.sessionId ?? null,
      tabId: activeTabId,
      sourceWindowId,
    };
    for (const listener of Array.from(listenersRef.current)) {
      try {
        listener(event);
      } catch {
        // Listeners are best-effort notifications; never break tab state.
      }
    }
  }, [activeTabId, activeTab]);

  const applyOcclusion = useCallback((occluded: boolean) => {
    setManualBrowserOccluded(occluded);
  }, []);

  useEffect(() => {
    if (!enabled || !tabsApi) return;
    try {
      if (tabsApi.setBrowserOcclusion) {
        void Promise.resolve(
          tabsApi.setBrowserOcclusion(browserOccluded),
        ).catch(() => undefined);
      } else if (tabsApi.setBrowserVisibility) {
        // Older desktop builds only expose visibility control.
        void Promise.resolve(
          tabsApi.setBrowserVisibility(
            browserOccluded ? false : browserPresentedRef.current,
          ),
        ).catch(() => undefined);
      }
    } catch {
      // Best-effort: occlusion only affects the native browser layer.
    }
  }, [enabled, tabsApi, browserOccluded]);

  useEffect(() => {
    if (browserSplitActive || !manualBrowserOccluded) return;
    applyOcclusion(false);
  }, [browserSplitActive, manualBrowserOccluded, applyOcclusion]);

  useEffect(() => {
    if (browserSplitActive || browserHost !== 'external') return;
    setBrowserHostState('main');
    setBrowserHostWindowId(null);
  }, [browserHost, browserSplitActive]);

  const createBrowserTab = useCallback(
    async (options?: { url?: string; sessionId?: number }) => {
      if (!enabled || !tabsApi) return null;
      try {
        const created = await tabsApi.createBrowser(
          options && Object.keys(options).length ? options : undefined,
        );
        applyOcclusion(false);
        return created ?? null;
      } catch (error) {
        message.error(desktopErrorMessage(getIntl(), error));
        return null;
      }
    },
    [enabled, tabsApi, applyOcclusion, message],
  );

  const createLocalDirectory = useCallback(async () => {
    if (!enabled || !tabsApi) return null;
    try {
      const created = await tabsApi.createLocalDirectory();
      applyOcclusion(false);
      return created ?? null;
    } catch (error) {
      message.error(desktopErrorMessage(getIntl(), error));
      return null;
    }
  }, [enabled, tabsApi, applyOcclusion, message]);

  const openWorkspaceDirectory = useCallback(
    async (sessionId?: number) => {
      if (!enabled || !tabsApi?.openWorkspaceDirectory) return null;
      try {
        const created = await tabsApi.openWorkspaceDirectory(sessionId);
        applyOcclusion(false);
        return created ?? null;
      } catch (error) {
        message.error(desktopErrorMessage(getIntl(), error));
        return null;
      }
    },
    [enabled, tabsApi, applyOcclusion, message],
  );

  const createLocalFile = useCallback(async () => {
    if (!enabled || !tabsApi) return [];
    try {
      const created = await tabsApi.createLocalFile();
      applyOcclusion(false);
      return created || [];
    } catch (error) {
      message.error(desktopErrorMessage(getIntl(), error));
      return [];
    }
  }, [enabled, tabsApi, applyOcclusion, message]);

  const activateTab = useCallback(
    async (tabId: string, sessionId?: number) => {
      if (!enabled || !tabsApi) return;
      try {
        if (sessionId != null) await tabsApi.activate(tabId, sessionId);
        else await tabsApi.activate(tabId);
        applyOcclusion(false);
      } catch (error) {
        message.error(desktopErrorMessage(getIntl(), error));
      }
    },
    [enabled, tabsApi, applyOcclusion, message],
  );

  const closeTab = useCallback(
    async (tabId: string, sessionId?: number) => {
      if (!enabled || !tabsApi) return;
      try {
        if (sessionId != null) await tabsApi.close(tabId, sessionId);
        else await tabsApi.close(tabId);
      } catch (error) {
        message.error(desktopErrorMessage(getIntl(), error));
      }
    },
    [enabled, tabsApi, message],
  );

  const showConsole = useCallback(
    async (sessionId?: number) => {
      if (!enabled || !tabsApi) return;
      try {
        if (sessionId != null) await tabsApi.activate('console', sessionId);
        else await tabsApi.activate('console');
        applyOcclusion(false);
      } catch (error) {
        message.error(desktopErrorMessage(getIntl(), error));
      }
    },
    [enabled, tabsApi, applyOcclusion, message],
  );

  const releaseSession = useCallback(
    async (sessionId: number) => {
      if (!enabled || !tabsApi?.releaseSession) return;
      try {
        await tabsApi.releaseSession(sessionId);
        applyOcclusion(false);
      } catch (error) {
        message.error(desktopErrorMessage(getIntl(), error));
      }
    },
    [enabled, tabsApi, applyOcclusion, message],
  );

  const setBrowserVisibility = useCallback(
    async (visible: boolean) => {
      if (!enabled || !tabsApi?.setBrowserVisibility) return;
      try {
        await tabsApi.setBrowserVisibility(visible);
      } catch {
        // Best-effort: older desktop builds may not support visibility control.
      }
    },
    [enabled, tabsApi],
  );

  const setBrowserOcclusion = useCallback(
    async (occluded: boolean) => {
      applyOcclusion(occluded);
    },
    [applyOcclusion],
  );

  const setConsoleCollapsed = useCallback((collapsed: boolean) => {
    setConsoleCollapsedState(Boolean(collapsed));
  }, []);

  const setBrowserHost = useCallback(
    (host: 'main' | 'chat' | 'floating' | 'external', windowId?: string) => {
      setBrowserHostState(host);
      setBrowserHostWindowId(host === 'floating' ? (windowId ?? null) : null);
    },
    [],
  );

  const onBrowserActivated = useCallback(
    (listener: (event?: DesktopBrowserActivationEvent) => void) => {
      listenersRef.current.add(listener);
      return () => {
        listenersRef.current.delete(listener);
      };
    },
    [],
  );

  const value = useMemo<DesktopTabsContextValue>(
    () => ({
      enabled,
      tabs,
      activeTabId,
      activeTabIdBySession,
      activeTab,
      activeBrowserTab,
      browserSplitActive,
      consoleCollapsed,
      browserHost,
      browserHostWindowId,
      browserOccluded,
      createBrowserTab,
      createLocalDirectory,
      openWorkspaceDirectory,
      createLocalFile,
      activateTab,
      closeTab,
      showConsole,
      releaseSession,
      setBrowserVisibility,
      setBrowserOcclusion,
      setConsoleCollapsed,
      setBrowserHost,
      onBrowserActivated,
    }),
    // browserOccluded derives from manual state and active DOM overlays.
    [
      enabled,
      tabs,
      activeTabId,
      activeTabIdBySession,
      activeTab,
      activeBrowserTab,
      browserSplitActive,
      consoleCollapsed,
      browserHost,
      browserHostWindowId,
      browserOccluded,
      createBrowserTab,
      createLocalDirectory,
      openWorkspaceDirectory,
      createLocalFile,
      activateTab,
      closeTab,
      showConsole,
      releaseSession,
      setBrowserVisibility,
      setBrowserOcclusion,
      setConsoleCollapsed,
      setBrowserHost,
      onBrowserActivated,
    ],
  );

  return (
    <DesktopTabsContext.Provider value={value}>
      {children}
    </DesktopTabsContext.Provider>
  );
}

/**
 * Tell DesktopTabShell whether the host currently has no docked sessions.
 * When collapsed and a desktop browser tab is active, the aux pane fills the shell.
 */
export function useDesktopConsoleCollapsed(collapsed: boolean): void {
  const { enabled, setConsoleCollapsed } = useDesktopTabs();
  useEffect(() => {
    if (!enabled) return;
    setConsoleCollapsed(collapsed);
    return () => setConsoleCollapsed(false);
  }, [enabled, collapsed, setConsoleCollapsed]);
}

/** Run a callback whenever a desktop browser/local tab becomes active. */
export function useDesktopBrowserActivated(
  listener: (event?: DesktopBrowserActivationEvent) => void,
): void {
  const { enabled, onBrowserActivated } = useDesktopTabs();
  const listenerRef = useRef(listener);
  listenerRef.current = listener;
  useEffect(() => {
    if (!enabled) return;
    return onBrowserActivated((event) => listenerRef.current(event));
  }, [enabled, onBrowserActivated]);
}
