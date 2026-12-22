import {
  BookOutlined,
  CloseOutlined,
  DeleteOutlined,
  HistoryOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { getIntl } from '@umijs/max';
import { Button, Empty, Input, Popconfirm, Spin } from 'antd';
import { BrandMark } from '@/components/ui/BrandMark';
import type {
  DesktopBridgeBookmark,
  DesktopBridgeHistoryEntry,
} from '@/utils/desktopBridge';
import { DesktopBrowserSiteIcon } from './DesktopBrowserSiteIcon';
import {
  displayUrl,
  formatHistoryDay,
  formatVisitTime,
  groupHistoryEntries,
  hostOfUrl,
} from './desktopBrowserModel';
import { DESKTOP_SHELL } from './desktopConstants';

interface DesktopBrowserSidePanelProps {
  mode: 'history' | 'bookmarks';
  historyEntries: DesktopBridgeHistoryEntry[];
  bookmarks: DesktopBridgeBookmark[];
  keyword: string;
  loading?: boolean;
  onKeywordChange: (value: string) => void;
  onClose: () => void;
  onNavigate: (url: string) => void;
  onDeleteHistory: (clientEntryId: string) => void;
  onClearHistory: () => void;
  onDeleteBookmark: (clientBookmarkId: string) => void;
}

export function DesktopBrowserSidePanel({
  mode,
  historyEntries,
  bookmarks,
  keyword,
  loading = false,
  onKeywordChange,
  onClose,
  onNavigate,
  onDeleteHistory,
  onClearHistory,
  onDeleteBookmark,
}: DesktopBrowserSidePanelProps) {
  const intl = getIntl();
  const t = (id: string) => intl.formatMessage({ id });
  const isHistory = mode === 'history';
  const historyGroups = groupHistoryEntries(historyEntries);

  return (
    <aside className="desktop-browser-panel">
      <div className="desktop-browser-panel-head">
        <div className="desktop-browser-panel-title">
          {isHistory ? <HistoryOutlined /> : <BookOutlined />}
          <span>
            {t(
              isHistory
                ? 'desktop.browser.history'
                : 'desktop.browser.bookmarks',
            )}
          </span>
        </div>
        <button
          type="button"
          className="desktop-browser-panel-close"
          aria-label={t('desktop.common.close')}
          title={t('desktop.common.close')}
          onClick={onClose}
        >
          <CloseOutlined />
        </button>
      </div>

      <div className="desktop-browser-panel-tools">
        <Input
          size="small"
          allowClear
          prefix={<SearchOutlined />}
          value={keyword}
          onChange={(event) => onKeywordChange(event.target.value)}
          placeholder={t(
            isHistory
              ? 'desktop.browser.historySearch'
              : 'desktop.browser.bookmarksSearch',
          )}
        />
        {isHistory ? (
          <Popconfirm
            title={t('desktop.browser.historyClearConfirm')}
            okText={t('desktop.browser.confirm')}
            cancelText={t('desktop.browser.cancel')}
            onConfirm={onClearHistory}
          >
            <Button size="small" danger>
              {t('desktop.browser.historyClear')}
            </Button>
          </Popconfirm>
        ) : null}
      </div>

      <div className="desktop-browser-panel-list">
        <Spin spinning={loading}>
          {isHistory ? (
            historyEntries.length === 0 ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t('desktop.browser.historyEmpty')}
              />
            ) : (
              historyGroups.map((group) => (
                <section className="desktop-history-group" key={group.day}>
                  <div className="desktop-history-day">
                    {group.day === formatHistoryDay(Date.now())
                      ? t('desktop.browser.historyToday')
                      : group.day}
                  </div>
                  {group.entries.map((entry) => (
                    <div
                      key={entry.clientEntryId}
                      className="desktop-browser-panel-row"
                    >
                      <button
                        type="button"
                        className="desktop-browser-panel-item"
                        title={entry.url}
                        onClick={() => onNavigate(entry.url)}
                      >
                        <DesktopBrowserSiteIcon
                          faviconUrl={entry.faviconUrl}
                          title={entry.title}
                        />
                        <span className="desktop-browser-panel-item-copy">
                          <span className="desktop-browser-panel-item-title">
                            {entry.title || displayUrl(entry.url)}
                          </span>
                          <span className="desktop-browser-panel-url">
                            {hostOfUrl(entry.url)} ·{' '}
                            {formatVisitTime(entry.visitedAt)}
                          </span>
                        </span>
                        {entry.visitedBy === 'AGENT' ? (
                          <span className="desktop-ai-visit-badge compact">
                            <BrandMark
                              size={DESKTOP_SHELL.TAB_AGENT_MARK_SIZE}
                              className="desktop-ai-visit-mark"
                            />
                            {t('desktop.browser.aiVisited')}
                          </span>
                        ) : null}
                      </button>
                      <button
                        type="button"
                        className="desktop-browser-panel-delete"
                        title={t('desktop.browser.delete')}
                        aria-label={t('desktop.browser.delete')}
                        onClick={() => onDeleteHistory(entry.clientEntryId)}
                      >
                        <DeleteOutlined />
                      </button>
                    </div>
                  ))}
                </section>
              ))
            )
          ) : bookmarks.length === 0 ? (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={t('desktop.browser.bookmarksEmpty')}
            />
          ) : (
            bookmarks.map((bookmark) => (
              <div
                key={bookmark.clientBookmarkId}
                className="desktop-browser-panel-row"
              >
                <button
                  type="button"
                  className="desktop-browser-panel-item"
                  title={bookmark.url}
                  onClick={() => onNavigate(bookmark.url)}
                >
                  <DesktopBrowserSiteIcon
                    faviconUrl={bookmark.faviconUrl}
                    title={bookmark.title}
                  />
                  <span className="desktop-browser-panel-item-copy">
                    <span className="desktop-browser-panel-item-title">
                      {bookmark.title || displayUrl(bookmark.url)}
                    </span>
                    <span className="desktop-browser-panel-url">
                      {hostOfUrl(bookmark.url)}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  className="desktop-browser-panel-delete"
                  title={t('desktop.browser.delete')}
                  aria-label={t('desktop.browser.delete')}
                  onClick={() => onDeleteBookmark(bookmark.clientBookmarkId)}
                >
                  <DeleteOutlined />
                </button>
              </div>
            ))
          )}
        </Spin>
      </div>
    </aside>
  );
}
