import { app, BaseWindow, BrowserWindow, dialog, shell, WebContentsView, type Session, type WebContents } from 'electron';
import { randomUUID } from 'node:crypto';
import type { Dirent } from 'node:fs';
import { mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { ApiError, type LocalApiClient } from '../api/client';
import type { BrowserBookmark, BrowserHistoryEntry } from '../api/contracts';
import { localWorkspaceRoot, type SettingsStore } from '../config/settings';
import { paths } from '../config/paths';
import { logger } from '../logging/logger';
import type {
  BrowserBounds,
  BrowserInsightsChangeKind,
  BrowserLogEntry,
  BrowserMetricsPayload,
  BrowserMetricVerdict,
  DesktopDirectoryEntry,
  DesktopTab,
} from '../../shared/types';
import { BrowserAutomation, type BrowserCommand, type BrowserResult } from '../browser/BrowserAutomation';
import { BrowserDataStore, type BrowserSyncOp } from '../browser/BrowserDataStore';
import { BrowserInsightsStore } from '../browser/BrowserInsights';
import {
  browserAcceptLanguages,
  browserProfilePartition,
  browserUserAgent,
} from '../browser/BrowserIdentity';
import { installLocalFileProtocol, mimeForFileName } from '../protocol/localFileProtocol';

interface NavHistoryLike {
  canGoBack(): boolean;
  canGoForward(): boolean;
  goBack(): void;
  goForward(): void;
}

interface ConsoleTabInternal extends DesktopTab {
  kind: 'CONSOLE';
}

interface BrowserTabInternal extends DesktopTab {
  kind: 'BROWSER';
  numericId: number;
  view?: WebContentsView;
  targetOrigin?: string;
  lastHistoryEntryId?: string;
  lastHistoryUrl?: string;
  lastHistoryAt?: number;
}

interface FileTabInternal extends DesktopTab {
  kind: 'LOCAL_FILE';
  fileId: string;
  fileName: string;
  mime: string;
  fileKind: 'image' | 'pdf' | 'text' | 'markdown' | 'audio' | 'video' | 'binary';
  filePath: string;
}

interface DirectoryTabInternal extends DesktopTab {
  kind: 'LOCAL_DIRECTORY';
  directoryId: string;
  directoryName: string;
}

interface DirectoryRecord {
  rootPath: string;
  fileIds: Map<string, string>;
}

type AnyTab = ConsoleTabInternal | BrowserTabInternal | FileTabInternal | DirectoryTabInternal;

interface PendingFollowTab {
  tabId: string;
  numericId: number;
  url: string;
}

interface CommandLease {
  token: number;
  startedAt: number;
  action: string;
}

interface PageGate {
  kind: 'risk_challenge' | 'login_required';
  errorCategory: string;
  message: string;
}

const CONSOLE_TAB: ConsoleTabInternal = {
  id: 'console',
  kind: 'CONSOLE',
  title: 'Console',
  closable: false,
};

const BROWSER_PAGE_BACKGROUND = '#f1f4f9';
/** Logical 16:9 fullscreen viewport; embedded pages are scaled to fit the dock. */
const BROWSER_PAGE_VIEWPORT_WIDTH = 1920;
const BROWSER_PAGE_VIEWPORT_HEIGHT = 1080;
const AGENT_OPERATION_LINGER_MS = 900;
const COMMAND_LEASE_MS = 60_000;
const SYNC_RETRY_MS = 15_000;
const FLUSH_DEBOUNCE_MS = 1_500;
const HISTORY_BATCH_LIMIT = 200;
const RISK_URL_PATTERNS = [/\/\/safe\./i, /captchaPage/i, /\/v\/intercept\//i];
const RISK_TITLE_PATTERNS = [/\u9a8c\u8bc1\u7801/, /\u5b89\u5168\u4e2d\u5fc3/];
const LOGIN_URL_PATH_PATTERNS = [
  /\/(?:login|signin|sign-in|signup|sign-up|register|passport|oauth|sso|verify|captcha)(?:\/|$)/i,
];
const LOGIN_TITLE_PATTERNS = [
  /\u767b\u5f55|\u767b\u5165|\u6ce8\u518c|\u626b\u7801|\u9a8c\u8bc1\u7801|\u5b89\u5168\u9a8c\u8bc1|sign\s*in|log\s*in|login|verification|captcha|security\s+check/i,
];
const MAX_DIRECTORY_ENTRIES = 2_000;
const MAX_SEARCH_DIRS = 500;
const MAX_SEARCH_RESULTS = 200;
const DIRECTORY_SEARCH_SKIP = new Set(['.git', 'node_modules', 'dist', 'build', 'target']);
const BROWSER_WRITE_ACTIONS = new Set([
  'click',
  'clickAt',
  'hover',
  'type',
  'key',
  'select',
  'upload',
]);
const INSIGHTS_CHANGED_DEBOUNCE_MS = 120;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function navHistory(wc: WebContents | undefined | null): NavHistoryLike | undefined {
  if (!wc) return undefined;
  return (wc as unknown as { navigationHistory?: NavHistoryLike }).navigationHistory;
}

function isHttpUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeUserUrl(raw: string): string | null {
  const value = String(raw || '').trim();
  if (!value) return null;
  try {
    const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value) ? value : `https://${value}`;
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

function titleFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return parsed.hostname || url;
  } catch {
    return url || '新标签页';
  }
}

function fileKindFor(mime: string, fileName: string): FileTabInternal['fileKind'] {
  if (mime.startsWith('image/')) return 'image';
  if (mime === 'application/pdf') return 'pdf';
  if (fileName.toLowerCase().endsWith('.md') || fileName.toLowerCase().endsWith('.markdown')) return 'markdown';
  if (mime.startsWith('text/') || mime === 'application/json' || mime.startsWith('text/csv')) return 'text';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('video/')) return 'video';
  return 'binary';
}

function isRetryableSyncError(error: unknown): boolean {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) return true;
    if (error.status >= 500) return true;
    return false;
  }
  // Network errors and timeouts are retryable.
  return true;
}

export class DesktopTabManager {
  private tabs: AnyTab[] = [{ ...CONSOLE_TAB }];
  private activeTabId = 'console';
  private readonly activeTabIdBySession = new Map<string, string>();
  private browserBounds: BrowserBounds | null = null;
  private browserVisible = true;
  private browserOccluded = false;
  private hostWindow: BrowserWindow | null = null;
  private hostWindowClosedListener: (() => void) | null = null;
  private presentedSessionId: number | null = null;
  private readonly viewHosts = new WeakMap<WebContentsView, BrowserWindow>();
  private readonly automation: BrowserAutomation;
  private readonly files = new Map<string, string>();
  private readonly directories = new Map<string, DirectoryRecord>();
  private readonly riskLocks = new Map<string, PageGate>();
  private readonly hardenedSessions = new WeakSet<Session>();
  private readonly pendingFollow = new Map<string, PendingFollowTab>();
  private readonly agentOperationTimers = new Map<string, NodeJS.Timeout>();
  private storeScope = '';
  private storePromise: Promise<BrowserDataStore>;
  private insights!: BrowserInsightsStore;
  private streamController?: AbortController;
  private streamGeneration = 0;
  private stopped = false;
  private tabSeq = 0;
  private flushTimer?: NodeJS.Timeout;
  private dataChangedTimer?: NodeJS.Timeout;
  private readonly pendingDataKinds = new Set<'history' | 'bookmarks'>();
  private insightsChangedTimer?: NodeJS.Timeout;
  private readonly pendingInsightKinds = new Set<BrowserInsightsChangeKind>();
  private flushing = false;
  private flushRequested = false;
  private viewRecycler: BaseWindow | null = null;
  private readonly commandLeases = new Map<string, CommandLease>();
  private leaseSeq = 0;

  constructor(
    private readonly deps: {
      api: LocalApiClient;
      settings: SettingsStore;
      window: () => BrowserWindow | null;
      events: (state: {
        tabs: DesktopTab[];
        activeTabId: string;
        activeTabIdBySession?: Record<string, string>;
        sourceWindowId?: number | null;
      }) => void;
      dataChanged?: (kind: 'history' | 'bookmarks') => void;
      insightsChanged?: (kind: BrowserInsightsChangeKind) => void;
    },
  ) {
    this.automation = new BrowserAutomation({
      uploadScreenshot: (base64, contentType) => deps.api.browserScreenshot(base64, contentType),
      cursorEnabled: () => this.deps.settings.get().browser.agentCursor !== false,
    });
    this.storeScope = this.scopeKey();
    this.storePromise = this.createStore(this.storeScope);
    this.insights = new BrowserInsightsStore(path.join(paths.userData(), 'browser', this.storeScope));
    installLocalFileProtocol((fileId) => this.files.get(fileId));
  }

  private scopeKey(): string {
    const connectionId = this.deps.settings.getConnectionId();
    return connectionId != null ? String(connectionId) : 'local';
  }

  private createStore(scope: string): Promise<BrowserDataStore> {
    const directory = path.join(paths.userData(), 'browser', scope);
    const store = new BrowserDataStore(directory);
    return store.load().then(() => store);
  }

  start(): void {
    this.stopped = false;
    this.startStreamLoop();
    void this.warmBookmarks();
  }

