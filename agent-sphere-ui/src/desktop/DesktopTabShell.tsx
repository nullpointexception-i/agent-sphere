import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  BookOutlined,
  CloseOutlined,
  DownOutlined,
  FileOutlined,
  FolderOutlined,
  HistoryOutlined,
  PlusOutlined,
  ReloadOutlined,
  RightOutlined,
  StarFilled,
  StarOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { getIntl, history } from '@umijs/max';
import type { InputRef } from 'antd';
import {
  App as AntdApp,
  Button,
  Dropdown,
  Empty,
  Input,
  Popconfirm,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  DesktopBridge,
  DesktopBridgeBookmark,
  DesktopBridgeBounds,
  DesktopBridgeDirectoryEntry,
  DesktopBridgeHistoryEntry,
  DesktopBridgeTab,
} from '@/utils/desktopBridge';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { comparableUrl, isAuthRoute } from './desktopTabModel';

type PanelKind = 'history' | 'bookmarks' | null;

/** Height of the desktop tab strip; console pages size against the remaining area. */
const TAB_BAR_HEIGHT = 38;
const DESKTOP_CONTENT_HEIGHT_VAR = '--as-desktop-content-height';

function t(
  intl: ReturnType<typeof getIntl>,
  id: string,
  defaultMessage: string,
): string {
  return intl.formatMessage({ id, defaultMessage });
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

function tabLabel(
  tab: DesktopBridgeTab,
  intl: ReturnType<typeof getIntl>,
): string {
  if (tab.kind === 'CONSOLE') {
    return t(intl, 'desktop.nav.console', 'Console');
  }
  if (tab.kind === 'LOCAL_DIRECTORY') {
    return (
      tab.directoryName ||
      t(intl, 'desktop.browser.localDirectory', 'Local folder')
    );
  }
  if (tab.kind === 'LOCAL_FILE') {
    return tab.fileName || t(intl, 'desktop.browser.localFile', 'Local file');
  }
  if (tab.kind === 'BROWSER') {
    if (
      tab.blank ||
      !tab.title ||
      tab.title === '新标签页' ||
      tab.title === 'New tab'
    ) {
      return t(intl, 'desktop.browser.newTab', 'New tab');
    }
    if (tab.title === 'Agent Browser' || tab.title === 'Agent 浏览器') {
      return t(intl, 'desktop.browser.agentTab', 'Agent browser');
    }
  }
  return tab.title || t(intl, 'desktop.browser.newTab', 'New tab');
}

export default function DesktopTabShell({
  children,
}: {
  children: React.ReactNode;
}) {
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
  const [panel, setPanel] = useState<PanelKind>(null);
  const [historyEntries, setHistoryEntries] = useState<
    DesktopBridgeHistoryEntry[]
  >([]);
  const [historyKeyword, setHistoryKeyword] = useState('');
  const [bookmarks, setBookmarks] = useState<DesktopBridgeBookmark[]>([]);
  const [bookmarkKeyword, setBookmarkKeyword] = useState('');
  const contentRef = useRef<HTMLDivElement | null>(null);
  const addressRef = useRef<InputRef>(null);
  const [pathname, setPathname] = useState(
    () => history.location?.pathname || '',
  );

  useEffect(() => {
    const unlisten = history.listen(({ location }) => {
      setPathname(location.pathname || '');
    });
    return unlisten;
  }, []);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) || tabs[0],
    [tabs, activeTabId],
  );
  const activeBrowser = activeTab?.kind === 'BROWSER' ? activeTab : null;
  const activeFile = activeTab?.kind === 'LOCAL_FILE' ? activeTab : null;
  const activeDirectory =
    activeTab?.kind === 'LOCAL_DIRECTORY' ? activeTab : null;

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
    void browserApi
      .bookmarks({})
      .then((list) => {
        if (alive) setBookmarks(list || []);
      })
      .catch(() => undefined);
    void browserApi
      .history({})
      .then((list) => {
        if (alive) setHistoryEntries(list || []);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [enabled, browserApi]);

  useEffect(() => {
    if (!enabled || !browserApi || !panel) return;
    const onFocus = () => {
      if (panel === 'history') {
        void browserApi
          .history(historyKeyword ? { keyword: historyKeyword } : {})
          .then((list) => setHistoryEntries(list || []))
          .catch(() => undefined);
      } else {
        void browserApi
          .bookmarks(bookmarkKeyword ? { keyword: bookmarkKeyword } : {})
          .then((list) => setBookmarks(list || []))
          .catch(() => undefined);
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [enabled, browserApi, panel, historyKeyword, bookmarkKeyword]);

  useEffect(() => {
    if (!activeBrowser || !contentRef.current || !tabsApi) return;
    let alive = true;
    let last = '';
    const report = () => {
      if (!alive) return;
      const el = contentRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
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
  }, [activeBrowser?.id, panel, tabsApi]);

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
          .catch((error) => message.error(errorMessage(error)));
      } else if (key === 'w' && activeTab?.closable) {
        event.preventDefault();
        void tabsApi
          .close(activeTab.id)
          .catch((error) => message.error(errorMessage(error)));
      } else if (key === 'l' && activeBrowser) {
        event.preventDefault();
        addressRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, tabsApi, activeTab, activeBrowser, message]);

  if (!enabled || !tabsApi || !browserApi || isAuthRoute(pathname)) {
    return <>{children}</>;
  }

  const refreshHistory = async (keyword = historyKeyword) => {
    const list = await browserApi.history(keyword ? { keyword } : {});
    setHistoryEntries(list || []);
  };

  const refreshBookmarks = async (keyword = bookmarkKeyword) => {
    const list = await browserApi.bookmarks(keyword ? { keyword } : {});
    setBookmarks(list || []);
  };

  const openPanel = (next: Exclude<PanelKind, null>) => {
    if (panel === next) {
      setPanel(null);
      return;
    }
    setPanel(next);
    if (next === 'history') {
      void refreshHistory().catch((error) =>
        message.error(errorMessage(error)),
      );
    } else {
      void refreshBookmarks().catch((error) =>
        message.error(errorMessage(error)),
      );
    }
  };

  const navigateTo = (tabId: string, value: string) => {
    const target = value.trim();
    if (!target) return;
    void browserApi
      .navigate(tabId, target)
      .catch((error) => message.error(errorMessage(error)));
  };

  const showAddMenu = tabsApi.showAddMenu;
  const activeUrl = activeBrowser?.blank ? '' : activeBrowser?.url || '';
  const activeUrlKey = comparableUrl(activeUrl);
  const currentBookmark = activeUrlKey
    ? bookmarks.find((bookmark) => comparableUrl(bookmark.url) === activeUrlKey)
    : undefined;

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
      message.error(errorMessage(error));
    }
  };

  const consoleVisible = !activeTab || activeTab.kind === 'CONSOLE';

  return (
    <div
      style={
        {
          height: '100vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: '#f5f5f7',
          [DESKTOP_CONTENT_HEIGHT_VAR]: `calc(100vh - ${TAB_BAR_HEIGHT}px)`,
        } as React.CSSProperties
      }
    >
      <div
        style={
          {
            height: TAB_BAR_HEIGHT,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: '0 8px',
            background: '#f0f1f3',
            borderBottom: '1px solid #d9d9d9',
            overflowX: 'auto',
            WebkitAppRegion: 'drag',
          } as React.CSSProperties
        }
      >
        <Space
          size={4}
          style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        >
          {tabs.map((tab) => {
            const active = tab.id === activeTabId;
            const label = tabLabel(tab, intl);
            return (
              <div
                key={tab.id}
                onClick={() => void tabsApi.activate(tab.id)}
                title={label}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  height: 28,
                  padding: '0 10px',
                  borderRadius: 7,
                  cursor: 'pointer',
                  maxWidth: 220,
                  background: active ? '#ffffff' : 'transparent',
                  boxShadow: active ? '0 1px 3px rgba(0,0,0,0.12)' : undefined,
                  fontSize: 12,
                }}
              >
                {tab.kind === 'LOCAL_DIRECTORY' && (
                  <FolderOutlined style={{ fontSize: 12 }} />
                )}
                {tab.kind === 'LOCAL_FILE' && (
                  <FileOutlined style={{ fontSize: 12 }} />
                )}
                {tab.kind === 'BROWSER' && tab.faviconUrl && (
                  <img
                    src={tab.faviconUrl}
                    alt=""
                    width={14}
                    height={14}
                    style={{ flexShrink: 0 }}
                  />
                )}
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tab.kind === 'BROWSER' && tab.controlledByAgent ? '🤖 ' : ''}
                  {label}
                </span>
                {tab.controlledByAgent && (
                  <Tag
                    color="blue"
                    style={{ margin: 0, fontSize: 10, lineHeight: '16px' }}
                  >
                    {t(intl, 'desktop.browser.agentBadge', 'Agent')}
                  </Tag>
                )}
                {tab.closable && (
                  <CloseOutlined
                    style={{ fontSize: 10, color: '#8c8c8c' }}
                    onClick={(event) => {
                      event.stopPropagation();
                      void tabsApi
                        .close(tab.id)
                        .catch((error) => message.error(errorMessage(error)));
                    }}
                  />
                )}
              </div>
            );
          })}
        </Space>
        {showAddMenu ? (
          <Button
            type="text"
            size="small"
            icon={<PlusOutlined />}
            title={t(
              intl,
              'desktop.browser.addMenu',
              'New tab or open local folder',
            )}
            onClick={() =>
              void showAddMenu().catch((error) =>
                message.error(errorMessage(error)),
              )
            }
            style={
              {
                WebkitAppRegion: 'no-drag',
                marginLeft: 4,
              } as React.CSSProperties
            }
          />
        ) : (
          <Dropdown
            trigger={['click']}
            menu={{
              items: [
                {
                  key: 'browser',
                  label: t(
                    intl,
                    'desktop.browser.newBrowserTab',
                    'New browser tab',
                  ),
                },
                {
                  key: 'directory',
                  label: t(
                    intl,
                    'desktop.browser.openLocalDirectory',
                    'Open local folder...',
                  ),
                },
              ],
              onClick: async ({ key }) => {
                try {
                  if (key === 'browser') await tabsApi.createBrowser();
                  if (key === 'directory') {
                    await tabsApi.createLocalDirectory();
                  }
                } catch (error) {
                  message.error(errorMessage(error));
                }
              },
            }}
          >
            <Button
              type="text"
              size="small"
              icon={<PlusOutlined />}
              style={
                {
                  WebkitAppRegion: 'no-drag',
                  marginLeft: 4,
                } as React.CSSProperties
              }
            />
          </Dropdown>
        )}
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {activeBrowser && (
          <>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 10px',
                background: '#fff',
                borderBottom: '1px solid #e8e8e8',
              }}
            >
              <Button
                size="small"
                type="text"
                title={t(intl, 'desktop.browser.back', 'Back')}
                icon={<ArrowLeftOutlined />}
                disabled={!activeBrowser.canGoBack}
                onClick={() =>
                  void browserApi
                    .back(activeBrowser.id)
                    .catch((error) => message.error(errorMessage(error)))
                }
              />
              <Button
                size="small"
                type="text"
                title={t(intl, 'desktop.browser.forward', 'Forward')}
                icon={<ArrowRightOutlined />}
                disabled={!activeBrowser.canGoForward}
                onClick={() =>
                  void browserApi
                    .forward(activeBrowser.id)
                    .catch((error) => message.error(errorMessage(error)))
                }
              />
              <Button
                size="small"
                type="text"
                title={
                  activeBrowser.loading
                    ? t(intl, 'desktop.browser.stop', 'Stop loading')
                    : t(intl, 'desktop.browser.reload', 'Reload')
                }
                icon={
                  activeBrowser.loading ? <StopOutlined /> : <ReloadOutlined />
                }
                onClick={() =>
                  void (
                    activeBrowser.loading
                      ? browserApi.stop(activeBrowser.id)
                      : browserApi.reload(activeBrowser.id)
                  ).catch((error) => message.error(errorMessage(error)))
                }
              />
              <Input
                ref={addressRef}
                size="small"
                value={address}
                onFocus={() => setAddressFocused(true)}
                onBlur={() => setAddressFocused(false)}
                onChange={(event) => setAddress(event.target.value)}
                onPressEnter={() => {
                  const value = address.trim();
                  if (value) {
                    setAddressFocused(false);
                    navigateTo(activeBrowser.id, value);
                  }
                }}
                placeholder={t(
                  intl,
                  'desktop.browser.addressPlaceholder',
                  'Enter an http/https URL and press Enter',
                )}
                style={{ flex: 1 }}
              />
              <Button
                size="small"
                type="text"
                title={
                  currentBookmark
                    ? t(
                        intl,
                        'desktop.browser.bookmarkRemove',
                        'Remove bookmark',
                      )
                    : t(
                        intl,
                        'desktop.browser.bookmarkAdd',
                        'Bookmark current page',
                      )
                }
                icon={
                  currentBookmark ? (
                    <StarFilled style={{ color: '#faad14' }} />
                  ) : (
                    <StarOutlined />
                  )
                }
                disabled={!activeUrl}
                onClick={() => void toggleBookmark()}
              />
              <Button
                size="small"
                type={panel === 'history' ? 'primary' : 'text'}
                icon={<HistoryOutlined />}
                title={t(intl, 'desktop.browser.history', 'History')}
                onClick={() => openPanel('history')}
              />
              <Button
                size="small"
                type={panel === 'bookmarks' ? 'primary' : 'text'}
                icon={<BookOutlined />}
                title={t(intl, 'desktop.browser.bookmarks', 'Bookmarks')}
                onClick={() => openPanel('bookmarks')}
              />
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex' }}>
              <div
                ref={contentRef}
                style={{
                  flex: 1,
                  minWidth: 0,
                  position: 'relative',
                  background: '#fff',
                  overflow: 'auto',
                }}
              >
                {activeBrowser.blank && (
                  <div style={{ padding: 60, textAlign: 'center' }}>
                    <Typography.Title level={4}>
                      {t(intl, 'desktop.browser.newTab', 'New tab')}
                    </Typography.Title>
                    <div style={{ maxWidth: 560, margin: '16px auto' }}>
                      <Input.Search
                        size="large"
                        placeholder={t(
                          intl,
                          'desktop.browser.navigatePlaceholder',
                          'Enter a URL',
                        )}
                        enterButton={t(intl, 'desktop.browser.open', 'Open')}
                        onSearch={(value) =>
                          navigateTo(activeBrowser.id, value)
                        }
                      />
                    </div>
                    {historyEntries.length > 0 && (
                      <div
                        style={{
                          maxWidth: 560,
                          margin: '24px auto',
                          textAlign: 'left',
                        }}
                      >
                        <Typography.Text type="secondary">
                          {t(
                            intl,
                            'desktop.browser.recent',
                            'Recently visited',
                          )}
                        </Typography.Text>
                        {historyEntries
                          .slice()
                          .sort((a, b) => b.visitedAt - a.visitedAt)
                          .slice(0, 8)
                          .map((entry) => (
                            <div
                              key={entry.clientEntryId}
                              style={{
                                padding: '4px 0',
                                cursor: 'pointer',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                              onClick={() =>
                                navigateTo(activeBrowser.id, entry.url)
                              }
                            >
                              {entry.title || entry.url}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              {panel && (
                <div
                  style={{
                    width: 320,
                    flexShrink: 0,
                    borderLeft: '1px solid #e8e8e8',
                    background: '#fff',
                    display: 'flex',
                    flexDirection: 'column',
                    padding: 10,
                    gap: 8,
                  }}
                >
                  {panel === 'history' ? (
                    <>
                      <Typography.Text strong>
                        {t(intl, 'desktop.browser.history', 'History')}
                      </Typography.Text>
                      <Input.Search
                        size="small"
                        value={historyKeyword}
                        onChange={(event) =>
                          setHistoryKeyword(event.target.value)
                        }
                        onSearch={(value) => {
                          void refreshHistory(value).catch((error) =>
                            message.error(errorMessage(error)),
                          );
                        }}
                        placeholder={t(
                          intl,
                          'desktop.browser.historySearch',
                          'Search title or URL',
                        )}
                      />
                      <Popconfirm
                        title={t(
                          intl,
                          'desktop.browser.historyClearConfirm',
                          'Clear all browsing history? This cannot be undone.',
                        )}
                        okText={t(intl, 'desktop.browser.confirm', 'Confirm')}
                        cancelText={t(intl, 'desktop.browser.cancel', 'Cancel')}
                        onConfirm={() => {
                          void browserApi
                            .clearHistory()
                            .then(() => refreshHistory())
                            .catch((error) =>
                              message.error(errorMessage(error)),
                            );
                        }}
                      >
                        <Button size="small" danger>
                          {t(
                            intl,
                            'desktop.browser.historyClear',
                            'Clear history',
                          )}
                        </Button>
                      </Popconfirm>
                      <div style={{ flex: 1, overflow: 'auto' }}>
                        {historyEntries.length === 0 ? (
                          <Empty
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description={t(
                              intl,
                              'desktop.browser.historyEmpty',
                              'No history',
                            )}
                          />
                        ) : (
                          historyEntries.map((entry) => (
                            <div
                              key={entry.clientEntryId}
                              style={{
                                padding: '6px 0',
                                borderBottom: '1px solid #f0f0f0',
                              }}
                            >
                              <div
                                style={{
                                  cursor: 'pointer',
                                  fontSize: 12,
                                  wordBreak: 'break-all',
                                }}
                                onClick={() =>
                                  navigateTo(activeBrowser.id, entry.url)
                                }
                              >
                                {entry.title || entry.url}
                              </div>
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  fontSize: 11,
                                  color: '#8c8c8c',
                                  gap: 8,
                                }}
                              >
                                <span
                                  style={{
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    maxWidth: 240,
                                  }}
                                >
                                  {entry.url}
                                </span>
                                <a
                                  onClick={() => {
                                    void browserApi
                                      .deleteHistory(entry.clientEntryId)
                                      .then(() => refreshHistory())
                                      .catch((error) =>
                                        message.error(errorMessage(error)),
                                      );
                                  }}
                                >
                                  {t(intl, 'desktop.browser.delete', 'Delete')}
                                </a>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      <Typography.Text strong>
                        {t(intl, 'desktop.browser.bookmarks', 'Bookmarks')}
                      </Typography.Text>
                      <Input.Search
                        size="small"
                        value={bookmarkKeyword}
                        onChange={(event) =>
                          setBookmarkKeyword(event.target.value)
                        }
                        onSearch={(value) => {
                          void refreshBookmarks(value).catch((error) =>
                            message.error(errorMessage(error)),
                          );
                        }}
                        placeholder={t(
                          intl,
                          'desktop.browser.bookmarksSearch',
                          'Search bookmarks',
                        )}
                      />
                      <div style={{ flex: 1, overflow: 'auto' }}>
                        {bookmarks.length === 0 ? (
                          <Empty
                            image={Empty.PRESENTED_IMAGE_SIMPLE}
                            description={t(
                              intl,
                              'desktop.browser.bookmarksEmpty',
                              'No bookmarks',
                            )}
                          />
                        ) : (
                          bookmarks.map((entry) => (
                            <div
                              key={entry.clientBookmarkId}
                              style={{
                                padding: '6px 0',
                                borderBottom: '1px solid #f0f0f0',
                              }}
                            >
                              <div
                                style={{
                                  cursor: 'pointer',
                                  fontSize: 12,
                                  wordBreak: 'break-all',
                                }}
                                onClick={() =>
                                  navigateTo(activeBrowser.id, entry.url)
                                }
                              >
                                {entry.title || entry.url}
                              </div>
                              <div
                                style={{
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  fontSize: 11,
                                  color: '#8c8c8c',
                                  gap: 8,
                                }}
                              >
                                <span
                                  style={{
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                    maxWidth: 240,
                                  }}
                                >
                                  {entry.url}
                                </span>
                                <a
                                  onClick={() => {
                                    void browserApi
                                      .deleteBookmark(entry.clientBookmarkId)
                                      .then(() => refreshBookmarks())
                                      .catch((error) =>
                                        message.error(errorMessage(error)),
                                      );
                                  }}
                                >
                                  {t(intl, 'desktop.browser.delete', 'Delete')}
                                </a>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}

        {activeFile && (
          <LocalFileViewer
            key={activeFile.id}
            tab={activeFile}
            filesApi={filesApi}
            onError={(error) => message.error(errorMessage(error))}
          />
        )}

        {activeDirectory && (
          <DirectoryExplorer
            key={activeDirectory.id}
            tab={activeDirectory}
            filesApi={filesApi}
            onError={(error) => message.error(errorMessage(error))}
          />
        )}

        <div
          style={{
            display: consoleVisible ? 'flex' : 'none',
            flex: 1,
            minHeight: 0,
            flexDirection: 'column',
            overflow: 'hidden',
            // Console layouts use fixed headers/siders; keep them inside the content
            // area so they never cover the desktop tab strip.
            contain: 'layout',
          }}
        >
          {children}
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
  }, [directoryId, filesApi]);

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
    }, 250);
    return () => window.clearTimeout(timer);
  }, [keyword, directoryId, filesApi]);

  const loadChildren = async (path: string) => {
    if (!filesApi?.listDirectory || !directoryId || children[path]) return;
    setLoadingPaths((prev) => ({ ...prev, [path]: true }));
    try {
      const rows = await filesApi.listDirectory(directoryId, path);
      setChildren((prev) => ({ ...prev, [path]: rows || [] }));
    } catch (error) {
      onError(error);
    } finally {
      setLoadingPaths((prev) => ({ ...prev, [path]: false }));
    }
  };

  const toggleDirectory = (entry: DesktopBridgeDirectoryEntry) => {
    const next = !expanded[entry.path];
    setExpanded((prev) => ({ ...prev, [entry.path]: next }));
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
          <div
            title={entry.path}
            onClick={() =>
              entry.isDirectory ? toggleDirectory(entry) : setSelected(entry)
            }
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              padding: '3px 6px',
              paddingLeft: 8 + depth * 14,
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 12,
              background: isSelected ? '#e6f4ff' : undefined,
              color: isSelected ? '#1677ff' : '#262626',
            }}
          >
            {entry.isDirectory ? (
              isExpanded ? (
                <DownOutlined style={{ fontSize: 10 }} />
              ) : (
                <RightOutlined style={{ fontSize: 10 }} />
              )
            ) : (
              <span style={{ width: 10, flexShrink: 0 }} />
            )}
            {entry.isDirectory ? (
              <FolderOutlined style={{ fontSize: 13, color: '#faad14' }} />
            ) : (
              <FileOutlined style={{ fontSize: 13, color: '#8c8c8c' }} />
            )}
            <span
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {entry.name}
            </span>
          </div>
          {entry.isDirectory && isExpanded ? (
            loadingPaths[entry.path] ? (
              <div
                style={{
                  paddingLeft: 28 + depth * 14,
                  paddingTop: 2,
                  paddingBottom: 2,
                  fontSize: 11,
                  color: '#8c8c8c',
                }}
              >
                {t(intl, 'desktop.browser.localFile.loading', 'Loading')}
              </div>
            ) : childEntries && childEntries.length > 0 ? (
              renderEntries(childEntries, depth + 1)
            ) : (
              <div
                style={{
                  paddingLeft: 28 + depth * 14,
                  paddingTop: 2,
                  paddingBottom: 2,
                  fontSize: 11,
                  color: '#8c8c8c',
                }}
              >
                {t(
                  intl,
                  'desktop.browser.directory.empty',
                  'This folder is empty',
                )}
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
    <div
      style={{
        flex: 1,
        minHeight: 0,
        minWidth: 0,
        display: 'flex',
        overflow: 'hidden',
        background: '#fff',
      }}
    >
      <div
        style={{
          width: 280,
          flexShrink: 0,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
          borderRight: '1px solid #e8e8e8',
          background: '#fafafa',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '10px 12px 6px',
            fontSize: 13,
            fontWeight: 600,
            color: '#262626',
          }}
        >
          <FolderOutlined />
          <span
            title={tab.directoryName}
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {tab.directoryName ||
              t(intl, 'desktop.browser.localDirectory', 'Local folder')}
          </span>
        </div>
        <div style={{ padding: '0 10px 8px' }}>
          <Input
            size="small"
            allowClear
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={t(
              intl,
              'desktop.browser.directory.filter',
              'Filter files',
            )}
          />
        </div>
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflow: 'auto',
            padding: '0 6px 8px',
          }}
        >
          {directoryUnavailable ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t(
                intl,
                'desktop.browser.directory.unavailable',
                'Cannot read local folder',
              )}
              style={{ marginTop: 24 }}
            />
          ) : query ? (
            searching ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t(
                  intl,
                  'desktop.browser.localFile.loading',
                  'Loading',
                )}
                style={{ marginTop: 24 }}
              />
            ) : searchResults.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t(
                  intl,
                  'desktop.browser.directory.noMatches',
                  'No matching files',
                )}
                style={{ marginTop: 24 }}
              />
            ) : (
              searchResults.map((entry) => {
                const isSelected = selected?.path === entry.path;
                return (
                  <div
                    key={entry.path}
                    title={entry.path}
                    onClick={() => setSelected(entry)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 6px',
                      borderRadius: 4,
                      cursor: 'pointer',
                      background: isSelected ? '#e6f4ff' : undefined,
                      color: isSelected ? '#1677ff' : '#262626',
                    }}
                  >
                    <FileOutlined style={{ fontSize: 13, color: '#8c8c8c' }} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: 12,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {entry.name}
                      </div>
                      <div
                        style={{
                          fontSize: 10,
                          color: '#8c8c8c',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {entry.path}
                      </div>
                    </div>
                  </div>
                );
              })
            )
          ) : loadingRoot ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t(
                intl,
                'desktop.browser.localFile.loading',
                'Loading',
              )}
              style={{ marginTop: 24 }}
            />
          ) : rootEntries.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t(
                intl,
                'desktop.browser.directory.empty',
                'This folder is empty',
              )}
              style={{ marginTop: 24 }}
            />
          ) : (
            renderEntries(rootEntries, 0)
          )}
        </div>
      </div>

      <div
        style={{
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {selectedTab ? (
          <LocalFileViewer
            key={selectedTab.fileId}
            tab={selectedTab}
            filesApi={filesApi}
            onError={onError}
          />
        ) : (
          <div
            style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#fff',
            }}
          >
            <Empty
              image={
                <FolderOutlined style={{ fontSize: 42, color: '#bfbfbf' }} />
              }
              description={
                <div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 500,
                      color: '#595959',
                      marginBottom: 4,
                    }}
                  >
                    {t(
                      intl,
                      'desktop.browser.directory.openFileTitle',
                      'Open file',
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: '#8c8c8c' }}>
                    {t(
                      intl,
                      'desktop.browser.directory.selectFile',
                      'Select a file to open',
                    )}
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
              body.length > 500_000 ? `${body.slice(0, 500_000)}\n...` : body,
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
  }, [tab.id, tab.fileId, tab.fileKind, filesApi]);

  const sizeText =
    tab.size != null
      ? `${Math.max(1, Math.round(Number(tab.size) / 1024))} KB`
      : '';
  const fileName =
    tab.fileName ||
    tab.title ||
    t(intl, 'desktop.browser.localFile', 'Local file');

  return (
    <div
      style={{
        flex: 1,
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        background: '#fff',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '8px 12px',
          borderBottom: '1px solid #e8e8e8',
          fontSize: 12,
          color: '#595959',
        }}
      >
        <span>
          {fileName} · {tab.mime} · {sizeText}
        </span>
        {tab.fileId && filesApi?.open && (
          <Button
            size="small"
            onClick={() => {
              void filesApi.open?.(tab.fileId as string).catch(onError);
            }}
          >
            {t(
              intl,
              'desktop.browser.localFile.openExternal',
              'Open with system app',
            )}
          </Button>
        )}
      </div>
      <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: 12 }}>
        {loading ? (
          <Empty
            description={t(
              intl,
              'desktop.browser.localFile.loading',
              'Loading',
            )}
          />
        ) : !fileUrl ? (
          <Empty
            description={t(
              intl,
              'desktop.browser.localFile.unpreviewable',
              'Cannot preview this file',
            )}
          />
        ) : tab.fileKind === 'image' ? (
          <img src={fileUrl} alt={fileName} style={{ maxWidth: '100%' }} />
        ) : tab.fileKind === 'pdf' ? (
          <iframe
            title={fileName}
            src={fileUrl}
            style={{ width: '100%', height: '100%', border: 0 }}
          />
        ) : tab.fileKind === 'audio' ? (
          // biome-ignore lint/a11y/useMediaCaption: local file preview has no caption track
          <audio src={fileUrl} controls style={{ width: '100%' }} />
        ) : tab.fileKind === 'video' ? (
          // biome-ignore lint/a11y/useMediaCaption: local file preview has no caption track
          <video src={fileUrl} controls style={{ width: '100%' }} />
        ) : tab.fileKind === 'text' || tab.fileKind === 'markdown' ? (
          <pre
            style={{
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              margin: 0,
              fontSize: 12,
            }}
          >
            {text}
          </pre>
        ) : (
          <Empty
            description={t(
              intl,
              'desktop.browser.localFile.binaryHint',
              'Preview is not supported for this file type; open it with a system app',
            )}
          />
        )}
      </div>
    </div>
  );
}
