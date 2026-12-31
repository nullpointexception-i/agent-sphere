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

export function desktopErrorMessage(intl: IntlLike, error: unknown): string {
  const raw = error instanceof Error ? error.message : '';
  if (raw) {
    if (raw.includes(DESKTOP_ERROR_INVALID_URL)) {
      return translate(intl, 'desktop.browser.invalidUrl');
    }
    if (raw.includes(DESKTOP_ERROR_INVALID_BOOKMARK_URL)) {
      return translate(intl, 'desktop.browser.invalidBookmarkUrl');
    }
    return raw;
  }
  return translate(intl, 'desktop.common.unknownError');
}

export function desktopTabLabel(
  tab: DesktopBridgeTab,
  intl: IntlLike,
): string {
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

export interface DesktopTabsContextValue {
  /** True only when the Electron desktop tabs bridge is available. */
  enabled: boolean;
  tabs: DesktopBridgeTab[];
  activeTabId: string;
  activeTab?: DesktopBridgeTab;
  activeBrowserTab: DesktopBridgeTab | null;
  /** True while a non-console desktop tab is active and the aux pane is split out. */
  browserSplitActive: boolean;
  /** True when the host layout has no docked sessions and wants the aux pane full-width. */
  consoleCollapsed: boolean;
  /** True while a DOM floating window overlaps the native browser view. */
  browserOccluded: boolean;
  createBrowserTab(options?: { url?: string }): Promise<DesktopBridgeTab | null>;
  createLocalDirectory(): Promise<DesktopBridgeTab | null>;
  createLocalFile(): Promise<DesktopBridgeTab[]>;
  activateTab(tabId: string): Promise<void>;
  closeTab(tabId: string): Promise<void>;
  /** Activate the console tab, leaving the browser split layout. */
  showConsole(): Promise<void>;
  setBrowserVisibility(visible: boolean): Promise<void>;
  setBrowserOcclusion(occluded: boolean): Promise<void>;
  setConsoleCollapsed(collapsed: boolean): void;
  /** Subscribe to browser/local tab activation (new tab, toolbar click, agent-created tab). */
  onBrowserActivated(listener: () => void): () => void;
}

const DISABLED_DESKTOP_TABS: DesktopTabsContextValue = {
  enabled: false,
  tabs: [],
  activeTabId: 'console',
  activeTab: undefined,
  activeBrowserTab: null,
  browserSplitActive: false,
  consoleCollapsed: false,
  browserOccluded: false,
  createBrowserTab: async () => null,
  createLocalDirectory: async () => null,
  createLocalFile: async () => [],
  activateTab: async () => undefined,
  closeTab: async () => undefined,
  showConsole: async () => undefined,
  setBrowserVisibility: async () => undefined,
  setBrowserOcclusion: async () => undefined,
  setConsoleCollapsed: () => undefined,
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
  const [consoleCollapsed, setConsoleCollapsedState] = useState(false);
  const [browserOccluded, setBrowserOccludedState] = useState(false);
  const listenersRef = useRef<Set<() => void>>(new Set());
  const previousActiveRef = useRef('console');
  const browserPresentedRef = useRef(false);

  useEffect(() => {
    if (!enabled || !tabsApi) return;
    let alive = true;
    const apply = (state: {
      tabs: DesktopBridgeTab[];
      activeTabId: string;
    }) => {
      if (!alive) return;
      setTabs(state.tabs || []);
      setActiveTabId(state.activeTabId || 'console');
    };
    void Promise.all([tabsApi.list(), tabsApi.active()])
      .then(([list, activeId]) => {
        if (!alive) return;
        setTabs(list || []);
        setActiveTabId(activeId || 'console');
      })
      .catch(() => undefined);
    const off = tabsApi.onChanged(apply);
    return () => {
      alive = false;
      off?.();
    };
  }, [enabled, tabsApi]);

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
    for (const listener of Array.from(listenersRef.current)) {
      try {
        listener();
      } catch {
        // Listeners are best-effort notifications; never break tab state.
      }
    }
  }, [activeTabId]);

  const applyOcclusion = useCallback(
    (occluded: boolean) => {
      setBrowserOccludedState(occluded);
      if (!enabled || !tabsApi) return;
      try {
        if (tabsApi.setBrowserOcclusion) {
          void Promise.resolve(tabsApi.setBrowserOcclusion(occluded)).catch(
            () => undefined,
          );
        } else if (tabsApi.setBrowserVisibility) {
          // Older desktop builds only expose visibility control.
          void Promise.resolve(
            tabsApi.setBrowserVisibility(
              occluded ? false : browserPresentedRef.current,
            ),
          ).catch(() => undefined);
        }
      } catch {
        // Best-effort: occlusion only affects the native browser layer.
      }
    },
    [enabled, tabsApi],
  );

  useEffect(() => {
    if (browserSplitActive || !browserOccluded) return;
    applyOcclusion(false);
  }, [browserSplitActive, browserOccluded, applyOcclusion]);

  const createBrowserTab = useCallback(
    async (options?: { url?: string }) => {
      if (!enabled || !tabsApi) return null;
      try {
        const created = await tabsApi.createBrowser(options);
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
    async (tabId: string) => {
      if (!enabled || !tabsApi) return;
      try {
        await tabsApi.activate(tabId);
        applyOcclusion(false);
      } catch (error) {
        message.error(desktopErrorMessage(getIntl(), error));
      }
    },
    [enabled, tabsApi, applyOcclusion, message],
  );

  const closeTab = useCallback(
    async (tabId: string) => {
      if (!enabled || !tabsApi) return;
      try {
        await tabsApi.close(tabId);
      } catch (error) {
        message.error(desktopErrorMessage(getIntl(), error));
      }
    },
    [enabled, tabsApi, message],
  );

  const showConsole = useCallback(async () => {
    if (!enabled || !tabsApi) return;
    try {
      await tabsApi.activate('console');
      applyOcclusion(false);
    } catch (error) {
      message.error(desktopErrorMessage(getIntl(), error));
    }
  }, [enabled, tabsApi, applyOcclusion, message]);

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

  const onBrowserActivated = useCallback((listener: () => void) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const value = useMemo<DesktopTabsContextValue>(
    () => ({
      enabled,
      tabs,
      activeTabId,
      activeTab,
      activeBrowserTab,
      browserSplitActive,
      consoleCollapsed,
      browserOccluded,
      createBrowserTab,
      createLocalDirectory,
      createLocalFile,
      activateTab,
      closeTab,
      showConsole,
      setBrowserVisibility,
      setBrowserOcclusion,
      setConsoleCollapsed,
      onBrowserActivated,
    }),
    [
      enabled,
      tabs,
      activeTabId,
      activeTab,
      activeBrowserTab,
      browserSplitActive,
      consoleCollapsed,
      browserOccluded,
      createBrowserTab,
      createLocalDirectory,
      createLocalFile,
      activateTab,
      closeTab,
      showConsole,
      setBrowserVisibility,
      setBrowserOcclusion,
      setConsoleCollapsed,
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
export function useDesktopBrowserActivated(listener: () => void): void {
  const { enabled, onBrowserActivated } = useDesktopTabs();
  const listenerRef = useRef(listener);
  listenerRef.current = listener;
  useEffect(() => {
    if (!enabled) return;
    return onBrowserActivated(() => listenerRef.current());
  }, [enabled, onBrowserActivated]);
}
