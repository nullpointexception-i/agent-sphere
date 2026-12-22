import {
  BookOutlined,
  FolderOpenOutlined,
  GlobalOutlined,
  HistoryOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { getIntl } from '@umijs/max';
import { type FormEvent, useMemo, useState } from 'react';
import { BrandMark } from '@/components/ui/BrandMark';
import type {
  DesktopBridgeBookmark,
  DesktopBridgeHistoryEntry,
} from '@/utils/desktopBridge';
import { DesktopBrowserSiteIcon } from './DesktopBrowserSiteIcon';
import { displayUrl, formatVisitTime, hostOfUrl } from './desktopBrowserModel';
import { DESKTOP_SHELL } from './desktopConstants';

interface DesktopBrowserNewTabProps {
  historyEntries: DesktopBridgeHistoryEntry[];
  bookmarks: DesktopBridgeBookmark[];
  onNavigate: (value: string) => void;
  onOpenHistory: () => void;
  onOpenBookmarks: () => void;
  onOpenLocalDirectory?: () => void;
}

export function DesktopBrowserNewTab({
  historyEntries,
  bookmarks,
  onNavigate,
  onOpenHistory,
  onOpenBookmarks,
  onOpenLocalDirectory,
}: DesktopBrowserNewTabProps) {
  const intl = getIntl();
  const [value, setValue] = useState('');
  const t = (id: string) => intl.formatMessage({ id });
  const recent = useMemo(
    () =>
      [...historyEntries]
        .sort((a, b) => (b.visitedAt || 0) - (a.visitedAt || 0))
        .slice(0, DESKTOP_SHELL.RECENT_HISTORY_LIMIT),
    [historyEntries],
  );
  const shortcuts = useMemo(
    () => bookmarks.slice(0, DESKTOP_SHELL.NEW_TAB_BOOKMARK_LIMIT),
    [bookmarks],
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const target = value.trim();
    if (!target) return;
    onNavigate(target);
    setValue('');
  };

  return (
    <div className="desktop-browser-blank desktop-newtab">
      <div className="desktop-newtab-inner">
        <div className="desktop-newtab-hero">
          <BrandMark size={DESKTOP_SHELL.NEW_TAB_BRAND_SIZE} />
          <div className="desktop-newtab-hero-copy">
            <h2>{t('desktop.browser.newTab')}</h2>
            <p>{t('desktop.browser.newTabSubtitle')}</p>
          </div>
        </div>

        <form className="desktop-newtab-search" onSubmit={submit}>
          <span className="desktop-newtab-search-icon" aria-hidden="true">
            <GlobalOutlined />
          </span>
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={t('desktop.browser.navigatePlaceholder')}
            aria-label={t('desktop.browser.addressLabel')}
          />
          <button type="submit" disabled={!value.trim()}>
            {t('desktop.browser.open')}
          </button>
        </form>

        <div className="desktop-newtab-quick-actions">
          <button type="button" onClick={onOpenBookmarks}>
            <BookOutlined />
            {t('desktop.browser.bookmarks')}
          </button>
          <button type="button" onClick={onOpenHistory}>
            <HistoryOutlined />
            {t('desktop.browser.history')}
          </button>
          {onOpenLocalDirectory ? (
            <button type="button" onClick={onOpenLocalDirectory}>
              <FolderOpenOutlined />
              {t('desktop.browser.openLocalDirectory')}
            </button>
          ) : null}
        </div>

        {shortcuts.length > 0 ? (
          <section className="desktop-newtab-section">
            <div className="desktop-newtab-section-head">
              <h3>{t('desktop.browser.quickBookmarks')}</h3>
              <button type="button" onClick={onOpenBookmarks}>
                {t('desktop.browser.viewAll')}
                <RightOutlined />
              </button>
            </div>
            <div className="desktop-shortcut-grid">
              {shortcuts.map((bookmark) => (
                <button
                  key={bookmark.clientBookmarkId}
                  type="button"
                  className="desktop-shortcut-card"
                  title={bookmark.url}
                  onClick={() => onNavigate(bookmark.url)}
                >
                  <DesktopBrowserSiteIcon
                    faviconUrl={bookmark.faviconUrl}
                    title={bookmark.title}
                    className="desktop-shortcut-icon"
                  />
                  <span className="desktop-shortcut-copy">
                    <strong>
                      {bookmark.title || displayUrl(bookmark.url)}
                    </strong>
                    <small>{hostOfUrl(bookmark.url)}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        <section className="desktop-newtab-section">
          <div className="desktop-newtab-section-head">
            <h3>{t('desktop.browser.recent')}</h3>
            {recent.length > 0 ? (
              <button type="button" onClick={onOpenHistory}>
                {t('desktop.browser.viewAll')}
                <RightOutlined />
              </button>
            ) : null}
          </div>
          {recent.length === 0 ? (
            <div className="desktop-newtab-empty">
              <HistoryOutlined />
              <span>{t('desktop.browser.noRecent')}</span>
            </div>
          ) : (
            <div className="desktop-recent-grid">
              {recent.map((entry) => (
                <button
                  key={entry.clientEntryId}
                  type="button"
                  className="desktop-recent-card"
                  title={entry.url}
                  onClick={() => onNavigate(entry.url)}
                >
                  <DesktopBrowserSiteIcon
                    faviconUrl={entry.faviconUrl}
                    title={entry.title}
                    className="desktop-recent-icon"
                  />
                  <span className="desktop-recent-copy">
                    <strong>{entry.title || displayUrl(entry.url)}</strong>
                    <small>
                      {hostOfUrl(entry.url)} ·{' '}
                      {formatVisitTime(entry.visitedAt)}
                    </small>
                  </span>
                  {entry.visitedBy === 'AGENT' ? (
                    <span className="desktop-ai-visit-badge">
                      <BrandMark
                        size={DESKTOP_SHELL.TAB_AGENT_MARK_SIZE}
                        className="desktop-ai-visit-mark"
                      />
                      {t('desktop.browser.aiVisited')}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
