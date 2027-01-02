import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { BrowserBookmark, BrowserHistoryEntry, BrowserHistoryUploadEntry } from '../api/contracts';

export interface BrowserSessionState {
  targetOrigin?: string;
  controlledTabId?: string;
  controlledTabNumericId?: number;
}

export type BrowserSyncOp =
  | { id: string; type: 'HISTORY_ADD'; entry: BrowserHistoryUploadEntry }
  | { id: string; type: 'HISTORY_DELETE'; clientEntryId: string }
  | { id: string; type: 'HISTORY_CLEAR'; beforeVisitedAt?: number }
  | { id: string; type: 'BOOKMARK_SAVE'; bookmark: BrowserBookmark }
  | { id: string; type: 'BOOKMARK_DELETE'; clientBookmarkId: string };

const HISTORY_CACHE_LIMIT = 2000;
const HISTORY_PERSIST_LIMIT = 500;
const BOOKMARK_CACHE_LIMIT = 2000;
const QUEUE_OP_LIMIT = 5000;

function op<T extends BrowserSyncOp['type']>(
  type: T,
  payload: Omit<Extract<BrowserSyncOp, { type: T }>, 'id' | 'type'>,
): Extract<BrowserSyncOp, { type: T }> {
  return { id: randomUUID(), type, ...payload } as Extract<BrowserSyncOp, { type: T }>;
}

/**
 * Local cache + offline sync queue for desktop embedded browser history/bookmarks/session state.
 * The server is authoritative; the cache keeps the browser usable offline and the queue is replayed
 * in order after reconnect.
 */
export class BrowserDataStore {
  private history: BrowserHistoryEntry[] = [];
  private bookmarks: BrowserBookmark[] = [];
  private ops: BrowserSyncOp[] = [];
  private sessions: Record<string, BrowserSessionState> = {};
  private writeChain: Promise<void> = Promise.resolve();

  constructor(private readonly directory: string) {}

  private file(name: string): string {
    return path.join(this.directory, name);
  }

  async load(): Promise<void> {
    const [historyRaw, bookmarksRaw, queueRaw, sessionRaw] = await Promise.all([
      this.readJson('history-cache.json'),
      this.readJson('bookmark-cache.json'),
      this.readJson('browser-sync-queue.json'),
      this.readJson('session-state.json'),
    ]);
    this.history = Array.isArray(historyRaw)
      ? (historyRaw as BrowserHistoryEntry[]).filter(isHistoryEntry).slice(0, HISTORY_CACHE_LIMIT)
      : [];
    this.bookmarks = Array.isArray(bookmarksRaw)
      ? (bookmarksRaw as BrowserBookmark[]).filter(isBookmark).slice(0, BOOKMARK_CACHE_LIMIT)
      : [];
    const queue = queueRaw as { ops?: unknown } | null;
    this.ops = Array.isArray(queue?.ops)
      ? (queue.ops as BrowserSyncOp[]).filter(isSyncOp).slice(-QUEUE_OP_LIMIT)
      : [];
    const sessions = sessionRaw as { sessions?: unknown } | null;
    this.sessions =
      sessions?.sessions && typeof sessions.sessions === 'object'
        ? (sessions.sessions as Record<string, BrowserSessionState>)
        : {};
  }

  private async readJson(name: string): Promise<unknown> {
    try {
      const text = await readFile(this.file(name), 'utf8');
      return text ? JSON.parse(text) : null;
    } catch {
      return null;
    }
  }

  private persist(name: string, data: unknown): Promise<void> {
    const write = async (): Promise<void> => {
      try {
        await mkdir(this.directory, { recursive: true });
        const target = this.file(name);
        const tmp = `${target}.${process.pid}.tmp`;
        await writeFile(tmp, JSON.stringify(data));
        await rename(tmp, target);
      } catch {
        // Cache persistence failures must never break browsing.
      }
    };
    this.writeChain = this.writeChain.then(write, write);
    return this.writeChain;
  }

  private persistHistory(): Promise<void> {
    return this.persist('history-cache.json', this.history.slice(0, HISTORY_PERSIST_LIMIT));
  }

  private persistBookmarks(): Promise<void> {
    return this.persist('bookmark-cache.json', this.bookmarks.slice(0, BOOKMARK_CACHE_LIMIT));
  }

  persistenceQueue(): Promise<void> {
    return this.persist('browser-sync-queue.json', { ops: this.ops });
  }

  private persistSessions(): Promise<void> {
    return this.persist('session-state.json', { sessions: this.sessions });
  }

  // ---------- history ----------

  historySnapshot(): BrowserHistoryEntry[] {
    return this.history.map((entry) => ({ ...entry }));
  }

  setHistory(entries: BrowserHistoryEntry[]): void {
    this.history = entries
      .filter(isHistoryEntry)
      .sort((a, b) => b.visitedAt - a.visitedAt)
      .slice(0, HISTORY_CACHE_LIMIT);
    void this.persistHistory();
  }

  addHistory(entry: BrowserHistoryEntry): void {
    this.history = [entry, ...this.history.filter((item) => item.clientEntryId !== entry.clientEntryId)]
      .slice(0, HISTORY_CACHE_LIMIT);
    this.enqueue(
      op('HISTORY_ADD', {
        entry: {
          clientEntryId: entry.clientEntryId,
          url: entry.url,
          title: entry.title,
          faviconUrl: entry.faviconUrl,
          visitedAt: entry.visitedAt,
          visitedBy: entry.visitedBy,
        },
      }),
    );
    void this.persistHistory();
  }

