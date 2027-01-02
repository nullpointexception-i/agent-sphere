import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  BookOutlined,
  CloseOutlined,
  GlobalOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  LockOutlined,
  PlusOutlined,
  ReloadOutlined,
  StarFilled,
  StarOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input } from 'antd';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DesktopBridgeBookmark,
  DesktopBridgeHistoryEntry,
} from '@/utils/desktopBridge';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { BrowserInsightsPanel } from './BrowserInsightsPanel';
import { DesktopBrowserNewTab } from './DesktopBrowserNewTab';
import { DesktopBrowserSidePanel } from './DesktopBrowserSidePanel';
import { DesktopBrowserSiteIcon } from './DesktopBrowserSiteIcon';
import {
  browserSessionKey,
  desktopErrorMessage,
  desktopTabLabel,
  useDesktopTabs,
} from './DesktopTabsContext';
import { comparableUrl, displayUrl } from './desktopBrowserModel';

export interface FloatingBrowserDockProps {
  sessionId?: number;
  layoutKey?: string;
  onClose: () => void;
}

export function FloatingBrowserDock({
  sessionId,
  layoutKey,
  onClose,
}: FloatingBrowserDockProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const {
    enabled: desktopEnabled,
    tabs,
    activeTabId,
    activeTabIdBySession,
    activeBrowserTab: activeBrowserTabGlobal,
    browserOccluded,
    activateTab,
    closeTab,
    createBrowserTab,
    setBrowserOcclusion,
  } = useDesktopTabs();
  const bridge = getDesktopBridge();
  const tabsApi = bridge?.tabs;
  const browserApi = bridge?.browser;
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [address, setAddress] = useState('');
  const [addressFocused, setAddressFocused] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<
    DesktopBridgeHistoryEntry[]
  >([]);
  const [bookmarks, setBookmarks] = useState<DesktopBridgeBookmark[]>([]);
  const [panel, setPanel] = useState<
    'history' | 'bookmarks' | 'insights' | null
  >(null);
  const [panelKeyword, setPanelKeyword] = useState('');
  const [panelLoading, setPanelLoading] = useState(false);
  const browserTabs = tabs.filter(
    (tab) =>
      tab.kind === 'BROWSER' &&
      (sessionId == null || tab.sessionId === sessionId),
  );
  const sessionActiveTabId =
    sessionId != null
      ? activeTabIdBySession[browserSessionKey(sessionId)] || 'console'
      : activeTabId;
  const activeBrowserTab =
    sessionId != null
      ? (browserTabs.find((tab) => tab.id === sessionActiveTabId) ?? null)
      : (tabs.find(
          (tab) => tab.id === sessionActiveTabId && tab.kind === 'BROWSER',
        ) ?? activeBrowserTabGlobal);

  const activeUrl = activeBrowserTab?.blank ? '' : activeBrowserTab?.url || '';

  const loadHistory = useCallback(
    (keyword = '') => {
      if (!browserApi?.history) return;
      setPanelLoading(true);
      void browserApi
        .history(keyword ? { keyword } : {})
        .then((list) => setHistoryEntries(list || []))
        .catch(() => undefined)
        .finally(() => setPanelLoading(false));
    },
    [browserApi],
  );

  const loadBookmarks = useCallback(
    (keyword = '') => {
      if (!browserApi?.bookmarks) return;
      setPanelLoading(true);
      void browserApi
        .bookmarks(keyword ? { keyword } : {})
        .then((list) => setBookmarks(list || []))
        .catch(() => undefined)
        .finally(() => setPanelLoading(false));
    },
    [browserApi],
  );

  useEffect(() => {
    if (!browserApi?.history || !browserApi?.bookmarks) return;
    let alive = true;
    const loadAll = async () => {
      try {
        const [history, saved] = await Promise.all([
          browserApi.history({}),
          browserApi.bookmarks({}),
        ]);
        if (!alive) return;
        setHistoryEntries(history || []);
        setBookmarks(saved || []);
      } catch {
        // Keep the current lists when loading fails.
      }
    };
    void loadAll();
    const off = browserApi.onDataChanged?.((kind) => {
      if (!alive) return;
      if (kind === 'history') {
        void browserApi
          .history({})
          .then((list) => {
            if (alive) setHistoryEntries(list || []);
          })
          .catch(() => undefined);
      } else {
        void browserApi
          .bookmarks({})
          .then((list) => {
            if (alive) setBookmarks(list || []);
          })
          .catch(() => undefined);
      }
    });
    return () => {
      alive = false;
      off?.();
    };
  }, [browserApi]);

  useEffect(() => {
    setPanel(null);
    setPanelKeyword('');
  }, [activeBrowserTab?.id]);

  useEffect(() => {
    if (!panel || panel === 'insights') return;
    const timer = window.setTimeout(() => {
      if (panel === 'history') loadHistory(panelKeyword);
      else loadBookmarks(panelKeyword);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [loadBookmarks, loadHistory, panel, panelKeyword]);

  useEffect(() => {
    if (!addressFocused) setAddress(activeUrl);
  }, [activeUrl, addressFocused]);

  useEffect(() => {
    if (!desktopEnabled) return;
    void setBrowserOcclusion(Boolean(panel));
    return () => {
      if (panel) void setBrowserOcclusion(false);
    };
  }, [desktopEnabled, panel, setBrowserOcclusion]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !tabsApi?.setBrowserBounds) return;
    let lastKey = '';
    const report = () => {
      const rect = viewport.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const bounds = {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
      const key = `${bounds.x}|${bounds.y}|${bounds.width}|${bounds.height}`;
      if (key === lastKey) return;
      lastKey = key;
      void tabsApi.setBrowserBounds?.(bounds, sessionId).catch(() => undefined);
    };
    report();
    const frame = window.requestAnimationFrame(report);
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(report);
      observer.observe(viewport);
    }
    window.addEventListener('resize', report);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', report);
    };
  }, [tabsApi, sessionId, layoutKey, activeBrowserTab?.id]);

  const navigate = (value: string) => {
    if (!activeBrowserTab || !browserApi) return;
    const target = value.trim();
    if (!target) return;
    void browserApi
      .navigate(activeBrowserTab.id, target)
      .catch((error) => message.error(desktopErrorMessage(intl, error)));
  };

  const runBrowserAction = (action: () => Promise<void>) => {
    void action().catch((error) =>
      message.error(desktopErrorMessage(intl, error)),
    );
  };

  const closePanel = () => {
    setPanel(null);
    setPanelKeyword('');
  };

  const openPanel = (next: 'history' | 'bookmarks' | 'insights') => {
    if (panel === next) {
      closePanel();
      return;
    }
    setPanel(next);
    setPanelKeyword('');
  };

  const activeUrlKey = comparableUrl(activeUrl);
  const currentBookmark = activeUrlKey
    ? bookmarks.find((bookmark) => comparableUrl(bookmark.url) === activeUrlKey)
    : undefined;

  const toggleBookmark = () => {
    if (!activeBrowserTab || !browserApi || !activeUrl) return;
    const action = currentBookmark
      ? browserApi.deleteBookmark(currentBookmark.clientBookmarkId)
      : browserApi.addBookmark({
          url: activeUrl,
          title: activeBrowserTab.title,
          faviconUrl: activeBrowserTab.faviconUrl,
        });
    void action
      .then(() => loadBookmarks(panel === 'bookmarks' ? panelKeyword : ''))
      .catch((error) => message.error(desktopErrorMessage(intl, error)));
  };

  const isBlankPage = !activeBrowserTab || Boolean(activeBrowserTab.blank);

  const closeBrowserTab = (tabId: string) => {
    if (browserTabs.length > 1) {
      void closeTab(tabId, sessionId);
      return;
    }
    // Closing the last tab keeps the browser dock open on a fresh landing page.
    void (async () => {
      const created = await createBrowserTab({ sessionId });
      if (created) await closeTab(tabId, sessionId);
    })();
  };

  return (
    <div className="floating-browser-dock">
      <div
        className="floating-browser-dock__tabs"
        role="tablist"
        aria-label={intl.formatMessage({ id: 'desktop.browser.tabStripLabel' })}
      >
        <div className="floating-browser-dock__tabs-list">
          {browserTabs.map((tab) => {
            const label = desktopTabLabel(tab, intl);
            const active = tab.id === activeTabId;
            return (
              <span
                key={tab.id}
                className={`floating-browser-dock__tab ${
                  active ? 'is-active' : ''
                }`.trim()}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className="floating-browser-dock__tab-main"
                  title={label}
                  aria-label={label}
                  onClick={() => {
                    if (!active) void activateTab(tab.id, sessionId);
                  }}
                >
                  <DesktopBrowserSiteIcon
                    faviconUrl={tab.faviconUrl}
                    title={tab.title}
                    className="floating-browser-dock__tab-icon"
                  />
                  {tab.controlledByAgent ? (
                    <span
                      className="floating-browser-dock__tab-agent"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
                {tab.closable ? (
                  <button
                    type="button"
                    className="floating-browser-dock__tab-close"
                    title={intl.formatMessage({
                      id: 'desktop.browser.closeTab',
                    })}
                    aria-label={intl.formatMessage({
                      id: 'desktop.browser.closeTab',
                    })}
                    onClick={(event) => {
                      event.stopPropagation();
                      closeBrowserTab(tab.id);
                    }}
                  >
                    <CloseOutlined />
                  </button>
                ) : null}
              </span>
            );
          })}
        </div>
        <button
          type="button"
          className="floating-browser-dock__tabs-add"
          title={intl.formatMessage({ id: 'desktop.browser.newBrowserTab' })}
          aria-label={intl.formatMessage({
            id: 'desktop.browser.newBrowserTab',
          })}
          onClick={() => void createBrowserTab({ sessionId })}
        >
          <PlusOutlined />
        </button>
        <button
          type="button"
          className="floating-browser-dock__close"
          title={intl.formatMessage({ id: 'desktop.browser.closeBrowser' })}
          aria-label={intl.formatMessage({
            id: 'desktop.browser.closeBrowser',
          })}
          onClick={onClose}
        >
          <CloseOutlined />
        </button>
      </div>
      <div className="floating-browser-dock__bar">
        <div className="floating-browser-dock__nav">
          <Button
            size="small"
            type="text"
            className="floating-browser-dock__icon-btn"
            title={intl.formatMessage({ id: 'desktop.browser.back' })}
            aria-label={intl.formatMessage({ id: 'desktop.browser.back' })}
            icon={<ArrowLeftOutlined />}
            disabled={!activeBrowserTab?.canGoBack}
            onClick={() =>
              activeBrowserTab &&
              browserApi &&
              runBrowserAction(() => browserApi.back(activeBrowserTab.id))
            }
          />
          <Button
            size="small"
            type="text"
            className="floating-browser-dock__icon-btn"
            title={intl.formatMessage({ id: 'desktop.browser.forward' })}
            aria-label={intl.formatMessage({ id: 'desktop.browser.forward' })}
            icon={<ArrowRightOutlined />}
            disabled={!activeBrowserTab?.canGoForward}
            onClick={() =>
              activeBrowserTab &&
              browserApi &&
              runBrowserAction(() => browserApi.forward(activeBrowserTab.id))
            }
          />
          <Button
            size="small"
            type="text"
            className="floating-browser-dock__icon-btn"
            title={intl.formatMessage({
              id: activeBrowserTab?.loading
                ? 'desktop.browser.stop'
                : 'desktop.browser.reload',
            })}
            aria-label={intl.formatMessage({
              id: activeBrowserTab?.loading
                ? 'desktop.browser.stop'
                : 'desktop.browser.reload',
            })}
            icon={
              activeBrowserTab?.loading ? <StopOutlined /> : <ReloadOutlined />
            }
            onClick={() =>
              activeBrowserTab &&
              browserApi &&
              runBrowserAction(() =>
                activeBrowserTab.loading
                  ? browserApi.stop(activeBrowserTab.id)
                  : browserApi.reload(activeBrowserTab.id),
              )
            }
          />
        </div>
        <div
          className={`floating-browser-dock__address-wrap ${
            addressFocused ? 'is-focused' : ''
          }`.trim()}
        >
          <span
            className="floating-browser-dock__address-icon"
            aria-hidden="true"
          >
            {activeUrl.startsWith('https://') ? (
              <LockOutlined />
            ) : (
              <GlobalOutlined />
            )}
          </span>
          <Input
            size="small"
            variant="borderless"
            className="floating-browser-dock__address"
            value={addressFocused ? address : displayUrl(activeUrl)}
            aria-label={intl.formatMessage({
              id: 'desktop.browser.addressLabel',
            })}
            placeholder={intl.formatMessage({
              id: 'desktop.browser.addressPlaceholder',
            })}
            onFocus={() => {
              setAddressFocused(true);
              setAddress(activeUrl);
            }}
            onBlur={() => {
              setAddressFocused(false);
              setAddress(activeUrl);
            }}
            onChange={(event) => setAddress(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                navigate(address);
                (event.target as HTMLInputElement).blur();
              } else if (event.key === 'Escape') {
                setAddress(activeUrl);
                setAddressFocused(false);
                (event.target as HTMLInputElement).blur();
              }
            }}
          />
        </div>
        <div className="floating-browser-dock__actions">
          <Button
            size="small"
            type="text"
            className={`floating-browser-dock__icon-btn ${
              currentBookmark ? 'is-starred' : ''
            }`.trim()}
            title={intl.formatMessage({
              id: currentBookmark
                ? 'desktop.browser.bookmarkRemove'
                : 'desktop.browser.bookmarkAdd',
            })}
            aria-label={intl.formatMessage({
              id: currentBookmark
                ? 'desktop.browser.bookmarkRemove'
                : 'desktop.browser.bookmarkAdd',
            })}
            icon={currentBookmark ? <StarFilled /> : <StarOutlined />}
            disabled={!activeUrl}
            onClick={toggleBookmark}
          />
          <Button
            size="small"
            type="text"
            className={`floating-browser-dock__icon-btn ${
              panel === 'history' ? 'is-active' : ''
            }`.trim()}
            title={intl.formatMessage({ id: 'desktop.browser.history' })}
            aria-label={intl.formatMessage({ id: 'desktop.browser.history' })}
            icon={<HistoryOutlined />}
            onClick={() => openPanel('history')}
          />
          <Button
            size="small"
            type="text"
            className={`floating-browser-dock__icon-btn ${
              panel === 'bookmarks' ? 'is-active' : ''
            }`.trim()}
            title={intl.formatMessage({ id: 'desktop.browser.bookmarks' })}
            aria-label={intl.formatMessage({
              id: 'desktop.browser.bookmarks',
            })}
            icon={<BookOutlined />}
            onClick={() => openPanel('bookmarks')}
          />
          <Button
            size="small"
            type="text"
            className={`floating-browser-dock__icon-btn ${
              panel === 'insights' ? 'is-active' : ''
            }`.trim()}
            title={intl.formatMessage({ id: 'desktop.browser.insights' })}
            aria-label={intl.formatMessage({
              id: 'desktop.browser.insights',
            })}
            icon={<InfoCircleOutlined />}
            onClick={() => openPanel('insights')}
          />
        </div>
      </div>
      <div className="floating-browser-dock__body">
        <div
          ref={viewportRef}
          className={`floating-browser-dock__viewport ${
            isBlankPage ? 'is-blank' : ''
          }`.trim()}
        >
          {isBlankPage && !browserOccluded ? (
            <div className="desktop-browser-content floating-browser-dock__newtab">
              <DesktopBrowserNewTab
                historyEntries={historyEntries}
                bookmarks={bookmarks}
                onNavigate={navigate}
                onOpenHistory={() => openPanel('history')}
                onOpenBookmarks={() => openPanel('bookmarks')}
              />
            </div>
          ) : null}
          {browserOccluded ? (
            <div className="floating-browser-dock__occluded">
              {intl.formatMessage({
                id: 'desktop.browser.occludedPlaceholder',
              })}
            </div>
          ) : null}
        </div>
        {panel === 'insights' ? (
          <BrowserInsightsPanel onClose={closePanel} />
        ) : panel ? (
          <DesktopBrowserSidePanel
            mode={panel}
            historyEntries={historyEntries}
            bookmarks={bookmarks}
            keyword={panelKeyword}
            loading={panelLoading}
            onKeywordChange={setPanelKeyword}
            onClose={closePanel}
            onNavigate={(url) => {
              navigate(url);
              closePanel();
            }}
            onDeleteHistory={(clientEntryId) => {
              void browserApi
                ?.deleteHistory?.(clientEntryId)
                .then(() => loadHistory(panelKeyword))
                .catch(() => undefined);
            }}
            onClearHistory={() => {
              void browserApi
                ?.clearHistory?.()
                .then(() => loadHistory(panelKeyword))
                .catch(() => undefined);
            }}
            onDeleteBookmark={(clientBookmarkId) => {
              void browserApi
                ?.deleteBookmark?.(clientBookmarkId)
                .then(() => loadBookmarks(panelKeyword))
                .catch(() => undefined);
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