  dispose(): void {
    this.stopped = true;
    this.streamGeneration += 1;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = undefined;
    }
    if (this.dataChangedTimer) {
      clearTimeout(this.dataChangedTimer);
      this.dataChangedTimer = undefined;
    }
    if (this.insightsChangedTimer) {
      clearTimeout(this.insightsChangedTimer);
      this.insightsChangedTimer = undefined;
    }
    this.pendingInsightKinds.clear();
    this.pendingDataKinds.clear();
    this.streamController?.abort();
    this.streamController = undefined;
    for (const timer of this.agentOperationTimers.values()) {
      clearTimeout(timer);
    }
    this.agentOperationTimers.clear();
    for (const tab of this.tabs) {
      if (tab.kind !== 'BROWSER') continue;
      const view = tab.view;
      if (!view) continue;
      tab.view = undefined;
      this.detachViewFromMainWindow(view);
      this.disposeDetachedView(view);
    }
    this.releaseViewRecycler();
  }

  async restart(): Promise<void> {
    this.streamController?.abort();
    this.streamController = undefined;
    const nextScope = this.scopeKey();
    if (nextScope !== this.storeScope) {
      this.storeScope = nextScope;
      this.storePromise = this.createStore(nextScope);
      this.insights = new BrowserInsightsStore(path.join(paths.userData(), 'browser', this.storeScope));
    }
    this.startStreamLoop();
    await this.flushQueue();
  }

  listTabs(sessionId?: number | null): DesktopTab[] {
    const list = this.tabs
      .filter((tab) => tab.id === 'console' || tab.kind !== 'BROWSER' || sessionId == null || tab.sessionId === sessionId)
      .map((tab) => this.publicTab(tab));
    return list;
  }

  active(sessionId?: number | null): string {
    if (sessionId == null) return this.activeTabId;
    return this.getSessionActiveTabId(sessionId);
  }

  activeBySession(): Record<string, string> {
    const result: Record<string, string> = {};
    for (const [key, tabId] of this.activeTabIdBySession) result[key] = tabId;
    result.global = this.activeTabId;
    return result;
  }

  private activeSessionKey(sessionId?: number | null): string {
    return sessionId != null ? String(sessionId) : 'global';
  }

  private getSessionActiveTabId(sessionId?: number | null): string {
    const key = this.activeSessionKey(sessionId);
    const candidate = this.activeTabIdBySession.get(key);
    if (!candidate) return 'console';
    if (candidate === 'console') return 'console';
    const tab = this.findTab(candidate);
    if (!tab) return 'console';
    if (tab.kind === 'BROWSER' && sessionId != null && tab.sessionId !== sessionId) return 'console';
    return candidate;
  }

  private setSessionActiveTabId(sessionId: number | null | undefined, tabId: string): void {
    this.activeTabIdBySession.set(this.activeSessionKey(sessionId), tabId);
  }

  private removeSessionActiveTab(tab: AnyTab): void {
    for (const [key, tabId] of this.activeTabIdBySession) {
      if (tabId === tab.id) this.activeTabIdBySession.delete(key);
    }
  }

  private publicTab(tab: AnyTab): DesktopTab {
    if (tab.kind === 'BROWSER') {
      const wc = tab.view?.webContents;
      const nav = navHistory(wc);
      const base: DesktopTab = {
        id: tab.id,
        kind: 'BROWSER',
        title: tab.title,
        closable: true,
        faviconUrl: tab.faviconUrl,
        url: tab.url,
        loading: tab.loading,
        canGoBack: nav ? nav.canGoBack() : Boolean(tab.canGoBack),
        canGoForward: nav ? nav.canGoForward() : Boolean(tab.canGoForward),
        blank: tab.blank,
        sessionId: tab.sessionId,
        owner: tab.owner,
        controlledByAgent: tab.controlledByAgent,
        agentOperating: tab.agentOperating,
        groupKey: tab.groupKey,
      };
      return base;
    }
    if (tab.kind === 'LOCAL_FILE') {
      return {
        id: tab.id,
        kind: 'LOCAL_FILE',
        title: tab.title,
        closable: true,
        fileId: tab.fileId,
        fileName: tab.fileName,
        mime: tab.mime,
        size: tab.size,
        lastModified: tab.lastModified,
        fileKind: tab.fileKind,
      };
    }
    if (tab.kind === 'LOCAL_DIRECTORY') {
      return {
        id: tab.id,
        kind: 'LOCAL_DIRECTORY',
        title: tab.title,
        closable: true,
        directoryId: tab.directoryId,
        directoryName: tab.directoryName,
        ...(tab.sessionId != null ? { sessionId: tab.sessionId } : {}),
      };
    }
    return { ...tab };
  }

  private emit(sourceWindowId?: number | null): void {
    this.deps.events({
      tabs: this.listTabs(),
      activeTabId: this.activeTabId,
      activeTabIdBySession: this.activeBySession(),
      ...(sourceWindowId != null ? { sourceWindowId } : {}),
    });
  }

  private beginAgentOperation(tab: BrowserTabInternal): void {
    const pendingEnd = this.agentOperationTimers.get(tab.id);
    if (pendingEnd) {
      clearTimeout(pendingEnd);
      this.agentOperationTimers.delete(tab.id);
    }
    if (!tab.agentOperating) {
      tab.agentOperating = true;
      this.emit();
    }
  }

  private scheduleEndAgentOperation(tab: BrowserTabInternal): void {
    if (this.findTab(tab.id) !== tab) return;
    const pendingEnd = this.agentOperationTimers.get(tab.id);
    if (pendingEnd) clearTimeout(pendingEnd);
    const timer = setTimeout(() => {
      this.agentOperationTimers.delete(tab.id);
      if (tab.agentOperating) {
        tab.agentOperating = false;
        this.emit();
      }
    }, AGENT_OPERATION_LINGER_MS);
    timer.unref?.();
    this.agentOperationTimers.set(tab.id, timer);
  }

  private clearAgentOperation(tab: AnyTab): void {
    const pendingEnd = this.agentOperationTimers.get(tab.id);
    if (pendingEnd) {
      clearTimeout(pendingEnd);
      this.agentOperationTimers.delete(tab.id);
    }
    if (tab.kind === 'BROWSER' && tab.agentOperating) {
      tab.agentOperating = false;
    }
  }

  private findTab(id: string): AnyTab | undefined {
    return this.tabs.find((tab) => tab.id === id);
  }

  async createBrowserTab(options: {
    url?: string;
    title?: string;
    sessionId?: number | null;
    owner?: 'USER' | 'AGENT';
    activate?: boolean;
    sourceWindowId?: number | null;
  } = {}): Promise<DesktopTab> {
    const tab = this.createBrowserTabInternal({ ...options });
    if (options.url) {
      await this.navigate(tab.id, options.url).catch((error) => {
        logger.warn(`new tab navigate failed: ${String(error)}`);
      });
    }
    return this.publicTab(tab);
  }

  private createBrowserTabInternal(options: {
    url?: string;
    title?: string;
    sessionId?: number | null;
    owner?: 'USER' | 'AGENT';
    activate?: boolean;
    targetOrigin?: string;
    sourceWindowId?: number | null;
  }): BrowserTabInternal {
    const owner = options.owner ?? 'USER';
    const sessionId = options.sessionId ?? undefined;
    const tab: BrowserTabInternal = {
      id: randomUUID(),
      kind: 'BROWSER',
      numericId: ++this.tabSeq,
      title: options.title || '新标签页',
      closable: true,
      url: options.url || '',
      blank: !options.url,
      loading: false,
      canGoBack: false,
      canGoForward: false,
      sessionId,
      owner,
      controlledByAgent: owner === 'AGENT',
      groupKey: owner === 'AGENT' && sessionId != null ? `session:${sessionId}` : undefined,
      targetOrigin: options.targetOrigin,
    };
    this.tabs.push(tab);
    if (options.activate !== false) {
      if (sessionId != null) this.setSessionActiveTabId(sessionId, tab.id);
      if (owner !== 'AGENT') {
        this.activeTabId = tab.id;
        this.syncViewVisibility();
      }
    }
    this.emit(options.sourceWindowId ?? null);
    if (owner === 'AGENT' && sessionId != null) {
      this.bindControlledTab(sessionId, tab);
    }
    return tab;
  }

  private bindControlledTab(sessionId: number, tab: BrowserTabInternal): void {
    void this.storePromise
      .then((store) => store.patchSessionState(sessionId, {
        controlledTabId: tab.id,
        controlledTabNumericId: tab.numericId,
      }))
      .catch(() => undefined);
  }

  async createLocalFileTab(sourceWindowId?: number | null): Promise<DesktopTab[]> {
    const win = this.deps.window();
    const result = await (win
      ? dialog.showOpenDialog(win, { properties: ['openFile', 'multiSelections'] })
      : dialog.showOpenDialog({ properties: ['openFile', 'multiSelections'] }));
    if (result.canceled || !result.filePaths.length) return [];
    const created: DesktopTab[] = [];
    for (const filePath of result.filePaths) {
      const info = await stat(filePath).catch(() => null);
      if (!info || !info.isFile()) continue;
      const fileName = path.basename(filePath);
      const mime = mimeForFileName(fileName);
      const fileId = randomUUID();
      const tab: FileTabInternal = {
        id: randomUUID(),
        kind: 'LOCAL_FILE',
        title: fileName,
        closable: true,
        fileId,
        fileName,
        mime,
        size: info.size,
        lastModified: info.mtimeMs,
        fileKind: fileKindFor(mime, fileName),
        filePath,
      };
      this.files.set(fileId, filePath);
      this.tabs.push(tab);
      created.push(this.publicTab(tab));
    }
    if (created.length) {
      this.activeTabId = created[created.length - 1].id;
      this.syncViewVisibility();
      this.emit(sourceWindowId ?? null);
    }
    return created;
  }

  private findDirectoryTab(
    rootPath: string,
    sessionId?: number | null,
  ): DirectoryTabInternal | undefined {
    const ownerSession = sessionId ?? null;
    return this.tabs.find(
      (tab): tab is DirectoryTabInternal =>
        tab.kind === 'LOCAL_DIRECTORY' &&
        (tab.sessionId ?? null) === ownerSession &&
        this.directories.get(tab.directoryId)?.rootPath === rootPath,
    );
  }

  private addDirectoryTab(
    rootPath: string,
    sourceWindowId?: number | null,
    sessionId?: number | null,
  ): DirectoryTabInternal {
    const directoryId = randomUUID();
    const directoryName = path.basename(rootPath) || rootPath;
    this.directories.set(directoryId, { rootPath, fileIds: new Map() });
    const tab: DirectoryTabInternal = {
      id: randomUUID(),
      kind: 'LOCAL_DIRECTORY',
      title: directoryName,
      closable: true,
      directoryId,
      directoryName,
      ...(sessionId != null ? { sessionId } : {}),
    };
    this.tabs.push(tab);
    this.activeTabId = tab.id;
    if (sessionId != null) this.setSessionActiveTabId(sessionId, tab.id);
    this.syncViewVisibility();
    this.emit(sourceWindowId ?? null);
    return tab;
  }

  async createLocalDirectoryTab(
    sourceWindowId?: number | null,
  ): Promise<DesktopTab | null> {
    const win = this.deps.window();
    const result = await (win
      ? dialog.showOpenDialog(win, { properties: ['openDirectory'] })
      : dialog.showOpenDialog({ properties: ['openDirectory'] }));
    if (result.canceled || !result.filePaths.length) return null;
    const rootPath = path.resolve(result.filePaths[0]);
    const info = await stat(rootPath).catch(() => null);
    if (!info || !info.isDirectory()) return null;
    return this.publicTab(this.addDirectoryTab(rootPath, sourceWindowId));
  }

  async openWorkspaceDirectoryTab(
    sourceWindowId?: number | null,
    sessionId?: number | null,
  ): Promise<DesktopTab | null> {
    const rootPath = path.resolve(localWorkspaceRoot(this.deps.settings.get()));
    await mkdir(rootPath, { recursive: true });
    const info = await stat(rootPath).catch(() => null);
    if (!info || !info.isDirectory()) {
      throw new Error('Workspace directory is unavailable');
    }
    const existing = this.findDirectoryTab(rootPath, sessionId);
    if (existing) {
      this.activeTabId = existing.id;
      if (sessionId != null) this.setSessionActiveTabId(sessionId, existing.id);
      this.syncViewVisibility();
      this.emit(sourceWindowId ?? null);
      return this.publicTab(existing);
    }
    return this.publicTab(
      this.addDirectoryTab(rootPath, sourceWindowId, sessionId),
    );
  }

  async listDirectory(directoryId: string, relativePath?: string): Promise<DesktopDirectoryEntry[]> {
    const record = this.requireDirectory(directoryId);
    const relative = this.normalizeDirectoryRelative(relativePath);
    const target = this.resolveDirectoryTarget(record, relative);
    const dirents = await readdir(target, { withFileTypes: true }).catch(() => [] as Dirent[]);
    const entries: DesktopDirectoryEntry[] = [];
    for (const dirent of dirents) {
      if (entries.length >= MAX_DIRECTORY_ENTRIES) break;
      const entry = await this.buildDirectoryEntry(record, target, relative, dirent);
      if (entry) entries.push(entry);
    }
    entries.sort((a, b) =>
      Number(b.isDirectory) - Number(a.isDirectory)
      || a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));
    return entries;
  }

  async searchDirectory(directoryId: string, keyword: string): Promise<DesktopDirectoryEntry[]> {
    const record = this.requireDirectory(directoryId);
    const query = keyword.trim().toLowerCase();
    if (!query) return [];
    const queue: Array<{ abs: string; rel: string }> = [{ abs: record.rootPath, rel: '' }];
    const results: DesktopDirectoryEntry[] = [];
    let visited = 0;
    while (queue.length > 0 && visited < MAX_SEARCH_DIRS && results.length < MAX_SEARCH_RESULTS) {
      const current = queue.shift();
      if (!current) break;
      visited += 1;
      const dirents = await readdir(current.abs, { withFileTypes: true }).catch(() => [] as Dirent[]);
      dirents.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));
      for (const dirent of dirents) {
        if (results.length >= MAX_SEARCH_RESULTS) break;
        if (dirent.isDirectory()) {
          if (DIRECTORY_SEARCH_SKIP.has(dirent.name)) continue;
          const relative = current.rel ? `${current.rel}/${dirent.name}` : dirent.name;
          queue.push({ abs: path.join(current.abs, dirent.name), rel: relative });
          continue;
        }
        if (!dirent.isFile() || !dirent.name.toLowerCase().includes(query)) continue;
        const entry = await this.buildDirectoryEntry(record, current.abs, current.rel, dirent);
        if (entry) results.push(entry);
      }
    }
    return results;
  }

  private requireDirectory(directoryId: string): DirectoryRecord {
    const record = this.directories.get(directoryId);
    if (!record) throw new Error('Directory not found');
    return record;
  }

  private normalizeDirectoryRelative(relativePath?: string): string {
    const normalized = String(relativePath || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    if (!normalized) return '';
    const segments = normalized.split('/');
    if (segments.some((segment) => !segment || segment === '.' || segment === '..')) {
      throw new Error('Invalid directory path');
    }
    return normalized;
  }

  private resolveDirectoryTarget(record: DirectoryRecord, relative: string): string {
    const target = relative ? path.resolve(record.rootPath, relative) : record.rootPath;
    const rootPrefix = record.rootPath.endsWith(path.sep)
      ? record.rootPath
      : `${record.rootPath}${path.sep}`;
    if (target !== record.rootPath && !target.startsWith(rootPrefix)) {
      throw new Error('Invalid directory path');
    }
    return target;
  }

  private async buildDirectoryEntry(
    record: DirectoryRecord,
    parentAbs: string,
    parentRelative: string,
    dirent: Dirent,
  ): Promise<DesktopDirectoryEntry | null> {
    const relativePath = parentRelative ? `${parentRelative}/${dirent.name}` : dirent.name;
    if (dirent.isDirectory()) {
      return { name: dirent.name, path: relativePath, isDirectory: true };
    }
    if (!dirent.isFile()) return null;
    const filePath = path.join(parentAbs, dirent.name);
    const info = await stat(filePath).catch(() => null);
    if (!info || !info.isFile()) return null;
    let fileId = record.fileIds.get(relativePath);
    if (!fileId) {
      fileId = randomUUID();
      record.fileIds.set(relativePath, fileId);
      this.files.set(fileId, filePath);
    }
    const mime = mimeForFileName(dirent.name);
    return {
      name: dirent.name,
      path: relativePath,
      isDirectory: false,
      fileId,
      fileName: dirent.name,
      mime,
      size: info.size,
      lastModified: info.mtimeMs,
      fileKind: fileKindFor(mime, dirent.name),
    };
  }

  async activateTab(
    id: string,
    sourceWindowId?: number | null,
    sessionId?: number | null,
  ): Promise<void> {
    if (id === 'console') {
      if (sessionId != null) this.setSessionActiveTabId(sessionId, 'console');
      this.activeTabId = 'console';
      this.syncViewVisibility();
      this.emit(sourceWindowId ?? null);
      return;
    }
    const tab = this.findTab(id);
    if (!tab) return;
    if (
      sessionId != null &&
      tab.kind === 'BROWSER' &&
      tab.sessionId != null &&
      tab.sessionId !== sessionId
    ) {
      return;
    }
    this.activeTabId = id;
    if (tab.kind === 'BROWSER') {
      if (tab.sessionId != null) this.setSessionActiveTabId(tab.sessionId, id);
    } else if (sessionId != null) {
      this.setSessionActiveTabId(sessionId, id);
    }
    this.syncViewVisibility();
    if (tab.kind === 'BROWSER' && tab.view && !tab.view.webContents.isDestroyed()) {
      tab.view.webContents.focus();
    }
    this.emit(sourceWindowId ?? null);
  }

  private syncViewVisibility(): void {
    const hidden = !this.browserVisible || this.browserOccluded;
    const target = this.browserHostWindow();
    for (const tab of this.tabs) {
      if (tab.kind !== 'BROWSER') continue;
      const view = tab.view;
      if (!view) continue;
      const active = tab.id === this.activeTabId;
      if (!active || hidden || !target || !this.browserBounds) {
        view.setVisible(false);
        continue;
      }
      this.attachViewToWindow(view, target);
      view.setBounds(this.browserBounds);
      this.applyViewportZoom(view, this.browserBounds.width);
      view.setVisible(true);
    }
  }

  /**
   * Keep pages in a logical 1920x1080 fullscreen viewport and scale them to fit
   * inside the physical dock area (letterboxed when the aspect ratio differs).
   */
  private applyViewportZoom(view: WebContentsView, physicalWidth: number): void {
    const wc = view.webContents;
    if (wc.isDestroyed() || physicalWidth <= 0) return;
    const zoom = Math.min(
      3,
      Math.max(0.05, physicalWidth / BROWSER_PAGE_VIEWPORT_WIDTH),
    );
    try {
      if (Math.abs(wc.getZoomFactor() - zoom) > 0.001) {
        wc.setZoomFactor(zoom);
      }
    } catch (error) {
      logger.warn(`browser viewport zoom failed: ${String(error)}`);
    }
  }

  private fitBrowserViewportBounds(bounds: BrowserBounds): BrowserBounds {
    const availableWidth = Math.max(0, Math.round(bounds.width));
    const availableHeight = Math.max(0, Math.round(bounds.height));
    if (availableWidth <= 0 || availableHeight <= 0) {
      return {
        x: Math.max(0, Math.round(bounds.x)),
        y: Math.max(0, Math.round(bounds.y)),
        width: 0,
        height: 0,
      };
    }
    const scale = Math.min(
      availableWidth / BROWSER_PAGE_VIEWPORT_WIDTH,
      availableHeight / BROWSER_PAGE_VIEWPORT_HEIGHT,
    );
    const width = Math.max(1, Math.round(BROWSER_PAGE_VIEWPORT_WIDTH * scale));
    const height = Math.max(1, Math.round(BROWSER_PAGE_VIEWPORT_HEIGHT * scale));
    return {
      x: Math.max(
        0,
        Math.round(bounds.x) + Math.round((availableWidth - width) / 2),
      ),
      y: Math.max(
        0,
        Math.round(bounds.y) + Math.round((availableHeight - height) / 2),
      ),
      width,
      height,
    };
  }

  private browserHostWindow(): BrowserWindow | null {
    const host = this.hostWindow;
    if (host && !host.isDestroyed()) return host;
    const main = this.deps.window();
    if (main && !main.isDestroyed()) return main;
    return null;
  }

  private setBrowserHostWindow(host: BrowserWindow | null): void {
    if (host === this.hostWindow) return;
    if (this.hostWindow && this.hostWindowClosedListener) {
      try {
        this.hostWindow.removeListener('closed', this.hostWindowClosedListener);
      } catch {
        // Ignore listener cleanup failures.
      }
    }
    this.hostWindow = host;
    this.hostWindowClosedListener = null;
    if (!host) return;
    const listener = (): void => {
      if (this.hostWindow !== host) return;
      this.hostWindow = null;
      this.hostWindowClosedListener = null;
      this.browserBounds = null;
      this.syncViewVisibility();
    };
    this.hostWindowClosedListener = listener;
    host.once('closed', listener);
  }

  private attachViewToWindow(view: WebContentsView, window: BrowserWindow): void {
    if (!window || window.isDestroyed()) return;
    const current = this.viewHosts.get(view);
    if (current === window) return;
    if (current && !current.isDestroyed()) {
      try {
        current.contentView.removeChildView(view);
      } catch (error) {
        logger.warn(`browser view detach from previous window failed: ${String(error)}`);
      }
    }
    try {
      window.contentView.addChildView(view);
      this.viewHosts.set(view, window);
    } catch (error) {
      logger.warn(`browser view attach failed: ${String(error)}`);
    }
  }

  async closeTab(
    id: string,
    sourceWindowId?: number | null,
    sessionId?: number | null,
  ): Promise<void> {
    if (id === 'console') return;
    const index = this.tabs.findIndex((tab) => tab.id === id);
    if (index < 0) return;
    const tab = this.tabs[index];
    if (
      sessionId != null &&
      tab.kind === 'BROWSER' &&
      tab.sessionId != null &&
      tab.sessionId !== sessionId
    ) {
      return;
    }
    this.clearRiskLocksForTab(tab);
    this.clearAgentOperation(tab);
    const view = tab.kind === 'BROWSER' ? tab.view : undefined;
    if (tab.kind === 'BROWSER') {
      tab.view = undefined;
      if (view) this.detachViewFromMainWindow(view);
    }
    if (tab.kind === 'LOCAL_FILE') {
      this.files.delete(tab.fileId);
    }
    if (tab.kind === 'LOCAL_DIRECTORY') {
      const record = this.directories.get(tab.directoryId);
      if (record) {
        for (const fileId of record.fileIds.values()) this.files.delete(fileId);
        this.directories.delete(tab.directoryId);
      }
    }
    this.tabs.splice(index, 1);
    this.removeSessionActiveTab(tab);
    if (tab.kind === 'BROWSER' && tab.sessionId != null) {
      const siblings = this.tabs.filter(
        (item): item is BrowserTabInternal =>
          item.kind === 'BROWSER' && item.sessionId === tab.sessionId,
      );
      const sessionActive = this.getSessionActiveTabId(tab.sessionId);
      if (sessionActive === id || sessionActive === 'console') {
        const next =
          siblings.length > 0 ? (siblings[Math.max(0, Math.min(index - 1, siblings.length - 1))]?.id ?? 'console') : 'console';
        this.setSessionActiveTabId(tab.sessionId, next);
        if (this.activeTabId === id) this.activeTabId = next;
      } else if (this.activeTabId === id) {
        this.activeTabId = sessionActive;
      }
    } else if (this.activeTabId === id) {
      this.activeTabId = this.tabs[Math.max(0, index - 1)]?.id || 'console';
    }
    this.syncViewVisibility();
    this.emit(sourceWindowId ?? null);
    if (view) this.disposeDetachedView(view);
  }

  async releaseSession(sessionId: number, sourceWindowId?: number | null): Promise<void> {
    const closedIds = this.tabs
      .filter((tab): tab is BrowserTabInternal => tab.kind === 'BROWSER' && tab.sessionId === sessionId)
      .map((tab) => tab.id);
    for (const tabId of closedIds) {
      await this.closeTab(tabId, sourceWindowId, sessionId);
    }
    this.activeTabIdBySession.delete(this.activeSessionKey(sessionId));
    const prefix = `session:${sessionId}`;
    for (const key of [...this.riskLocks.keys()]) {
      if (key === prefix || key.startsWith(`${prefix}:`)) this.riskLocks.delete(key);
    }
    for (const key of [...this.pendingFollow.keys()]) {
      if (key === prefix || key.startsWith(`${prefix}:`)) this.pendingFollow.delete(key);
    }
    for (const key of [...this.commandLeases.keys()]) {
      if (key === prefix) this.commandLeases.delete(key);
    }
    await this.storePromise
      .then((store) => store.clearSessionState(sessionId))
      .catch(() => undefined);
    this.emit(sourceWindowId ?? null);
  }

  private detachViewFromMainWindow(view: WebContentsView): void {
    try {
      const owner = this.viewHosts.get(view) ?? this.deps.window();
      if (owner && !owner.isDestroyed()) owner.contentView.removeChildView(view);
      this.viewHosts.delete(view);
      view.setVisible(false);
    } catch (error) {
      logger.warn(`browser view detach failed: ${String(error)}`);
    }
  }

  private ensureViewRecycler(): BaseWindow {
    if (this.viewRecycler && !this.viewRecycler.isDestroyed()) {
      return this.viewRecycler;
    }
    this.viewRecycler = new BaseWindow({
      width: 1,
      height: 1,
      show: false,
    });
    return this.viewRecycler;
  }

  private releaseViewRecycler(): void {
    const recycler = this.viewRecycler;
    this.viewRecycler = null;
    if (!recycler) return;
    try {
      if (!recycler.isDestroyed()) recycler.destroy();
    } catch (error) {
      logger.warn(`browser view recycler cleanup failed: ${String(error)}`);
    }
  }

  private disposeDetachedView(view: WebContentsView): void {
    const wc = view.webContents;
    if (wc.isDestroyed()) return;
    try {
      if (wc.debugger.isAttached()) wc.debugger.detach();
    } catch (error) {
      logger.warn(`browser debugger detach failed: ${String(error)}`);
    }
    try {
      wc.stop();
    } catch {
      // Ignore stop failures while tearing down.
    }
    for (const event of [
      'did-start-loading',
      'did-stop-loading',
      'did-navigate',
      'did-navigate-in-page',
      'page-title-updated',
      'page-favicon-updated',
      'did-fail-load',
      'will-navigate',
      'will-redirect',
    ] as const) {
      try {
        wc.removeAllListeners(event);
      } catch {
        // Ignore listener cleanup failures during teardown.
      }
    }
    try {
      wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    } catch {
      // Ignore handler resets during teardown.
    }
    let hostedByRecycler = false;
    try {
      const recycler = this.ensureViewRecycler();
      if (!recycler.isDestroyed()) {
        view.setVisible(false);
        recycler.contentView.addChildView(view);
        hostedByRecycler = true;
      }
    } catch (error) {
      logger.warn(`browser view recycler host failed: ${String(error)}`);
    }
    if (hostedByRecycler) {
      try {
        wc.close({ waitForBeforeUnload: false });
      } catch (error) {
        logger.warn(`browser view close failed: ${String(error)}`);
      }
    } else {
      logger.warn('browser view detached without close to protect main window');
    }
    this.releaseViewRecycler();
  }

  async setBrowserBounds(
    bounds: BrowserBounds,
    hostWindow?: BrowserWindow | null,
    sessionId?: number | null,
  ): Promise<void> {
    if (sessionId !== undefined) {
      this.presentedSessionId = sessionId;
    }
    this.browserBounds = this.fitBrowserViewportBounds({
      x: Math.max(0, bounds.x),
      y: Math.max(0, bounds.y),
      width: Math.max(0, bounds.width),
      height: Math.max(0, bounds.height),
    });
    if (hostWindow && !hostWindow.isDestroyed()) {
      this.setBrowserHostWindow(hostWindow);
    }
    this.syncViewVisibility();
  }

  /** Hide the active native browser view without changing its tab state. */
  async setBrowserVisibility(visible: boolean): Promise<void> {
    this.browserVisible = Boolean(visible);
    this.syncViewVisibility();
  }

  /** Temporarily hide the view while a DOM floating window covers it; restores bounds on show. */
  async setBrowserOcclusion(occluded: boolean): Promise<void> {
    this.browserOccluded = Boolean(occluded);
    this.syncViewVisibility();
  }

  private ensureView(tab: BrowserTabInternal): WebContentsView {
    if (tab.view) return tab.view;
    const mainWindow = this.deps.window();
    if (!mainWindow || mainWindow.isDestroyed()) throw new Error('main window not ready');
    const hostWindow = this.browserHostWindow() ?? mainWindow;
    const settings = this.deps.settings.get();
    const connectionId = this.deps.settings.getConnectionId();
    const view = new WebContentsView({
      webPreferences: {
        partition: browserProfilePartition(settings.deviceKey, connectionId),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        backgroundThrottling: false,
        spellcheck: false,
      },
    });
    tab.view = view;
    const wc = view.webContents;
    view.setBackgroundColor(BROWSER_PAGE_BACKGROUND);
    const userAgent = browserUserAgent();
    const locale = settings.language === 'system' ? app.getLocale() : settings.language;
    wc.setUserAgent(userAgent);
    wc.session.setUserAgent(userAgent, browserAcceptLanguages(locale));
    this.hardenSession(wc.session);
    // Keep timers/rAF running when the tab is hidden behind another tab, minimized, or in the tray.
    wc.setBackgroundThrottling(false);
    this.attachViewToWindow(view, hostWindow);
    view.setVisible(false);
    if (this.browserBounds) view.setBounds(this.browserBounds);
    this.wireViewEvents(tab, view);
    return view;
  }

  /** Embedded pages are untrusted: deny camera/microphone/geolocation/notification permission requests by default. */
  private hardenSession(session: Session): void {
    if (this.hardenedSessions.has(session)) return;
    this.hardenedSessions.add(session);
    try {
      session.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
      session.setPermissionCheckHandler(() => false);
    } catch (error) {
      logger.warn(`browser session hardening failed: ${String(error)}`);
    }
  }

  private wireViewEvents(tab: BrowserTabInternal, view: WebContentsView): void {
    const wc = view.webContents;
    const updateNav = (): void => {
      const nav = navHistory(wc);
      if (nav) {
        tab.canGoBack = nav.canGoBack();
        tab.canGoForward = nav.canGoForward();
      }
    };
    wc.on('did-start-loading', () => {
      tab.loading = true;
      updateNav();
      this.emit();
    });
    wc.on('dom-ready', () => {
      if (tab.owner === 'AGENT') {
        void this.automation.restoreCursor(wc).catch(() => undefined);
      }
    });
    wc.on('did-stop-loading', () => {
      tab.loading = false;
      updateNav();
      this.emit();
    });
    wc.on('did-navigate', (_event, url) => {
      tab.url = url;
      tab.blank = !isHttpUrl(url);
      if (!tab.title || tab.title === '新标签页') tab.title = wc.getTitle() || titleFromUrl(url);
      updateNav();
      if (isHttpUrl(url)) {
        this.recordHistory(tab, url, wc.getTitle() || tab.title, tab.faviconUrl);
      }
      this.emit();
    });
    wc.on('did-navigate-in-page', (_event, url, isMainFrame) => {
      if (!isMainFrame) return;
      tab.url = url;
      tab.blank = false;
      updateNav();
      if (isHttpUrl(url)) {
        this.recordHistory(tab, url, wc.getTitle() || tab.title, tab.faviconUrl);
      }
      this.emit();
    });
    wc.on('page-title-updated', (event, title) => {
      try { event.preventDefault(); } catch { /* ignore */ }
      tab.title = title || titleFromUrl(tab.url || '');
      this.refreshHistoryMeta(tab, tab.title, undefined);
      this.emit();
    });
    wc.on('page-favicon-updated', (_event, favicons) => {
      tab.faviconUrl = favicons?.[0];
      this.refreshHistoryMeta(tab, undefined, tab.faviconUrl);
      this.emit();
    });
    wc.on('did-fail-load', (_event, code, description, validatedUrl, isMainFrame) => {
      if (!isMainFrame || code === -3) return;
      tab.loading = false;
      logger.warn(`browser load failed url=${validatedUrl} code=${code} desc=${description}`);
      this.emit();
    });
    wc.setWindowOpenHandler(({ url }) => {
      this.handleWindowOpen(tab, url);
      return { action: 'deny' };
    });
    wc.on('will-navigate', (event, url) => {
      if (!isHttpUrl(url)) {
        event.preventDefault();
      }
    });
    wc.on('will-redirect', (event, url) => {
      if (!isHttpUrl(url)) {
        event.preventDefault();
      }
    });
  }

  private handleWindowOpen(sourceTab: BrowserTabInternal, url: string): void {
    if (!isHttpUrl(url)) return;
    if (sourceTab.owner === 'AGENT' && sourceTab.sessionId != null) {
      const sessionId = sourceTab.sessionId;
      const key = this.sessionKey(sessionId);
      const followTab = this.createBrowserTabInternal({
        owner: 'AGENT',
        sessionId,
        title: 'Agent Browser',
        activate: this.activeTabId === sourceTab.id,
        targetOrigin: sourceTab.targetOrigin,
        sourceWindowId: this.browserHostWindow()?.id ?? null,
      });
      this.bindControlledTab(sessionId, followTab);
      this.pendingFollow.set(key, { tabId: followTab.id, numericId: followTab.numericId, url });
      void this.navigate(followTab.id, url).catch((error) => {
        logger.warn(`agent follow tab navigate failed: ${String(error)}`);
      });
      return;
    }
    const userTab = this.createBrowserTabInternal({
      owner: 'USER',
      sessionId: sourceTab.sessionId,
      activate: true,
      sourceWindowId: this.browserHostWindow()?.id ?? null,
    });
    void this.navigate(userTab.id, url).catch((error) => {
      logger.warn(`user new tab navigate failed: ${String(error)}`);
    });
  }

  async navigate(tabId: string, rawUrl: string): Promise<void> {
    const tab = this.findTab(tabId);
    if (!tab || tab.kind !== 'BROWSER') return;
    const normalized = normalizeUserUrl(rawUrl);
    if (!normalized) throw new Error('DESKTOP_INVALID_URL');
    tab.url = normalized;
    tab.blank = false;
    tab.loading = true;
    const view = this.ensureView(tab);
    const wc = view.webContents;
    if (tab.id === this.activeTabId) {
      this.syncViewVisibility();
    }
    this.emit();
    try {
      await wc.loadURL(normalized);
      this.recordUserOperation('navigate', true, normalized);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/ERR_ABORTED/i.test(message)) {
        tab.loading = false;
        this.emit();
        this.recordUserOperation('navigate', false, message);
        throw error;
      }
    }
    if (tab.id === this.activeTabId && tab.owner === 'USER' && !wc.isDestroyed()) {
      wc.focus();
    }
  }

  async back(tabId: string): Promise<void> {
    const nav = navHistory(this.browserWc(tabId));
    if (nav?.canGoBack()) nav.goBack();
  }

  async forward(tabId: string): Promise<void> {
    const nav = navHistory(this.browserWc(tabId));
    if (nav?.canGoForward()) nav.goForward();
  }

  async reload(tabId: string): Promise<void> {
    this.browserWc(tabId)?.reload();
  }

  async stop(tabId: string): Promise<void> {
    this.browserWc(tabId)?.stop();
  }

  private browserWc(tabId: string): WebContents | null {
    const tab = this.findTab(tabId);
    if (!tab || tab.kind !== 'BROWSER') return null;
    return tab.view?.webContents ?? null;
  }

  async openFileExternally(fileId: string): Promise<void> {
    const filePath = this.files.get(fileId);
    if (filePath) await shell.openPath(filePath);
  }

  // ---------- history / bookmarks (server authoritative + local cache/queue) ----------

  private recordHistory(tab: BrowserTabInternal, url: string, title?: string, faviconUrl?: string): void {
    if (!isHttpUrl(url)) return;
    const now = Date.now();
    if (tab.lastHistoryEntryId && tab.lastHistoryUrl === url && now - (tab.lastHistoryAt || 0) < 800) {
      this.refreshHistoryMeta(tab, title, faviconUrl);
      return;
    }
    const entry: BrowserHistoryEntry = {
      clientEntryId: randomUUID(),
      url,
      title: title || titleFromUrl(url),
      faviconUrl,
      visitedAt: now,
      source: 'DESKTOP_EMBEDDED',
      visitedBy: tab.owner === 'AGENT' ? 'AGENT' : 'USER',
    };
    tab.lastHistoryEntryId = entry.clientEntryId;
    tab.lastHistoryUrl = url;
    tab.lastHistoryAt = now;
    void this.storePromise.then((store) => {
      store.addHistory(entry);
      this.scheduleFlush();
      this.notifyDataChanged('history');
    }).catch(() => undefined);
  }

  private refreshHistoryMeta(tab: BrowserTabInternal, title?: string, faviconUrl?: string): void {
    if (!tab.lastHistoryEntryId || tab.lastHistoryUrl !== tab.url) return;
    const patch: { title?: string; faviconUrl?: string; visitedBy?: 'USER' | 'AGENT' } = {};
    if (title !== undefined) patch.title = title;
    if (faviconUrl !== undefined) patch.faviconUrl = faviconUrl;
    if (!Object.keys(patch).length) return;
    void this.storePromise.then((store) => {
      store.updateHistoryEntry(tab.lastHistoryEntryId as string, patch);
      this.scheduleFlush();
      this.notifyDataChanged('history');
    }).catch(() => undefined);
  }

  browserDeviceIdentity(): { deviceId: string; deviceName: string } {
    return {
      deviceId: this.deviceIdValue(),
      deviceName: this.deviceNameValue(),
    };
  }

  async getBrowserMetrics(): Promise<BrowserMetricsPayload> {
    return this.insights.getMetricsPayload(this.deps.settings.get().browser);
  }

  async setBrowserMetricVerdict(
    t: number,
    commandId: string,
    verdict: BrowserMetricVerdict | null,
  ): Promise<void> {
    await this.insights.setMetricVerdict(t, commandId, verdict);
    this.notifyBrowserInsightsChanged('metrics');
  }

  async clearBrowserMetrics(): Promise<void> {
    await this.insights.clearMetrics();
    this.notifyBrowserInsightsChanged('metrics');
  }

  async exportBrowserMetrics(): Promise<string> {
    return this.insights.exportMetrics();
  }

  async getBrowserLogs(): Promise<BrowserLogEntry[]> {
    return this.insights.getLogs();
  }

  async clearBrowserLogs(): Promise<void> {
    await this.insights.clearLogs();
    this.notifyBrowserInsightsChanged('logs');
  }

  notifyBrowserInsightsChanged(kind: BrowserInsightsChangeKind): void {
    if (!this.deps.insightsChanged) return;
    this.pendingInsightKinds.add(kind);
    if (this.insightsChangedTimer) return;
    this.insightsChangedTimer = setTimeout(() => {
      this.insightsChangedTimer = undefined;
      const kinds = [...this.pendingInsightKinds];
      this.pendingInsightKinds.clear();
      for (const item of kinds) this.deps.insightsChanged?.(item);
    }, INSIGHTS_CHANGED_DEBOUNCE_MS);
  }

  private recordUserOperation(
    action: string,
    success: boolean,
    detail?: string,
  ): void {
    void this.insights
      .addLog({
        time: Date.now(),
        action,
        success,
        detail: detail || undefined,
        source: 'USER',
      })
      .then(() => this.notifyBrowserInsightsChanged('logs'))
      .catch(() => undefined);
  }

  private recordBrowserOperation(
    command: BrowserCommand,
    result: BrowserResult,
    startedAt: number,
  ): void {
    const action = command.action || '';
    const detail = result.success
      ? result.warning || ''
      : result.error || '';
    void this.insights
      .addLog({
        time: Date.now(),
        action,
        success: result.success,
        detail: detail || undefined,
        source: 'AGENT',
      })
      .then(() => this.notifyBrowserInsightsChanged('logs'))
      .catch(() => undefined);

    const settings = this.deps.settings.get().browser;
    if (!settings.metricsEnabled) return;
    const commandId = command.commandId || '';
    const sessionId = command.sessionId ?? null;
    const ms = Math.max(0, Date.now() - startedAt);
    const cat = result.errorCategory || null;
    if (action === 'navigate') {
      void this.insights
        .recordNavigate({
          commandId,
          sessionId,
          ok: result.success,
          cat,
          ms,
        }, settings)
        .then(() => this.notifyBrowserInsightsChanged('metrics'))
        .catch(() => undefined);
      return;
    }
    if (BROWSER_WRITE_ACTIONS.has(action)) {
      const data = isRecord(result.data) ? result.data : {};
      const tag = typeof data.tag === 'string' ? data.tag : '';
      const text = typeof data.text === 'string' ? data.text : '';
      const changed = typeof data.changed === 'boolean' ? data.changed : undefined;
      const selfChanged = typeof data.selfChanged === 'boolean' ? data.selfChanged : undefined;
      const echoOk = typeof data._echo_ok === 'boolean' ? data._echo_ok : null;
      const interceptor = typeof data.hitDesc === 'string'
        ? data.hitDesc
        : typeof data.blockedBy === 'string'
          ? data.blockedBy
          : null;
      const matches = isRecord(data._ambiguous) && typeof data._ambiguous.matches === 'number'
        ? data._ambiguous.matches
        : null;
      const hitPath = action === 'clickAt' || result.method === 'cdp'
        ? 'cdp'
        : result.method
          ? 'main'
          : 'none';
      void this.insights
        .recordWriteAction({
          commandId,
          sessionId,
          action,
          ok: result.success,
          cat,
          ms,
          alignUsed: result.success && action !== 'clickAt' ? 0 : null,
          alignsTried: result.success && action !== 'clickAt' ? 1 : null,
          hitPath,
          degraded: false,
          matches,
          retargeted: false,
          settled: null,
          interceptor,
          tag,
          text,
          changed,
          selfChanged,
          echoOk,
        }, settings)
        .then(() => this.notifyBrowserInsightsChanged('metrics'))
        .catch(() => undefined);
      return;
    }
    void this.insights
      .recordSimple(action, result.success, cat, ms, sessionId, commandId, settings)
      .then(() => this.notifyBrowserInsightsChanged('metrics'))
      .catch(() => undefined);
  }

  private notifyDataChanged(kind: 'history' | 'bookmarks'): void {
    if (!this.deps.dataChanged) return;
    this.pendingDataKinds.add(kind);
    if (this.dataChangedTimer) return;
    this.dataChangedTimer = setTimeout(() => {
      this.dataChangedTimer = undefined;
      const kinds = [...this.pendingDataKinds];
      this.pendingDataKinds.clear();
      for (const item of kinds) this.deps.dataChanged?.(item);
    }, 120);
  }

  private scheduleFlush(delayMs = FLUSH_DEBOUNCE_MS): void {
    if (this.flushing) {
      // A flush is in flight: make sure it runs again when it finishes instead of dropping this trigger.
      this.flushRequested = true;
      return;
    }
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = undefined;
      void this.flushQueue();
    }, delayMs);
  }

  /** Retry timer for a failed flush; runs even while the current flush is unwinding. */
  private scheduleRetry(delayMs: number): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = undefined;
      this.flushRequested = false;
      void this.flushQueue();
    }, delayMs);
  }

  private async flushQueue(): Promise<void> {
    if (this.flushing) {
      this.flushRequested = true;
      return;
    }
    if (!this.deps.settings.isConfigured() || !this.deps.settings.getConnectionToken()) return;
    this.flushing = true;
    this.flushRequested = false;
    try {
      const store = await this.storePromise;
      if (!store.pendingCount) return;
      for (;;) {
        const ops = store.queueSnapshot();
        if (!ops.length) break;
        const first = ops[0];
        if (first.type === 'HISTORY_ADD') {
          const batch: Array<Extract<BrowserSyncOp, { type: 'HISTORY_ADD' }>> = [];
          for (const item of ops) {
            if (item.type !== 'HISTORY_ADD' || batch.length >= HISTORY_BATCH_LIMIT) break;
            batch.push(item);
          }
          try {
            await this.deps.api.uploadHistory(batch.map((item) => item.entry));
            store.removeQueueOps(batch.map((item) => item.id));
          } catch (error) {
            if (isRetryableSyncError(error)) {
              logger.warn(`history upload failed (will retry): ${String(error)}`);
              this.scheduleRetry(SYNC_RETRY_MS);
              break;
            }
            store.removeQueueOps(batch.map((item) => item.id));
          }
          continue;
        }
        try {
          await this.applySyncOp(store, first);
          store.removeQueueOps([first.id]);
        } catch (error) {
          if (isRetryableSyncError(error)) {
            logger.warn(`browser sync failed (will retry): ${String(error)}`);
            this.scheduleRetry(SYNC_RETRY_MS);
            break;
          }
          store.removeQueueOps([first.id]);
        }
      }
    } finally {
      this.flushing = false;
      if (this.flushRequested) {
        this.flushRequested = false;
        this.scheduleFlush(0);
      }
    }
  }

  private async applySyncOp(store: BrowserDataStore, item: BrowserSyncOp): Promise<void> {
    switch (item.type) {
      case 'HISTORY_DELETE':
        await this.ignoreNotFound(() => this.deps.api.deleteHistory(item.clientEntryId));
        return;
      case 'HISTORY_CLEAR':
        await this.deps.api.clearHistory(item.beforeVisitedAt);
        return;
      case 'BOOKMARK_SAVE': {
        const saved = await this.deps.api.saveBookmark(item.bookmark);
        if (saved.clientBookmarkId && saved.clientBookmarkId !== item.bookmark.clientBookmarkId) {
          store.removeBookmarkLocal(item.bookmark.clientBookmarkId);
        }
        store.upsertBookmark(saved);
        return;
      }
      case 'BOOKMARK_DELETE':
        await this.ignoreNotFound(() => this.deps.api.deleteBookmark(item.clientBookmarkId));
        return;
      case 'HISTORY_ADD':
        return;
    }
  }

  private async ignoreNotFound(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return;
      throw error;
    }
  }

  private async warmBookmarks(): Promise<void> {
    if (!this.deps.settings.isConfigured() || !this.deps.settings.getConnectionToken()) return;
    try {
      const store = await this.storePromise;
      if (store.hasPendingBookmarkOps()) return;
      const list = await this.deps.api.listBookmarks();
      store.setBookmarks(list);
    } catch {
      // Offline: keep cached bookmarks.
    }
  }

  async listHistory(query: { keyword?: string; deviceId?: number; limit?: number } = {}): Promise<BrowserHistoryEntry[]> {
    const store = await this.storePromise;
    if (this.deps.settings.isConfigured() && this.deps.settings.getConnectionToken()) {
      try {
        const remote = await this.deps.api.listHistory(query);
        const pendingIds = new Set(
          store
            .queueSnapshot()
            .filter((item): item is Extract<BrowserSyncOp, { type: 'HISTORY_ADD' }> =>
              item.type === 'HISTORY_ADD')
            .map((item) => item.entry.clientEntryId),
        );
        const merged = this.mergeHistoryEntries(
          remote,
          store.historySnapshot(),
          pendingIds,
          query,
        );
        if (!query.keyword && query.deviceId == null) {
          store.setHistory(merged);
        }
        return merged;
      } catch (error) {
        logger.debug(`list history fallback: ${String(error)}`);
      }
    }
    return this.filterLocalHistory(store.historySnapshot(), query);
  }

  private mergeHistoryEntries(
    remote: BrowserHistoryEntry[],
    local: BrowserHistoryEntry[],
    pendingIds: Set<string>,
    query: { keyword?: string; deviceId?: number; limit?: number },
  ): BrowserHistoryEntry[] {
    const keyword = query.keyword?.trim().toLowerCase();
    const matches = (entry: BrowserHistoryEntry) => {
      if (query.deviceId != null && entry.deviceId !== query.deviceId) return false;
      if (!keyword) return true;
      return entry.url.toLowerCase().includes(keyword)
        || (entry.title || '').toLowerCase().includes(keyword);
    };
    const remoteIds = new Set(remote.map((entry) => entry.clientEntryId));
    const newestRemote = remote.reduce(
      (max, entry) => Math.max(max, entry.visitedAt || 0),
      0,
    );
    const extras = local.filter(
      (entry) =>
        matches(entry)
        && !remoteIds.has(entry.clientEntryId)
        && (pendingIds.has(entry.clientEntryId) || (entry.visitedAt || 0) > newestRemote),
    );
    const merged = [...remote, ...extras].sort(
      (a, b) => (b.visitedAt || 0) - (a.visitedAt || 0),
    );
    const limit = query.limit && query.limit > 0 ? query.limit : 100;
    return merged.slice(0, limit);
  }

  private filterLocalHistory(
    entries: BrowserHistoryEntry[],
    query: { keyword?: string; deviceId?: number; limit?: number },
  ): BrowserHistoryEntry[] {
    const keyword = query.keyword?.trim().toLowerCase();
    const filtered = entries
      .filter((entry) => !keyword
        || entry.url.toLowerCase().includes(keyword)
        || (entry.title || '').toLowerCase().includes(keyword))
      .sort((a, b) => b.visitedAt - a.visitedAt);
    return filtered.slice(0, query.limit && query.limit > 0 ? query.limit : 100);
  }

  async deleteHistory(clientEntryId: string): Promise<void> {
    const store = await this.storePromise;
    store.removeHistory(clientEntryId);
    this.notifyDataChanged('history');
    void this.flushQueue();
  }

  async clearHistory(beforeVisitedAt?: number): Promise<void> {
    const store = await this.storePromise;
    store.clearHistory(beforeVisitedAt);
    this.notifyDataChanged('history');
    void this.flushQueue();
  }

  async listBookmarks(query: { keyword?: string; folder?: string } = {}): Promise<BrowserBookmark[]> {
    const store = await this.storePromise;
    if (this.deps.settings.isConfigured() && this.deps.settings.getConnectionToken()) {
      try {
        const remote = await this.deps.api.listBookmarks(query);
        if (!query.keyword && !query.folder) {
          store.setBookmarks(remote);
        }
        return remote;
      } catch (error) {
        logger.debug(`list bookmarks fallback: ${String(error)}`);
      }
    }
    return this.filterLocalBookmarks(store.bookmarksSnapshot(), query);
  }

  private filterLocalBookmarks(
    bookmarks: BrowserBookmark[],
    query: { keyword?: string; folder?: string },
  ): BrowserBookmark[] {
    const keyword = query.keyword?.trim().toLowerCase();
    const folder = query.folder?.trim();
    return bookmarks.filter((bookmark) => {
      if (folder && (bookmark.folder || '') !== folder) return false;
      if (!keyword) return true;
      return bookmark.url.toLowerCase().includes(keyword)
        || (bookmark.title || '').toLowerCase().includes(keyword);
    });
  }

  async addBookmark(entry: {
    url: string;
    title?: string;
    faviconUrl?: string;
    folder?: string;
    clientBookmarkId?: string;
  }): Promise<BrowserBookmark> {
    const normalized = normalizeUserUrl(entry.url);
    if (!normalized) throw new Error('DESKTOP_INVALID_BOOKMARK_URL');
    const bookmark: BrowserBookmark = {
      clientBookmarkId: entry.clientBookmarkId || randomUUID(),
      url: normalized,
      title: entry.title || titleFromUrl(normalized),
      faviconUrl: entry.faviconUrl,
      folder: entry.folder,
    };
    const store = await this.storePromise;
    store.upsertBookmark(bookmark);
    if (this.deps.settings.isConfigured() && this.deps.settings.getConnectionToken()) {
      try {
        const saved = await this.deps.api.saveBookmark(bookmark);
        if (saved.clientBookmarkId && saved.clientBookmarkId !== bookmark.clientBookmarkId) {
          store.removeBookmarkLocal(bookmark.clientBookmarkId);
        }
        store.upsertBookmark(saved);
        this.notifyDataChanged('bookmarks');
        return saved;
      } catch (error) {
        if (!isRetryableSyncError(error)) {
          store.removeBookmarkLocal(bookmark.clientBookmarkId);
          throw error;
        }
        logger.warn(`save bookmark will retry offline: ${String(error)}`);
      }
    }
    store.enqueueBookmarkSave(bookmark);
    this.scheduleFlush();
    this.notifyDataChanged('bookmarks');
    return bookmark;
  }

  async deleteBookmark(clientBookmarkId: string): Promise<void> {
    const store = await this.storePromise;
    store.removeBookmarkLocal(clientBookmarkId);
    if (this.deps.settings.isConfigured() && this.deps.settings.getConnectionToken()) {
      try {
        await this.ignoreNotFound(() => this.deps.api.deleteBookmark(clientBookmarkId));
        this.notifyDataChanged('bookmarks');
        return;
      } catch (error) {
        if (!isRetryableSyncError(error)) {
          this.notifyDataChanged('bookmarks');
          return;
        }
      }
    }
    store.enqueueBookmarkDelete(clientBookmarkId);
    this.scheduleFlush();
    this.notifyDataChanged('bookmarks');
  }

  async reset(): Promise<void> {
    const removable = this.tabs.filter((tab) => tab.id !== 'console');
    for (const tab of removable) {
      await this.closeTab(tab.id);
    }
    if (this.activeTabId !== 'console') {
      this.activeTabId = 'console';
      this.activeTabIdBySession.clear();
      this.syncViewVisibility();
      this.emit();
    }
  }

  // ---------- desktop browser command stream / agent scheduling ----------

  private deviceIdValue(): string {
    return `desktop:${this.deps.settings.getConnectionId() ?? 'local'}`;
  }

  private deviceNameValue(): string {
    const settings = this.deps.settings.get();
    return `${settings.deviceName || settings.runtimeName || 'Desktop'} · 内置浏览器`;
  }

  private startStreamLoop(): void {
    const generation = ++this.streamGeneration;
    void (async () => {
      await this.storePromise.catch(() => undefined);
      while (!this.stopped && generation === this.streamGeneration) {
        if (!this.deps.settings.isConfigured() || !this.deps.settings.getConnectionToken()) {
          await sleep(2_000);
          continue;
        }
        const controller = new AbortController();
        this.streamController = controller;
        try {
          await this.deps.api.streamBrowser(
            (event) => {
              void this.onBrowserStreamEvent(event as unknown as Record<string, unknown>);
            },
            controller.signal,
            this.deviceIdValue(),
            this.deviceNameValue(),
            app.getVersion(),
            () => {
              if (!controller.signal.aborted && generation === this.streamGeneration) {
                void this.onStreamConnected();
              }
            },
          );
        } catch (error) {
          if (!controller.signal.aborted && !this.stopped) {
            logger.debug(`browser stream disconnected: ${String(error)}`);
          }
        }
        if (this.streamController === controller) this.streamController = undefined;
        if (this.stopped || generation !== this.streamGeneration) return;
        await sleep(5_000);
      }
    })();
  }

  private async onStreamConnected(): Promise<void> {
    await this.flushQueue();
    void this.warmBookmarks();
  }

  private sessionKey(sessionId?: number, tabId?: number): string {
    if (sessionId != null) return `session:${sessionId}`;
    if (tabId != null) return `tab:${tabId}`;
    return 'global';
  }

  /**
   * Risk locks only apply to risk challenges and are scoped to a run (not the whole session): the
   * current run must stop after a risk challenge, but a later run/retry in the same session should
   * be allowed to try again. Login walls are re-checked dynamically so completing login recovers.
   */
  private riskKey(command: BrowserCommand): string {
    if (command.sessionId != null) {
      return command.runId != null
        ? `session:${command.sessionId}:run:${command.runId}`
        : `session:${command.sessionId}`;
    }
    if (command.tabId != null) return `tab:${command.tabId}`;
    return 'global';
  }

  private clearRiskLocksForTab(tab: AnyTab): void {
    if (tab.kind !== 'BROWSER') return;
    this.riskLocks.delete(`tab:${tab.numericId}`);
    if (tab.sessionId != null) {
      const prefix = `session:${tab.sessionId}`;
      for (const key of [...this.riskLocks.keys()]) {
        if (key === prefix || key.startsWith(`${prefix}:`)) {
          this.riskLocks.delete(key);
        }
      }
    }
  }

  /** Only risk challenges stay locked for the run; login walls must be recoverable after re-auth. */
  private isStickyGate(gate: PageGate): boolean {
    return gate.kind === 'risk_challenge';
  }

  private syncTabFromWebContents(tab: BrowserTabInternal): void {
    const wc = tab.view?.webContents;
    if (!wc || wc.isDestroyed()) return;
    const currentUrl = wc.getURL();
    if (currentUrl) {
      tab.url = currentUrl;
      tab.blank = !isHttpUrl(currentUrl);
    }
    const currentTitle = wc.getTitle();
    if (currentTitle) tab.title = currentTitle;
  }

  private async onBrowserStreamEvent(event: Record<string, unknown>): Promise<void> {
    const eventType = typeof event.eventType === 'string' ? event.eventType : undefined;
    if (eventType && eventType !== 'browser_operation') return;
    const rawCommand = isRecord(event.command) ? event.command : event;
    const command = rawCommand as unknown as BrowserCommand;
    if (typeof command.commandId !== 'string' || !command.commandId
      || typeof command.action !== 'string' || !command.action) {
      return;
    }
    await this.executeBrowserCommand(command);
  }

  private commandLeaseKey(command: BrowserCommand): string {
    if (command.sessionId != null) return `session:${command.sessionId}`;
    if (command.tabId != null) return `tab:${command.tabId}`;
    return 'global';
  }

  private async executeBrowserCommand(command: BrowserCommand): Promise<void> {
    const now = Date.now();
    const leaseKey = this.commandLeaseKey(command);
    const existingLease = this.commandLeases.get(leaseKey);
    if (existingLease && now - existingLease.startedAt < COMMAND_LEASE_MS) {
      const retryAfterMs = Math.max(0, COMMAND_LEASE_MS - (now - existingLease.startedAt));
      await this.sendBrowserCallback(command, {
        success: false,
        error: `Previous command still running (concurrency guard): ${existingLease.action} is still running; call getContent first`,
        errorCategory: 'unknown',
        data: { _runningAction: existingLease.action, retryAfterMs },
      }, now);
      return;
    }
    if (existingLease) {
      logger.warn('desktop browser command lease expired, releasing stuck guard');
      this.commandLeases.delete(leaseKey);
    }
    if (command.sessionId == null) {
      await this.sendBrowserCallback(command, {
        success: false,
        error: 'Browser command is missing session scope',
        errorCategory: 'no_tab',
      }, now);
      return;
    }
    const lease: CommandLease = {
      token: ++this.leaseSeq,
      startedAt: now,
      action: command.action || '',
    };
    this.commandLeases.set(leaseKey, lease);
    const key = this.sessionKey(command.sessionId, command.tabId);
    const riskKey = this.riskKey(command);
    let tab: BrowserTabInternal | null = null;
    try {
      tab = await this.resolveAgentTab(command);
      if (!tab) {
        await this.sendBrowserCallback(command, {
          success: false,
          error: 'No target tab in the AgentSphere window',
          errorCategory: 'no_tab',
        }, now);
        return;
      }
      this.syncTabFromWebContents(tab);
      const locked = this.riskLocks.get(riskKey);
      if (locked) {
        await this.sendBrowserCallback(command, this.gateResult(tab, locked), now);
        return;
      }
      const gateBefore = this.detectGate(tab.url || '', tab.title || '');
      // A navigate command is how a run retries the target URL after the user re-authenticates.
      // If login is still missing, the protected page will redirect back and be reported again.
      const navigatesFromLogin = gateBefore?.kind === 'login_required' && command.action === 'navigate';
      if (gateBefore && !navigatesFromLogin) {
        if (this.isStickyGate(gateBefore)) this.riskLocks.set(riskKey, gateBefore);
        await this.sendBrowserCallback(command, this.gateResult(tab, gateBefore), now);
        return;
      }
      const view = this.ensureView(tab);
      const wc = view.webContents;
      this.syncViewVisibility();
      this.pendingFollow.delete(key);
      const activeTab = tab;
      this.beginAgentOperation(activeTab);
      let result: BrowserResult;
      try {
        result = await this.automation.execute(wc, command, {
          targetOrigin: activeTab.targetOrigin,
          onOrigin: (origin) => {
            activeTab.targetOrigin = origin;
            if (activeTab.sessionId != null) {
              const sessionId = activeTab.sessionId;
              void this.storePromise
                .then((store) => store.patchSessionState(sessionId, { targetOrigin: origin }))
                .catch(() => undefined);
            }
          },
        });
      } finally {
        this.scheduleEndAgentOperation(activeTab);
      }
      this.syncTabFromWebContents(activeTab);
      if (result.success) {
        const gateAfter = this.detectGate(activeTab.url || '', activeTab.title || '');
        if (gateAfter) {
          if (this.isStickyGate(gateAfter)) this.riskLocks.set(riskKey, gateAfter);
          Object.assign(result, this.gateResult(activeTab, gateAfter));
        }
      }
      const follow = this.pendingFollow.get(key);
      this.pendingFollow.delete(key);
      if (follow) {
        const followTab = this.findTab(follow.tabId);
        if (result.success) {
          const newUrl = followTab?.kind === 'BROWSER' ? followTab.url || follow.url : follow.url;
          this.attachResultData(result, { _newTabId: follow.numericId, _newTabUrl: newUrl });
        }
      } else if (activeTab.owner === 'AGENT' && activeTab.sessionId != null) {
        this.bindControlledTab(activeTab.sessionId, activeTab);
      }
      this.attachResultData(result, { tabId: activeTab.numericId });
      await this.sendBrowserCallback(command, result, now);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(`desktop browser command failed action=${command.action} error=${message}`);
      await this.sendBrowserCallback(command, {
        success: false,
        error: message,
        errorCategory: this.classifyError(message),
      }, now);
    } finally {
      if (this.commandLeases.get(leaseKey)?.token === lease.token) {
        this.commandLeases.delete(leaseKey);
      }
    }
  }

  private touchAgentTab(tab: BrowserTabInternal): BrowserTabInternal {
    if (tab.sessionId != null) {
      const sessionKey = this.activeSessionKey(tab.sessionId);
      const previous = this.activeTabIdBySession.get(sessionKey);
      if (previous !== tab.id) {
        this.setSessionActiveTabId(tab.sessionId, tab.id);
        if (this.presentedSessionId === tab.sessionId) {
          this.activeTabId = tab.id;
          this.syncViewVisibility();
        }
        this.emit();
      }
    }
    return tab;
  }

  private async resolveAgentTab(command: BrowserCommand): Promise<BrowserTabInternal | null> {
    if (command.sessionId == null) return null;
    const store = await this.storePromise;
    if (command.tabId != null) {
      const found = this.tabs.find(
        (tab) => tab.kind === 'BROWSER' && (tab as BrowserTabInternal).numericId === command.tabId,
      );
      if (!found || found.kind !== 'BROWSER') return null;
      if (found.owner !== 'AGENT') return null;
      if (found.sessionId !== command.sessionId) return null;
      return this.touchAgentTab(found);
    }
    const state = store.getSessionState(command.sessionId);
    if (state.controlledTabId) {
      const controlled = this.findTab(state.controlledTabId);
      if (controlled?.kind === 'BROWSER' && controlled.owner === 'AGENT'
        && controlled.sessionId === command.sessionId) {
        if (!controlled.targetOrigin && state.targetOrigin) controlled.targetOrigin = state.targetOrigin;
        return this.touchAgentTab(controlled);
      }
    }
    const existing = [...this.tabs].reverse().find(
      (tab) => tab.kind === 'BROWSER' && (tab as BrowserTabInternal).owner === 'AGENT'
        && (tab as BrowserTabInternal).sessionId === command.sessionId,
    ) as BrowserTabInternal | undefined;
    if (existing) {
      if (!existing.targetOrigin && state.targetOrigin) existing.targetOrigin = state.targetOrigin;
      this.bindControlledTab(command.sessionId, existing);
      return this.touchAgentTab(existing);
    }
    if (command.action === 'navigate') {
      const tab = this.createBrowserTabInternal({
        owner: 'AGENT',
        sessionId: command.sessionId,
        title: 'Agent Browser',
        activate: true,
        targetOrigin: state.targetOrigin,
      });
      this.bindControlledTab(command.sessionId, tab);
      return tab;
    }
    return null;
  }

  private detectGate(url: string, title: string): PageGate | null {
    if (RISK_URL_PATTERNS.some((pattern) => pattern.test(url))
      || RISK_TITLE_PATTERNS.some((pattern) => pattern.test(title))) {
      return {
        kind: 'risk_challenge',
        errorCategory: 'risk_challenge',
        message: 'Risk-control challenge detected',
      };
    }
    let pathname = '';
    try {
      pathname = new URL(url).pathname;
    } catch {
      pathname = url;
    }
    if (LOGIN_URL_PATH_PATTERNS.some((pattern) => pattern.test(pathname))
      || LOGIN_TITLE_PATTERNS.some((pattern) => pattern.test(title))) {
      return {
        kind: 'login_required',
        errorCategory: 'login_required',
        message: 'Login wall detected; user re-authentication required',
      };
    }
    return null;
  }

  private gateResult(tab: BrowserTabInternal | null, gate: PageGate): BrowserResult {
    const url = tab?.url || '';
    const title = tab?.title || '';
    if (gate.kind === 'login_required') {
      return {
        success: false,
        error: `Login required: the controlled page redirected to a login/verification page (url=${url}). Stop the task and ask the user to re-authenticate; do not retry.`,
        errorCategory: 'login_required',
        data: { _riskChallenge: true, _loginRequired: true, _url: url, _title: title },
      };
    }
    return {
      success: false,
      error: `Risk-control hit: the controlled page was redirected (url=${url}). End the task now (status=failed); do not retry.`,
      errorCategory: 'risk_challenge',
      data: { _riskChallenge: true, _loginRequired: false, _url: url, _title: title },
    };
  }

  private attachResultData(result: BrowserResult, patch: Record<string, unknown>): void {
    if (isRecord(result.data)) {
      result.data = { ...result.data, ...patch };
    } else if (result.data === undefined) {
      result.data = patch;
    }
  }

  private classifyError(message: string): string {
    if (/timed out|timeout/i.test(message)) return 'timeout';
    if (/not attached|detached|destroyed/i.test(message)) return 'detached';
    if (/content security policy|csp/i.test(message)) return 'csp_blocked';
    if (/not found/i.test(message)) return 'not_found';
    return 'unknown';
  }

  private async sendBrowserCallback(
    command: BrowserCommand,
    result: BrowserResult,
    startedAt = Date.now(),
  ): Promise<void> {
    this.recordBrowserOperation(command, result, startedAt);
    const body = {
      commandId: command.commandId,
      ...result,
      deviceId: this.deviceIdValue(),
      deviceName: this.deviceNameValue(),
      source: 'DESKTOP_EMBEDDED',
      extensionVersion: app.getVersion(),
      runId: command.runId ?? null,
      callId: command.callId ?? null,
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        await this.deps.api.browserCallback(body);
        return;
      } catch (error) {
        if (attempt === 1) {
          logger.warn(`browser callback failed: ${String(error)}`);
          return;
        }
        await sleep(400);
      }
    }
  }
}