  updateHistoryEntry(clientEntryId: string, patch: Partial<Pick<BrowserHistoryEntry, 'title' | 'faviconUrl' | 'visitedBy'>>): void {
    const entry = this.history.find((item) => item.clientEntryId === clientEntryId);
    if (!entry) return;
    if (patch.title !== undefined) entry.title = patch.title;
    if (patch.faviconUrl !== undefined) entry.faviconUrl = patch.faviconUrl;
    if (patch.visitedBy !== undefined) entry.visitedBy = patch.visitedBy;
    this.enqueue(
      op('HISTORY_ADD', {
        entry: {
          clientEntryId: entry.clientEntryId,
          url: entry.url,
          title: entry.title,
          faviconUrl: entry.faviconUrl,
          visitedAt: entry.visitedAt,
          visitedBy: entry.visitedBy,
        },
      }),
    );
    void this.persistHistory();
  }

  removeHistory(clientEntryId: string): void {
    this.history = this.history.filter((entry) => entry.clientEntryId !== clientEntryId);
    this.enqueue(op('HISTORY_DELETE', { clientEntryId }));
    void this.persistHistory();
  }

  clearHistory(beforeVisitedAt?: number): void {
    this.history = beforeVisitedAt
      ? this.history.filter((entry) => entry.visitedAt > beforeVisitedAt)
      : [];
    this.enqueue(op('HISTORY_CLEAR', beforeVisitedAt != null ? { beforeVisitedAt } : {}));
    void this.persistHistory();
  }

  // ---------- bookmarks ----------

  bookmarksSnapshot(): BrowserBookmark[] {
    return this.bookmarks.map((bookmark) => ({ ...bookmark }));
  }

  setBookmarks(bookmarks: BrowserBookmark[]): void {
    this.bookmarks = bookmarks.filter(isBookmark).slice(0, BOOKMARK_CACHE_LIMIT);
    void this.persistBookmarks();
  }

  upsertBookmark(bookmark: BrowserBookmark): void {
    const sameUrl = bookmark.url
      ? this.bookmarks.find((item) => item.url === bookmark.url && item.clientBookmarkId !== bookmark.clientBookmarkId)
      : undefined;
    if (sameUrl) {
      this.bookmarks = this.bookmarks.filter((item) => item.clientBookmarkId !== sameUrl.clientBookmarkId);
    }
    this.bookmarks = [
      bookmark,
      ...this.bookmarks.filter((item) => item.clientBookmarkId !== bookmark.clientBookmarkId),
    ].slice(0, BOOKMARK_CACHE_LIMIT);
    void this.persistBookmarks();
  }

  removeBookmarkLocal(clientBookmarkId: string): void {
    this.bookmarks = this.bookmarks.filter((item) => item.clientBookmarkId !== clientBookmarkId);
    void this.persistBookmarks();
  }

  enqueueBookmarkSave(bookmark: BrowserBookmark): void {
    this.enqueue(op('BOOKMARK_SAVE', { bookmark }));
  }

  enqueueBookmarkDelete(clientBookmarkId: string): void {
    this.enqueue(op('BOOKMARK_DELETE', { clientBookmarkId }));
  }

  // ---------- queue ----------

  private enqueue(item: BrowserSyncOp): void {
    // Coalesce repeated bookmark saves for the same client id to keep the queue small.
    if (item.type === 'BOOKMARK_SAVE') {
      this.ops = this.ops.filter(
        (existing) =>
          !(existing.type === 'BOOKMARK_SAVE'
            && existing.bookmark.clientBookmarkId === item.bookmark.clientBookmarkId),
      );
    }
    this.ops.push(item);
    if (this.ops.length > QUEUE_OP_LIMIT) {
      this.ops = this.ops.slice(-QUEUE_OP_LIMIT);
    }
    void this.persistenceQueue();
  }

  queueSnapshot(): BrowserSyncOp[] {
    return this.ops.map((item) => ({ ...item }));
  }

  removeQueueOps(ids: string[]): void {
    if (!ids.length) return;
    const remove = new Set(ids);
    this.ops = this.ops.filter((item) => !remove.has(item.id));
    void this.persistenceQueue();
  }

  hasPendingBookmarkOps(): boolean {
    return this.ops.some((item) => item.type === 'BOOKMARK_SAVE' || item.type === 'BOOKMARK_DELETE');
  }

  // ---------- session state ----------

  getSessionState(sessionId: number | string): BrowserSessionState {
    return { ...(this.sessions[String(sessionId)] ?? {}) };
  }

  patchSessionState(sessionId: number | string, patch: Partial<BrowserSessionState>): void {
    const key = String(sessionId);
    const next: BrowserSessionState = { ...(this.sessions[key] ?? {}) };
    for (const [field, value] of Object.entries(patch) as Array<[keyof BrowserSessionState, unknown]>) {
      if (value === undefined) continue;
      (next as Record<string, unknown>)[field] = value;
    }
    if (Object.values(next).every((value) => value === undefined)) {
      delete this.sessions[key];
    } else {
      this.sessions[key] = next;
    }
    void this.persistSessions();
  }

  clearSessionState(sessionId: number | string): void {
    const key = String(sessionId);
    if (!(key in this.sessions)) return;
    delete this.sessions[key];
    void this.persistSessions();
  }

  get pendingCount(): number {
    return this.ops.length;
  }
}

function isHistoryEntry(value: unknown): value is BrowserHistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<BrowserHistoryEntry>;
  return typeof item.clientEntryId === 'string' && typeof item.url === 'string'
    && typeof item.visitedAt === 'number';
}

function isBookmark(value: unknown): value is BrowserBookmark {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<BrowserBookmark>;
  return typeof item.clientBookmarkId === 'string' && typeof item.url === 'string';
}

function isSyncOp(value: unknown): value is BrowserSyncOp {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<BrowserSyncOp>;
  return typeof item.id === 'string' && typeof item.type === 'string';
}
