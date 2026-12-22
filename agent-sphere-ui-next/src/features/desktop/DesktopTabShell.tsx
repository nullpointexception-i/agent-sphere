import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  BookOutlined,
  CloseOutlined,
  DownOutlined,
  FileOutlined,
  FolderOutlined,
  GlobalOutlined,
  HistoryOutlined,
  LockOutlined,
  PlusOutlined,
  ReloadOutlined,
  RightOutlined,
  StarFilled,
  StarOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { getAllLocales, getIntl, history } from '@umijs/max';
import type { InputRef } from 'antd';
import {
  App as AntdApp,
  Button,
  Dropdown,
  Empty,
  Input,
  Space,
  Tag,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BrandMark } from '@/components/ui/BrandMark';
import type {
  DesktopBridge,
  DesktopBridgeBookmark,
  DesktopBridgeBounds,
  DesktopBridgeDirectoryEntry,
  DesktopBridgeHistoryEntry,
  DesktopBridgeTab,
} from '@/utils/desktopBridge';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { DesktopBrowserErrorBoundary } from './DesktopBrowserErrorBoundary';
import { DesktopBrowserNewTab } from './DesktopBrowserNewTab';
import { DesktopBrowserSidePanel } from './DesktopBrowserSidePanel';
import { DesktopBrowserSiteIcon } from './DesktopBrowserSiteIcon';
import {
  buildOmniboxSuggestions,
  comparableUrl,
  DESKTOP_ERROR_INVALID_BOOKMARK_URL,
  DESKTOP_ERROR_INVALID_URL,
  type DesktopOmniboxSuggestion,
  displayUrl,
  hostOfUrl,
} from './desktopBrowserModel';
import { DESKTOP_SHELL } from './desktopConstants';
import { isAuthRoute } from './desktopTabModel';

type PanelKind = 'history' | 'bookmarks' | null;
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

