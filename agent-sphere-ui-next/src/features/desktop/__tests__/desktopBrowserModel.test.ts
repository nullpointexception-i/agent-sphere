import {
  buildOmniboxSuggestions,
  displayUrl,
  groupHistoryEntries,
  hostOfUrl,
  isLikelyHttpUrl,
  normalizeSuggestionUrl,
} from '@/features/desktop/desktopBrowserModel';
import type {
  DesktopBridgeBookmark,
  DesktopBridgeHistoryEntry,
} from '@/utils/desktopBridge';

const history: DesktopBridgeHistoryEntry[] = [
  {
    clientEntryId: 'h1',
    url: 'https://example.com/docs',
    title: 'Example Docs',
    visitedAt: 2000,
    visitedBy: 'AGENT',
  },
  {
    clientEntryId: 'h2',
    url: 'https://news.example.com/a',
    title: 'News',
    visitedAt: 1000,
    visitedBy: 'USER',
  },
];

const bookmarks: DesktopBridgeBookmark[] = [
  {
    clientBookmarkId: 'b1',
    url: 'https://example.com',
    title: 'Example',
  },
];

describe('desktopBrowserModel', () => {
  it('formats display URLs and hosts', () => {
    expect(displayUrl('https://www.example.com/')).toBe('www.example.com');
    expect(displayUrl('https://example.com/path?q=1')).toBe(
      'example.com/path?q=1',
    );
    expect(hostOfUrl('https://www.example.com/path')).toBe('example.com');
    expect(displayUrl('')).toBe('');
  });

  it('detects and normalizes http urls', () => {
    expect(isLikelyHttpUrl('example.com')).toBe(true);
    expect(isLikelyHttpUrl('https://example.com/a')).toBe(true);
    expect(isLikelyHttpUrl('not a url')).toBe(false);
    expect(normalizeSuggestionUrl('example.com')).toBe('https://example.com/');
  });

  it('builds omnibox suggestions with direct url, history and bookmarks', () => {
    const emptyQuery = buildOmniboxSuggestions('', history, bookmarks);
    expect(emptyQuery.map((item) => item.kind)).toEqual([
      'bookmark',
      'history',
      'history',
    ]);

    const typed = buildOmniboxSuggestions(
      'example.com/new',
      history,
      bookmarks,
    );
    expect(typed[0]).toMatchObject({
      kind: 'url',
      url: 'https://example.com/new',
    });

    const matches = buildOmniboxSuggestions('docs', history, bookmarks);
    expect(matches).toHaveLength(1);
    expect(matches[0]).toMatchObject({
      kind: 'history',
      visitedBy: 'AGENT',
    });
  });

  it('groups history by day in descending order', () => {
    const dayOne = new Date(2026, 11, 22, 10, 0, 0).getTime();
    const dayTwo = new Date(2026, 11, 23, 10, 0, 0).getTime();
    const groups = groupHistoryEntries([
      { clientEntryId: 'a', url: 'https://example.com/a', visitedAt: dayOne },
      { clientEntryId: 'b', url: 'https://example.com/b', visitedAt: dayTwo },
    ]);
    expect(groups).toHaveLength(2);
    expect(groups[0].entries[0].clientEntryId).toBe('b');
  });
});
