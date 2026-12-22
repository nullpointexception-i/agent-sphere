import type {
  DesktopBridgeBookmark,
  DesktopBridgeHistoryEntry,
} from '@/utils/desktopBridge';

export const DESKTOP_ERROR_INVALID_URL = 'DESKTOP_INVALID_URL';
export const DESKTOP_ERROR_INVALID_BOOKMARK_URL =
  'DESKTOP_INVALID_BOOKMARK_URL';

export interface DesktopOmniboxSuggestion {
  key: string;
  kind: 'url' | 'history' | 'bookmark';
  title: string;
  url: string;
  faviconUrl?: string;
  visitedAt?: number;
  visitedBy?: 'USER' | 'AGENT';
}

export function comparableUrl(raw?: string | null): string {
  const value = (raw || '').trim();
  if (!value) return '';
  try {
    return new URL(value).toString();
  } catch {
    return value;
  }
}

export function hostOfUrl(raw?: string | null): string {
  const value = (raw || '').trim();
  if (!value) return '';
  try {
    return new URL(value).hostname.replace(/^www\./i, '');
  } catch {
    return value;
  }
}

export function displayUrl(raw?: string | null): string {
  const value = (raw || '').trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    const hostPath = `${url.host}${url.pathname === '/' ? '' : url.pathname}`;
    return `${hostPath}${url.search}${url.hash}`;
  } catch {
    return value;
  }
}

export function isLikelyHttpUrl(raw?: string | null): boolean {
  const value = (raw || '').trim();
  if (!value || /\s/.test(value)) return false;
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)
    ? value
    : `https://${value}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return Boolean(
      url.hostname &&
        (url.hostname.includes('.') || url.hostname === 'localhost'),
    );
  } catch {
    return false;
  }
}

export function normalizeSuggestionUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)
    ? value
    : `https://${value}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function formatVisitTime(visitedAt?: number): string {
  if (!visitedAt) return '';
  const date = new Date(visitedAt);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function formatHistoryDay(visitedAt?: number): string {
  if (!visitedAt) return '';
  const date = new Date(visitedAt);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
}

export function groupHistoryEntries(
  entries: DesktopBridgeHistoryEntry[],
): Array<{ day: string; entries: DesktopBridgeHistoryEntry[] }> {
  const sorted = [...entries].sort(
    (a, b) => (b.visitedAt || 0) - (a.visitedAt || 0),
  );
  const groups: Array<{ day: string; entries: DesktopBridgeHistoryEntry[] }> =
    [];
  for (const entry of sorted) {
    const day = formatHistoryDay(entry.visitedAt) || '-';
    const last = groups[groups.length - 1];
    if (last && last.day === day) {
      last.entries.push(entry);
    } else {
      groups.push({ day, entries: [entry] });
    }
  }
  return groups;
}

export function buildOmniboxSuggestions(
  query: string,
  history: DesktopBridgeHistoryEntry[],
  bookmarks: DesktopBridgeBookmark[],
  limit = 6,
): DesktopOmniboxSuggestion[] {
  const keyword = query.trim().toLowerCase();
  const out: DesktopOmniboxSuggestion[] = [];
  const seen = new Set<string>();
  const push = (item: DesktopOmniboxSuggestion) => {
    if (out.length >= limit) return;
    const key = comparableUrl(item.url);
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(item);
  };

  if (keyword && isLikelyHttpUrl(query)) {
    const url = normalizeSuggestionUrl(query);
    if (url) {
      push({
        key: `url:${url}`,
        kind: 'url',
        title: query.trim(),
        url,
      });
    }
  }

  const recent = [...history].sort(
    (a, b) => (b.visitedAt || 0) - (a.visitedAt || 0),
  );
  if (!keyword) {
    for (const bookmark of bookmarks) {
      push({
        key: `bookmark:${bookmark.clientBookmarkId}`,
        kind: 'bookmark',
        title: bookmark.title || bookmark.url,
        url: bookmark.url,
        faviconUrl: bookmark.faviconUrl,
      });
    }
    for (const entry of recent) {
      push({
        key: `history:${entry.clientEntryId}`,
        kind: 'history',
        title: entry.title || entry.url,
        url: entry.url,
        faviconUrl: entry.faviconUrl,
        visitedAt: entry.visitedAt,
        visitedBy: entry.visitedBy,
      });
    }
    return out;
  }

  for (const entry of recent) {
    const hay = `${entry.title || ''} ${entry.url}`.toLowerCase();
    if (!hay.includes(keyword)) continue;
    push({
      key: `history:${entry.clientEntryId}`,
      kind: 'history',
      title: entry.title || entry.url,
      url: entry.url,
      faviconUrl: entry.faviconUrl,
      visitedAt: entry.visitedAt,
      visitedBy: entry.visitedBy,
    });
  }
  for (const bookmark of bookmarks) {
    const hay = `${bookmark.title || ''} ${bookmark.url}`.toLowerCase();
    if (!hay.includes(keyword)) continue;
    push({
      key: `bookmark:${bookmark.clientBookmarkId}`,
      kind: 'bookmark',
      title: bookmark.title || bookmark.url,
      url: bookmark.url,
      faviconUrl: bookmark.faviconUrl,
    });
  }
  return out;
}