function errorMessage(intl: IntlLike, error: unknown): string {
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

function tabLabel(tab: DesktopBridgeTab, intl: IntlLike): string {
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

export function DesktopTabShell({ children }: { children: React.ReactNode }) {
  const intl = getIntl();
  const bridge = getDesktopBridge();
  const tabsApi = bridge?.tabs;
  const browserApi = bridge?.browser;
  const filesApi = bridge?.files;
  const enabled = Boolean(bridge && tabsApi && browserApi);
  const { message } = AntdApp.useApp();
  const [tabs, setTabs] = useState<DesktopBridgeTab[]>([]);
  const [activeTabId, setActiveTabId] = useState('console');
  const [address, setAddress] = useState('');
  const [addressFocused, setAddressFocused] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(-1);
  const [panel, setPanel] = useState<PanelKind>(null);
  const [historyEntries, setHistoryEntries] = useState<
    DesktopBridgeHistoryEntry[]
  >([]);
  const [historyKeyword, setHistoryKeyword] = useState('');
  const [bookmarks, setBookmarks] = useState<DesktopBridgeBookmark[]>([]);
  const [bookmarkKeyword, setBookmarkKeyword] = useState('');
  const [panelLoading, setPanelLoading] = useState(false);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const splitDraggingRef = useRef(false);
  const addressRef = useRef<InputRef>(null);
  const dataRefreshTimerRef = useRef<number | undefined>(undefined);
  const historyKeywordRef = useRef(historyKeyword);
  historyKeywordRef.current = historyKeyword;
  const bookmarkKeywordRef = useRef(bookmarkKeyword);
  bookmarkKeywordRef.current = bookmarkKeyword;
  const [splitPercent, setSplitPercent] = useState<number>(() => {
    if (typeof window === 'undefined') {
      return DESKTOP_SHELL.SPLIT_DEFAULT_PERCENT;
    }
    const stored = Number(
      window.localStorage.getItem(DESKTOP_SHELL.SPLIT_STORAGE_KEY),
    );
    if (!Number.isFinite(stored)) {
      return DESKTOP_SHELL.SPLIT_DEFAULT_PERCENT;
    }
    return Math.min(
      DESKTOP_SHELL.SPLIT_MAX_PERCENT,
      Math.max(DESKTOP_SHELL.SPLIT_MIN_PERCENT, stored),
    );
  });
  const [pathname, setPathname] = useState(
    () => history.location?.pathname || '',
  );
  const desktopPlatform =
    typeof window === 'undefined' ? '' : window.__AS_RUNTIME__?.platform || '';
  const shellClassName = `desktop-shell ${
    desktopPlatform ? `desktop-platform-${desktopPlatform}` : ''
  }`.trim();

  useEffect(() => {
    const unlisten = history.listen(({ location }) => {
      setPathname(location.pathname || '');
    });
    return unlisten;
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        DESKTOP_SHELL.SPLIT_STORAGE_KEY,
        String(splitPercent),
      );
    } catch {
      // Storage may be unavailable in restricted environments.
    }
  }, [splitPercent]);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) || tabs[0],
    [tabs, activeTabId],
  );
  const activeBrowser = activeTab?.kind === 'BROWSER' ? activeTab : null;
  const activeFile = activeTab?.kind === 'LOCAL_FILE' ? activeTab : null;
  const activeDirectory =
    activeTab?.kind === 'LOCAL_DIRECTORY' ? activeTab : null;
  const activeUrl = activeBrowser?.blank ? '' : activeBrowser?.url || '';
  const addressSuggestions = useMemo(
    () =>
      addressFocused
        ? buildOmniboxSuggestions(
            address,
            historyEntries,
            bookmarks,
            DESKTOP_SHELL.OMNIBOX_SUGGESTION_LIMIT,
          )
        : [],
    [address, addressFocused, bookmarks, historyEntries],
  );
  const showSuggestions = addressFocused && addressSuggestions.length > 0;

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
    void Promise.all([tabsApi.list(), tabsApi.active()]).then(
      ([list, activeId]) => {
        if (!alive) return;
        setTabs(list || []);
        setActiveTabId(activeId || 'console');
      },
    );
    const off = tabsApi.onChanged(apply);
    return () => {
      alive = false;
      off?.();
    };
  }, [enabled, tabsApi]);

  useEffect(() => {
    if (!activeBrowser || addressFocused) return;
    setAddress(activeBrowser.blank ? '' : activeBrowser.url || '');
  }, [
    activeBrowser?.id,
    activeBrowser?.url,
    activeBrowser?.blank,
    addressFocused,
  ]);

  useEffect(() => {
    setPanel(null);
  }, [activeTabId]);

  useEffect(() => {
    if (!enabled || !browserApi) return;
    let alive = true;
    const loadHistory = (keyword = historyKeywordRef.current) => {
      setPanelLoading(true);
      void browserApi
        .history(keyword ? { keyword } : {})
        .then((list) => {
          if (alive) setHistoryEntries(list || []);
        })
        .catch(() => undefined)
        .finally(() => {
          if (alive) setPanelLoading(false);
        });
    };
    const loadBookmarks = (keyword = bookmarkKeywordRef.current) => {
      setPanelLoading(true);
      void browserApi
        .bookmarks(keyword ? { keyword } : {})
        .then((list) => {
          if (alive) setBookmarks(list || []);
        })
        .catch(() => undefined)
        .finally(() => {
          if (alive) setPanelLoading(false);
        });
    };
    loadHistory('');
    loadBookmarks('');
    const offDataChanged = browserApi.onDataChanged?.((kind) => {
      if (dataRefreshTimerRef.current) {
        window.clearTimeout(dataRefreshTimerRef.current);
      }
      dataRefreshTimerRef.current = window.setTimeout(() => {
        dataRefreshTimerRef.current = undefined;
        if (!alive) return;
        if (kind === 'history') loadHistory();
        else loadBookmarks();
      }, DESKTOP_SHELL.DATA_REFRESH_DEBOUNCE_MS);
    });
    return () => {
      alive = false;
      offDataChanged?.();
      if (dataRefreshTimerRef.current) {
        window.clearTimeout(dataRefreshTimerRef.current);
        dataRefreshTimerRef.current = undefined;
      }
    };
  }, [enabled, browserApi]);

  useEffect(() => {
    if (!enabled || !browserApi || !activeBrowser?.blank) return;
    void browserApi
      .history({})
      .then((list) => setHistoryEntries(list || []))
      .catch(() => undefined);
    void browserApi
      .bookmarks({})
      .then((list) => setBookmarks(list || []))
      .catch(() => undefined);
  }, [activeBrowser?.id, activeBrowser?.blank, browserApi, enabled]);

  useEffect(() => {
    if (!enabled || !browserApi || !panel) return;
    const timer = window.setTimeout(() => {
      void (async () => {
        setPanelLoading(true);
        try {
          if (panel === 'history') {
            const list = await browserApi.history(
              historyKeyword ? { keyword: historyKeyword } : {},
            );
            setHistoryEntries(list || []);
          } else {
            const list = await browserApi.bookmarks(
              bookmarkKeyword ? { keyword: bookmarkKeyword } : {},
            );
            setBookmarks(list || []);
          }
        } catch {
          // Keep the current list when a search request fails.
        } finally {
          setPanelLoading(false);
        }
      })();
    }, DESKTOP_SHELL.SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [enabled, browserApi, panel, historyKeyword, bookmarkKeyword]);

  useEffect(() => {
    if (!enabled || !tabsApi || !isAuthRoute(pathname)) return;
    void (async () => {
      try {
        await tabsApi.reset?.();
      } catch {
        // Best-effort: embedded browser views must not cover the login page.
      }
    })();
  }, [enabled, tabsApi, pathname]);

  useEffect(() => {
    if (!activeBrowser || !contentRef.current || !tabsApi) return;
    let alive = true;
    let last = '';
    const report = () => {
      if (!alive) return;
      const element = contentRef.current;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      const bounds: DesktopBridgeBounds = {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
      };
      const key = `${bounds.x}|${bounds.y}|${bounds.width}|${bounds.height}`;
      if (key === last) return;
      last = key;
      void tabsApi.setBrowserBounds(bounds).catch(() => undefined);
    };
    const observer = new ResizeObserver(report);
    observer.observe(contentRef.current);
    window.addEventListener('resize', report);
    report();
    return () => {
      alive = false;
      observer.disconnect();
      window.removeEventListener('resize', report);
    };
  }, [activeBrowser?.id, panel, showSuggestions, tabsApi]);

  useEffect(() => {
    if (!enabled || !tabsApi) return;
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === 't') {
        event.preventDefault();
        void tabsApi
          .createBrowser()
          .catch((error) => message.error(errorMessage(intl, error)));
      } else if (key === 'w' && activeTab?.closable) {
        event.preventDefault();
        void tabsApi
          .close(activeTab.id)
          .catch((error) => message.error(errorMessage(intl, error)));
      } else if (key === 'l' && activeBrowser) {
        event.preventDefault();
        const current = activeBrowser.blank ? '' : activeBrowser.url || '';
        setAddressFocused(true);
        setAddress(current);
        window.requestAnimationFrame(() => {
          addressRef.current?.focus();
          addressRef.current?.input?.select();
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, tabsApi, activeTab, activeBrowser, message, intl]);

  if (!enabled || !tabsApi || !browserApi) {
    return <>{children}</>;
  }
  if (isAuthRoute(pathname)) {
    return (
      <div
        className={`desktop-auth-shell ${
          desktopPlatform ? `desktop-platform-${desktopPlatform}` : ''
        }`.trim()}
      >
        <div className="desktop-auth-dragbar" aria-hidden="true" />
        {children}
      </div>
    );
  }

  const refreshHistory = async (keyword = historyKeyword) => {
    setPanelLoading(true);
    try {
      const list = await browserApi.history(keyword ? { keyword } : {});
      setHistoryEntries(list || []);
    } finally {
      setPanelLoading(false);
    }
  };

  const refreshBookmarks = async (keyword = bookmarkKeyword) => {
    setPanelLoading(true);
    try {
      const list = await browserApi.bookmarks(keyword ? { keyword } : {});
      setBookmarks(list || []);
    } finally {
      setPanelLoading(false);
    }
  };

  const closePanel = () => {
    setPanel(null);
    setHistoryKeyword('');
    setBookmarkKeyword('');
    void browserApi
      .history({})
      .then((list) => setHistoryEntries(list || []))
      .catch(() => undefined);
    void browserApi
      .bookmarks({})
      .then((list) => setBookmarks(list || []))
      .catch(() => undefined);
  };

  const openPanel = (next: Exclude<PanelKind, null>) => {
    if (panel === next) {
      closePanel();
      return;
    }
    setPanel(next);
    if (next === 'history') {
      void refreshHistory(historyKeyword).catch((error) =>
        message.error(errorMessage(intl, error)),
      );
    } else {
      void refreshBookmarks(bookmarkKeyword).catch((error) =>
        message.error(errorMessage(intl, error)),
      );
    }
  };

  const navigateTo = (tabId: string, value: string) => {
    const target = value.trim();
    if (!target) return;
    setAddressFocused(false);
    setSuggestionIndex(-1);
    setPanel(null);
    setHistoryKeyword('');
    setBookmarkKeyword('');
    void browserApi
      .navigate(tabId, target)
      .catch((error) => message.error(errorMessage(intl, error)));
  };

  const openLocalDirectory = () => {
    void tabsApi
      .createLocalDirectory()
      .catch((error) => message.error(errorMessage(intl, error)));
  };

  const closeBrowser = () => {
    if (!activeBrowser) return;
    void tabsApi
      .close(activeBrowser.id)
      .catch((error) => message.error(errorMessage(intl, error)));
  };

  const showAddMenu = tabsApi.showAddMenu;
  const activeUrlKey = comparableUrl(activeUrl);
  const currentBookmark = activeUrlKey
    ? bookmarks.find((bookmark) => comparableUrl(bookmark.url) === activeUrlKey)
    : undefined;

  const selectSuggestion = (suggestion: DesktopOmniboxSuggestion) => {
    if (!activeBrowser) return;
    setAddress(suggestion.url);
    navigateTo(activeBrowser.id, suggestion.url);
    addressRef.current?.blur();
  };

  const handleAddressFocus = () => {
    if (!activeBrowser) return;
    setAddressFocused(true);
    setAddress(activeUrl);
    setSuggestionIndex(-1);
    window.requestAnimationFrame(() => {
      addressRef.current?.input?.select();
    });
  };

  const handleAddressBlur = () => {
    setAddressFocused(false);
    setSuggestionIndex(-1);
    setAddress(activeUrl);
  };

  const handleAddressKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (!activeBrowser) return;
    if (event.key === 'ArrowDown' && showSuggestions) {
      event.preventDefault();
      setSuggestionIndex((current) =>
        current + 1 >= addressSuggestions.length ? 0 : current + 1,
      );
      return;
    }
    if (event.key === 'ArrowUp' && showSuggestions) {
      event.preventDefault();
      setSuggestionIndex((current) =>
        current <= 0 ? addressSuggestions.length - 1 : current - 1,
      );
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      setSuggestionIndex(-1);
      setAddress(activeUrl);
      setAddressFocused(false);
      addressRef.current?.blur();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const suggestion = showSuggestions
        ? addressSuggestions[suggestionIndex]
        : undefined;
      if (suggestion) {
        selectSuggestion(suggestion);
      } else if (address.trim()) {
        navigateTo(activeBrowser.id, address);
        addressRef.current?.blur();
      }
    }
  };

  const toggleBookmark = async () => {
    if (!activeBrowser || !activeUrl) return;
    try {
      if (currentBookmark) {
        await browserApi.deleteBookmark(currentBookmark.clientBookmarkId);
      } else {
        await browserApi.addBookmark({
          url: activeUrl,
          title: activeBrowser.title,
          faviconUrl: activeBrowser.faviconUrl,
        });
      }
      await refreshBookmarks();
    } catch (error) {
      message.error(errorMessage(intl, error));
    }
  };

  const updateSplitFromClientX = (clientX: number) => {
    const body = bodyRef.current;
    if (!body) return;
    const rect = body.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(
      Math.min(
        DESKTOP_SHELL.SPLIT_MAX_PERCENT,
        Math.max(DESKTOP_SHELL.SPLIT_MIN_PERCENT, Math.round(next)),
      ),
    );
  };

  const startSplitDrag = (event: React.PointerEvent<HTMLElement>) => {
    splitDraggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const moveSplitDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (!splitDraggingRef.current) return;
    updateSplitFromClientX(event.clientX);
  };

  const endSplitDrag = (event: React.PointerEvent<HTMLElement>) => {
    if (!splitDraggingRef.current) return;
    splitDraggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    updateSplitFromClientX(event.clientX);
  };

  const splitActive = Boolean(activeTab && activeTab.kind !== 'CONSOLE');

  return (
    <div
      className={shellClassName}
      style={
        {
          [DESKTOP_SHELL.CONTENT_HEIGHT_VAR]: `calc(100vh - ${DESKTOP_SHELL.TAB_BAR_HEIGHT}px)`,
        } as React.CSSProperties
      }
    >
      <div
        className="desktop-tab-strip"
        role="tablist"
        aria-label={translate(intl, 'desktop.browser.tabStripLabel')}
      >
        <Space size={4} className="desktop-tab-strip-list">
          {tabs.map((tab) => {
            const active = tab.id === activeTabId;
            const label = tabLabel(tab, intl);
            return (
              <div
                key={tab.id}
                className={`desktop-tab ${active ? 'active' : ''}`}
                role="tab"
                aria-selected={active}
                onClick={() => void tabsApi.activate(tab.id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    void tabsApi.activate(tab.id);
                  }
                }}
                tabIndex={0}
                title={label}
              >
                {tab.kind === 'LOCAL_DIRECTORY' && (
                  <FolderOutlined className="desktop-tab-icon" />
                )}
                {tab.kind === 'LOCAL_FILE' && (
                  <FileOutlined className="desktop-tab-icon" />
                )}
                {tab.kind === 'BROWSER' && tab.faviconUrl && (
                  <img
                    src={tab.faviconUrl}
                    alt=""
                    width={14}
                    height={14}
                    className="desktop-tab-favicon"
                  />
                )}
                {tab.kind === 'BROWSER' && tab.controlledByAgent && (
                  <BrandMark
                    size={DESKTOP_SHELL.TAB_AGENT_MARK_SIZE}
                    className="desktop-tab-ai-mark"
                  />
                )}
                <span className="desktop-tab-label">{label}</span>
                {tab.controlledByAgent && (
                  <Tag color="blue" className="desktop-tab-agent-tag">
                    {translate(intl, 'desktop.browser.agentBadge')}
                  </Tag>
                )}
                {tab.closable && (
                  <button
                    type="button"
                    className="desktop-tab-close"
                    aria-label={translate(intl, 'desktop.browser.closeTab')}
                    title={translate(intl, 'desktop.browser.closeTab')}
                    onClick={(event) => {
                      event.stopPropagation();
                      void tabsApi
                        .close(tab.id)
                        .catch((error) =>
                          message.error(errorMessage(intl, error)),
                        );
                    }}
                  >
                    <CloseOutlined />
                  </button>
                )}
              </div>
            );
          })}
        </Space>
        {showAddMenu ? (
          <Button
            type="text"
            size="small"
            className="desktop-tab-add"
            icon={<PlusOutlined />}
            title={translate(intl, 'desktop.browser.addMenu')}
            aria-label={translate(intl, 'desktop.browser.addMenu')}
            onClick={() =>
              void showAddMenu().catch((error) =>
                message.error(errorMessage(intl, error)),
              )
            }
          />
        ) : (
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'browser',
                  label: translate(intl, 'desktop.browser.newBrowserTab'),
                },
                {
                  key: 'directory',
                  label: translate(intl, 'desktop.browser.openLocalDirectory'),
                },
              ],
              onClick: async ({ key }) => {
                try {
                  if (key === 'browser') await tabsApi.createBrowser();
                  if (key === 'directory') {
                    await tabsApi.createLocalDirectory();
                  }
                } catch (error) {
                  message.error(errorMessage(intl, error));
                }
              },
            }}
          >
            <Button
              type="text"
              size="small"
              className="desktop-tab-add"
              icon={<PlusOutlined />}
              aria-label={translate(intl, 'desktop.browser.addMenu')}
            />
          </Dropdown>
        )}
      </div>

      <div
        ref={bodyRef}
        className={`desktop-shell-body ${splitActive ? 'is-split' : ''}`.trim()}
      >
        <div
          className="desktop-console"
          style={{
            display: 'flex',
            width: splitActive ? `${splitPercent}%` : '100%',
          }}
        >
          {children}
        </div>
        {splitActive ? (
          <hr
            className="desktop-splitter"
            aria-orientation="vertical"
            aria-label={translate(intl, 'desktop.browser.splitterLabel')}
            onPointerDown={startSplitDrag}
            onPointerMove={moveSplitDrag}
            onPointerUp={endSplitDrag}
            onPointerCancel={endSplitDrag}
          />
        ) : null}
        <div
          className="desktop-aux-pane"
          style={{ display: splitActive ? 'flex' : 'none' }}
        >
          {activeBrowser && (
            <DesktopBrowserErrorBoundary
              resetKey={`${activeBrowser.id}:${panel ?? ''}`}
            >
              <>
                <div className="desktop-browser-toolbar">
                  <div className="desktop-browser-nav-group">
                    <Button
                      size="small"
                      type="text"
                      className="desktop-browser-icon-btn"
                      title={translate(intl, 'desktop.browser.back')}
                      aria-label={translate(intl, 'desktop.browser.back')}
                      icon={<ArrowLeftOutlined />}
                      disabled={!activeBrowser.canGoBack}
                      onClick={() =>
                        void browserApi
                          .back(activeBrowser.id)
                          .catch((error) =>
                            message.error(errorMessage(intl, error)),
                          )
                      }
                    />
                    <Button
                      size="small"
                      type="text"
                      className="desktop-browser-icon-btn"
                      title={translate(intl, 'desktop.browser.forward')}
                      aria-label={translate(intl, 'desktop.browser.forward')}
                      icon={<ArrowRightOutlined />}
                      disabled={!activeBrowser.canGoForward}
                      onClick={() =>
                        void browserApi
                          .forward(activeBrowser.id)
                          .catch((error) =>
                            message.error(errorMessage(intl, error)),
                          )
                      }
                    />
                    <Button
                      size="small"
                      type="text"
                      className="desktop-browser-icon-btn"
                      title={
                        activeBrowser.loading
                          ? translate(intl, 'desktop.browser.stop')
                          : translate(intl, 'desktop.browser.reload')
                      }
                      aria-label={
                        activeBrowser.loading
                          ? translate(intl, 'desktop.browser.stop')
                          : translate(intl, 'desktop.browser.reload')
                      }
                      icon={
                        activeBrowser.loading ? (
                          <StopOutlined />
                        ) : (
                          <ReloadOutlined />
                        )
                      }
                      onClick={() =>
                        void (
                          activeBrowser.loading
                            ? browserApi.stop(activeBrowser.id)
                            : browserApi.reload(activeBrowser.id)
                        ).catch((error) =>
                          message.error(errorMessage(intl, error)),
                        )
                      }
                    />
                  </div>
                  <div
                    className={`desktop-browser-address-wrap ${
                      addressFocused ? 'is-focused' : ''
                    }`.trim()}
                  >
                    <span className="desktop-browser-address-site">
                      {activeBrowser.blank ? (
                        <GlobalOutlined />
                      ) : activeUrl.startsWith('https://') ? (
                        <LockOutlined />
                      ) : (
                        <GlobalOutlined />
                      )}
                    </span>
                    <Input
                      ref={addressRef}
                      size="small"
                      variant="borderless"
                      className="desktop-browser-address"
                      value={addressFocused ? address : displayUrl(activeUrl)}
                      aria-label={translate(
                        intl,
                        'desktop.browser.addressLabel',
                      )}
                      onFocus={handleAddressFocus}
                      onBlur={handleAddressBlur}
                      onChange={(event) => {
                        setAddress(event.target.value);
                        setSuggestionIndex(-1);
                      }}
                      onKeyDown={handleAddressKeyDown}
                      placeholder={translate(
                        intl,
                        'desktop.browser.addressPlaceholder',
                      )}
                    />
                    {addressFocused && address ? (
                      <button
                        type="button"
                        className="desktop-browser-address-clear"
                        title={translate(intl, 'desktop.browser.clearAddress')}
                        aria-label={translate(
                          intl,
                          'desktop.browser.clearAddress',
                        )}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setAddress('');
                          setSuggestionIndex(-1);
                          addressRef.current?.focus();
                        }}
                      >
                        <CloseOutlined />
                      </button>
                    ) : null}
                  </div>
                  <div className="desktop-browser-actions">
                    <Button
                      size="small"
                      type="text"
                      className="desktop-browser-icon-btn"
                      title={
                        currentBookmark
                          ? translate(intl, 'desktop.browser.bookmarkRemove')
                          : translate(intl, 'desktop.browser.bookmarkAdd')
                      }
                      aria-label={
                        currentBookmark
                          ? translate(intl, 'desktop.browser.bookmarkRemove')
                          : translate(intl, 'desktop.browser.bookmarkAdd')
                      }
                      icon={
                        currentBookmark ? (
                          <StarFilled className="desktop-star-active" />
                        ) : (
                          <StarOutlined />
                        )
                      }
                      disabled={!activeUrl}
                      onClick={() => void toggleBookmark()}
                    />
                    <Button
                      size="small"
                      type="text"
                      className={`desktop-browser-icon-btn ${
                        panel === 'history' ? 'is-active' : ''
                      }`.trim()}
                      icon={<HistoryOutlined />}
                      title={translate(intl, 'desktop.browser.history')}
                      aria-label={translate(intl, 'desktop.browser.history')}
                      onClick={() => openPanel('history')}
                    />
                    <Button
                      size="small"
                      type="text"
                      className={`desktop-browser-icon-btn ${
                        panel === 'bookmarks' ? 'is-active' : ''
                      }`.trim()}
                      icon={<BookOutlined />}
                      title={translate(intl, 'desktop.browser.bookmarks')}
                      aria-label={translate(intl, 'desktop.browser.bookmarks')}
                      onClick={() => openPanel('bookmarks')}
                    />
                    <Button
                      size="small"
                      type="text"
                      className="desktop-browser-icon-btn desktop-browser-close"
                      icon={<CloseOutlined />}
                      title={translate(intl, 'desktop.browser.closeBrowser')}
                      aria-label={translate(
                        intl,
                        'desktop.browser.closeBrowser',
                      )}
                      onClick={closeBrowser}
                    />
                  </div>
                </div>
                {activeBrowser.loading ? (
                  <div className="desktop-browser-progress" aria-hidden="true">
                    <span />
                  </div>
                ) : null}
                {showSuggestions ? (
                  <div
                    className="desktop-omnibox-suggestions"
                    role="listbox"
                    aria-label={translate(intl, 'desktop.browser.suggestions')}
                  >
                    <div className="desktop-omnibox-suggestions-head">
                      {translate(intl, 'desktop.browser.suggestions')}
                    </div>
                    {addressSuggestions.map((suggestion, index) => (
                      <button
                        key={suggestion.key}
                        type="button"
                        role="option"
                        aria-selected={index === suggestionIndex}
                        className={`desktop-omnibox-suggestion ${
                          index === suggestionIndex ? 'active' : ''
                        }`.trim()}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setSuggestionIndex(index)}
                        onClick={() => selectSuggestion(suggestion)}
                      >
                        <span className="desktop-omnibox-suggestion-icon">
                          {suggestion.kind === 'url' ? (
                            <GlobalOutlined />
                          ) : (
                            <DesktopBrowserSiteIcon
                              faviconUrl={suggestion.faviconUrl}
                              title={suggestion.title}
                            />
                          )}
                        </span>
                        <span className="desktop-omnibox-suggestion-copy">
                          <strong>{suggestion.title}</strong>
                          <small>
                            {suggestion.kind === 'url'
                              ? suggestion.url
                              : `${hostOfUrl(suggestion.url)} · ${suggestion.url}`}
                          </small>
                        </span>
                        {suggestion.visitedBy === 'AGENT' ? (
                          <span className="desktop-ai-visit-badge compact">
                            <BrandMark
                              size={DESKTOP_SHELL.TAB_AGENT_MARK_SIZE}
                              className="desktop-ai-visit-mark"
                            />
                            {translate(intl, 'desktop.browser.aiVisited')}
                          </span>
                        ) : null}
                        <span className="desktop-omnibox-suggestion-kind">
                          {translate(
                            intl,
                            suggestion.kind === 'url'
                              ? 'desktop.browser.suggestionUrl'
                              : suggestion.kind === 'bookmark'
                                ? 'desktop.browser.suggestionBookmark'
                                : 'desktop.browser.suggestionHistory',
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
                <div className="desktop-browser-body">
                  <div
                    className={`desktop-browser-viewport ${
                      activeBrowser.agentOperating ? 'is-agent-operating' : ''
                    }`.trim()}
                  >
                    <div ref={contentRef} className="desktop-browser-content">
                      {activeBrowser.blank && (
                        <DesktopBrowserNewTab
                          historyEntries={historyEntries}
                          bookmarks={bookmarks}
                          onNavigate={(value) =>
                            navigateTo(activeBrowser.id, value)
                          }
                          onOpenHistory={() => openPanel('history')}
                          onOpenBookmarks={() => openPanel('bookmarks')}
                          onOpenLocalDirectory={openLocalDirectory}
                        />
                      )}
                    </div>
                  </div>
                  {panel ? (
                    <DesktopBrowserSidePanel
                      mode={panel}
                      historyEntries={historyEntries}
                      bookmarks={bookmarks}
                      keyword={
                        panel === 'history' ? historyKeyword : bookmarkKeyword
                      }
                      loading={panelLoading}
                      onKeywordChange={(value) =>
                        panel === 'history'
                          ? setHistoryKeyword(value)
                          : setBookmarkKeyword(value)
                      }
                      onClose={closePanel}
                      onNavigate={(url) => navigateTo(activeBrowser.id, url)}
                      onDeleteHistory={(clientEntryId) => {
                        void browserApi
                          .deleteHistory(clientEntryId)
                          .then(() => refreshHistory())
                          .catch((error) =>
                            message.error(errorMessage(intl, error)),
                          );
                      }}
                      onClearHistory={() => {
                        void browserApi
                          .clearHistory()
                          .then(() => {
                            setHistoryKeyword('');
                            return refreshHistory('');
                          })
                          .catch((error) =>
                            message.error(errorMessage(intl, error)),
                          );
                      }}
                      onDeleteBookmark={(clientBookmarkId) => {
                        void browserApi
                          .deleteBookmark(clientBookmarkId)
                          .then(() => refreshBookmarks())
                          .catch((error) =>
                            message.error(errorMessage(intl, error)),
                          );
                      }}
                    />
                  ) : null}
                </div>
              </>
            </DesktopBrowserErrorBoundary>
          )}

          {activeFile && (
            <LocalFileViewer
              key={activeFile.id}
              tab={activeFile}
              filesApi={filesApi}
              onError={(error) => message.error(errorMessage(intl, error))}
            />
          )}

          {activeDirectory && (
            <DirectoryExplorer
              key={activeDirectory.id}
              tab={activeDirectory}
              filesApi={filesApi}
              onError={(error) => message.error(errorMessage(intl, error))}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function DirectoryExplorer({
  tab,
  filesApi,
  onError,
}: {
  tab: DesktopBridgeTab;
  filesApi?: DesktopBridge['files'];
  onError: (error: unknown) => void;
}) {
  const intl = getIntl();
  const directoryId = tab.directoryId;
  const [rootEntries, setRootEntries] = useState<DesktopBridgeDirectoryEntry[]>(
    [],
  );
  const [loadingRoot, setLoadingRoot] = useState(true);
  const [children, setChildren] = useState<
    Record<string, DesktopBridgeDirectoryEntry[]>
  >({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [loadingPaths, setLoadingPaths] = useState<Record<string, boolean>>({});
  const [keyword, setKeyword] = useState('');
  const [searchResults, setSearchResults] = useState<
    DesktopBridgeDirectoryEntry[]
  >([]);
  const [searching, setSearching] = useState(false);
  const searchSeqRef = useRef(0);
  const [selected, setSelected] = useState<DesktopBridgeDirectoryEntry | null>(
    null,
  );

  useEffect(() => {
    let alive = true;
    setRootEntries([]);
    setChildren({});
    setExpanded({});
    setSelected(null);
    if (!filesApi || !directoryId) {
      setLoadingRoot(false);
      return;
    }
    setLoadingRoot(true);
    void filesApi
      .listDirectory(directoryId)
      .then((rows) => {
        if (alive) setRootEntries(rows || []);
      })
      .catch((error) => {
        if (alive) onError(error);
      })
      .finally(() => {
        if (alive) setLoadingRoot(false);
      });
    return () => {
      alive = false;
    };
  }, [directoryId, filesApi, onError]);

  useEffect(() => {
    const query = keyword.trim();
    const seq = ++searchSeqRef.current;
    if (!query || !filesApi?.searchDirectory || !directoryId) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = window.setTimeout(() => {
      void filesApi
        .searchDirectory(directoryId, query)
        .then((rows) => {
          if (seq === searchSeqRef.current) setSearchResults(rows || []);
        })
        .catch((error) => {
          if (seq === searchSeqRef.current) onError(error);
        })
        .finally(() => {
          if (seq === searchSeqRef.current) setSearching(false);
        });
    }, DESKTOP_SHELL.DIRECTORY_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword, directoryId, filesApi, onError]);

  const loadChildren = async (path: string) => {
    if (!filesApi?.listDirectory || !directoryId || children[path]) return;
    setLoadingPaths((previous) => ({ ...previous, [path]: true }));
    try {
      const rows = await filesApi.listDirectory(directoryId, path);
      setChildren((previous) => ({ ...previous, [path]: rows || [] }));
    } catch (error) {
      onError(error);
    } finally {
      setLoadingPaths((previous) => ({ ...previous, [path]: false }));
    }
  };

  const toggleDirectory = (entry: DesktopBridgeDirectoryEntry) => {
    const next = !expanded[entry.path];
    setExpanded((previous) => ({ ...previous, [entry.path]: next }));
    if (next) void loadChildren(entry.path);
  };

  const renderEntries = (
    entries: DesktopBridgeDirectoryEntry[],
    depth: number,
  ): React.ReactNode =>
    entries.map((entry) => {
      const isExpanded = Boolean(expanded[entry.path]);
      const isSelected = !entry.isDirectory && selected?.path === entry.path;
      const childEntries = children[entry.path];
      return (
        <div key={entry.path}>
          <button
            type="button"
            title={entry.path}
            className={`desktop-directory-entry ${isSelected ? 'selected' : ''}`}
            style={{ '--desktop-depth': depth } as React.CSSProperties}
            onClick={() =>
              entry.isDirectory ? toggleDirectory(entry) : setSelected(entry)
            }
          >
            {entry.isDirectory ? (
              isExpanded ? (
                <DownOutlined className="desktop-directory-chevron" />
              ) : (
                <RightOutlined className="desktop-directory-chevron" />
              )
            ) : (
              <span className="desktop-directory-spacer" />
            )}
            {entry.isDirectory ? (
              <FolderOutlined className="desktop-directory-folder" />
            ) : (
              <FileOutlined className="desktop-directory-file" />
            )}
            <span className="desktop-directory-name">{entry.name}</span>
          </button>
          {entry.isDirectory && isExpanded ? (
            loadingPaths[entry.path] ? (
              <div
                className="desktop-directory-hint"
                style={{ '--desktop-depth': depth } as React.CSSProperties}
              >
                {translate(intl, 'desktop.browser.localFile.loading')}
              </div>
            ) : childEntries && childEntries.length > 0 ? (
              renderEntries(childEntries, depth + 1)
            ) : (
              <div
                className="desktop-directory-hint"
                style={{ '--desktop-depth': depth } as React.CSSProperties}
              >
                {translate(intl, 'desktop.browser.directory.empty')}
              </div>
            )
          ) : null}
        </div>
      );
    });

  const selectedTab: DesktopBridgeTab | null = selected?.fileId
    ? {
        ...tab,
        title: selected.name,
        fileId: selected.fileId,
        fileName: selected.fileName || selected.name,
        mime: selected.mime,
        size: selected.size,
        lastModified: selected.lastModified,
        fileKind: selected.fileKind,
      }
    : null;

  const directoryUnavailable = !filesApi?.listDirectory || !directoryId;
  const query = keyword.trim();

  return (
    <div className="desktop-directory">
      <div className="desktop-directory-side">
        <div className="desktop-directory-head">
          <FolderOutlined />
          <span title={tab.directoryName}>
            {tab.directoryName ||
              translate(intl, 'desktop.browser.localDirectory')}
          </span>
        </div>
        <div className="desktop-directory-filter">
          <Input
            size="small"
            allowClear
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={translate(intl, 'desktop.browser.directory.filter')}
          />
        </div>
        <div className="desktop-directory-list">
          {directoryUnavailable ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={translate(
                intl,
                'desktop.browser.directory.unavailable',
              )}
            />
          ) : query ? (
            searching ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={translate(
                  intl,
                  'desktop.browser.localFile.loading',
                )}
              />
            ) : searchResults.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={translate(
                  intl,
                  'desktop.browser.directory.noMatches',
                )}
              />
            ) : (
              searchResults.map((entry) => {
                const isSelected = selected?.path === entry.path;
                return (
                  <button
                    key={entry.path}
                    type="button"
                    title={entry.path}
                    className={`desktop-directory-search-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelected(entry)}
                  >
                    <FileOutlined />
                    <span className="desktop-directory-search-copy">
                      <strong>{entry.name}</strong>
                      <small>{entry.path}</small>
                    </span>
                  </button>
                );
              })
            )
          ) : loadingRoot ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={translate(intl, 'desktop.browser.localFile.loading')}
            />
          ) : rootEntries.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={translate(intl, 'desktop.browser.directory.empty')}
            />
          ) : (
            renderEntries(rootEntries, 0)
          )}
        </div>
      </div>

      <div className="desktop-directory-main">
        {selectedTab ? (
          <LocalFileViewer
            key={selectedTab.fileId}
            tab={selectedTab}
            filesApi={filesApi}
            onError={onError}
          />
        ) : (
          <div className="desktop-directory-empty">
            <Empty
              image={
                <FolderOutlined className="desktop-directory-empty-icon" />
              }
              description={
                <div>
                  <div className="desktop-directory-empty-title">
                    {translate(intl, 'desktop.browser.directory.openFileTitle')}
                  </div>
                  <div className="desktop-directory-empty-desc">
                    {translate(intl, 'desktop.browser.directory.selectFile')}
                  </div>
                </div>
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}

function LocalFileViewer({
  tab,
  filesApi,
  onError,
}: {
  tab: DesktopBridgeTab;
  filesApi?: DesktopBridge['files'];
  onError: (error: unknown) => void;
}) {
  const intl = getIntl();
  const [fileUrl, setFileUrl] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setFileUrl('');
    setText('');
    setLoading(true);
    if (!filesApi || !tab.fileId) {
      setLoading(false);
      return;
    }
    void filesApi
      .url(tab.fileId)
      .then(async (url) => {
        if (!alive) return;
        setFileUrl(url);
        if (tab.fileKind === 'text' || tab.fileKind === 'markdown') {
          const response = await fetch(url).catch(() => null);
          if (response && alive) {
            const body = await response.text();
            setText(
              body.length > DESKTOP_SHELL.FILE_TEXT_MAX_BYTES
                ? `${body.slice(0, DESKTOP_SHELL.FILE_TEXT_MAX_BYTES)}\n...`
                : body,
            );
          }
        }
        if (alive) setLoading(false);
      })
      .catch((error) => {
        if (alive) {
          setLoading(false);
          onError(error);
        }
      });
    return () => {
      alive = false;
    };
  }, [tab.id, tab.fileId, tab.fileKind, filesApi, onError]);

  const sizeText =
    tab.size != null
      ? `${Math.max(
          1,
          Math.round(Number(tab.size) / DESKTOP_SHELL.BYTES_PER_KB),
        )} KB`
      : '';
  const fileName =
    tab.fileName || tab.title || translate(intl, 'desktop.browser.localFile');

  return (
    <div className="desktop-file-viewer">
      <div className="desktop-file-viewer-head">
        <span>
          {fileName}
          {tab.mime ? ` · ${tab.mime}` : ''}
          {sizeText ? ` · ${sizeText}` : ''}
        </span>
        {tab.fileId && filesApi?.open && (
          <Button
            size="small"
            onClick={() => {
              void filesApi.open?.(tab.fileId as string).catch(onError);
            }}
          >
            {translate(intl, 'desktop.browser.localFile.openExternal')}
          </Button>
        )}
      </div>
      <div className="desktop-file-viewer-body">
        {loading ? (
          <Empty
            description={translate(intl, 'desktop.browser.localFile.loading')}
          />
        ) : !fileUrl ? (
          <Empty
            description={translate(
              intl,
              'desktop.browser.localFile.unpreviewable',
            )}
          />
        ) : tab.fileKind === 'image' ? (
          <img src={fileUrl} alt={fileName} className="desktop-file-image" />
        ) : tab.fileKind === 'pdf' ? (
          <iframe title={fileName} src={fileUrl} className="desktop-file-pdf" />
        ) : tab.fileKind === 'audio' ? (
          // biome-ignore lint/a11y/useMediaCaption: local file preview has no caption track
          <audio src={fileUrl} controls className="desktop-file-media" />
        ) : tab.fileKind === 'video' ? (
          // biome-ignore lint/a11y/useMediaCaption: local file preview has no caption track
          <video src={fileUrl} controls className="desktop-file-media" />
        ) : tab.fileKind === 'text' || tab.fileKind === 'markdown' ? (
          <pre className="desktop-file-text">{text}</pre>
        ) : (
          <Empty
            description={translate(
              intl,
              'desktop.browser.localFile.binaryHint',
            )}
          />
        )}
      </div>
    </div>
  );
}

export default DesktopTabShell;
