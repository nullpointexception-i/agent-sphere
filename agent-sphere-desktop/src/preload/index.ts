import { contextBridge, ipcRenderer } from 'electron';
import type {
  ApprovalDecision,
  ApprovalView,
  BootstrapConfig,
  DesktopBridge,
  DesktopSettings,
  RuntimeStatus,
  TaskChunk,
  TaskView,
} from '../shared/types';
import { IPC } from '../main/ipc/channels';

const isFallbackPage =
  window.location.protocol === 'app:' &&
  window.location.hostname === 'fallback';
const bootstrap = isFallbackPage
  ? null
  : (ipcRenderer.sendSync(IPC.bootstrap) as BootstrapConfig | null);

if (isFallbackPage) {
  contextBridge.exposeInMainWorld('agentSphereFallback', {
    state: () => ipcRenderer.invoke(IPC.fallbackState),
    retry: () => ipcRenderer.invoke(IPC.fallbackRetry),
    setServer: (origin: string) =>
      ipcRenderer.invoke(IPC.fallbackSetServer, origin),
    openLogs: () => ipcRenderer.invoke(IPC.fallbackOpenLogs),
    quit: () => ipcRenderer.invoke(IPC.fallbackQuit),
  });
} else if (bootstrap) {
  contextBridge.exposeInMainWorld('__AS_RUNTIME__', bootstrap);
}

function subscribe<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const bridge: DesktopBridge = {
  tabs: {
    list: (sessionId) => ipcRenderer.invoke(IPC.tabsList, sessionId),
    active: (sessionId) => ipcRenderer.invoke(IPC.tabsActive, sessionId),
    activeBySession: () => ipcRenderer.invoke(IPC.tabsActiveBySession),
    createBrowser: (options) => ipcRenderer.invoke(IPC.tabsCreateBrowser, options),
    createLocalFile: () => ipcRenderer.invoke(IPC.tabsCreateLocalFile),
    createLocalDirectory: () => ipcRenderer.invoke(IPC.tabsCreateLocalDirectory),
    openWorkspaceDirectory: (sessionId) =>
      ipcRenderer.invoke(IPC.tabsOpenWorkspaceDirectory, sessionId),
    showAddMenu: () => ipcRenderer.invoke(IPC.tabsShowAddMenu),
    activate: (tabId, sessionId) => ipcRenderer.invoke(IPC.tabsActivate, tabId, sessionId),
    close: (tabId, sessionId) => ipcRenderer.invoke(IPC.tabsClose, tabId, sessionId),
    releaseSession: (sessionId) => ipcRenderer.invoke(IPC.tabsReleaseSession, sessionId),
    setBrowserBounds: (bounds, sessionId) =>
      ipcRenderer.invoke(IPC.tabsSetBrowserBounds, bounds, sessionId),
    setBrowserVisibility: (visible) =>
      ipcRenderer.invoke(IPC.tabsSetBrowserVisibility, visible),
    setBrowserOcclusion: (occluded) =>
      ipcRenderer.invoke(IPC.tabsSetBrowserOcclusion, occluded),
    reset: () => ipcRenderer.invoke(IPC.tabsReset),
    onChanged: (callback) => subscribe(IPC.eventTabs, callback),
  },
  taskbar: {
    setWorking: (working) =>
      ipcRenderer.invoke(IPC.taskbarSetWorking, working),
  },
  browser: {
    navigate: (tabId, url) => ipcRenderer.invoke(IPC.browserNavigate, tabId, url),
    back: (tabId) => ipcRenderer.invoke(IPC.browserBack, tabId),
    forward: (tabId) => ipcRenderer.invoke(IPC.browserForward, tabId),
    reload: (tabId) => ipcRenderer.invoke(IPC.browserReload, tabId),
    stop: (tabId) => ipcRenderer.invoke(IPC.browserStop, tabId),
    history: (query) => ipcRenderer.invoke(IPC.browserHistory, query),
    deleteHistory: (clientEntryId) => ipcRenderer.invoke(IPC.browserDeleteHistory, clientEntryId),
    clearHistory: (beforeVisitedAt) => ipcRenderer.invoke(IPC.browserClearHistory, beforeVisitedAt),
    bookmarks: (query) => ipcRenderer.invoke(IPC.browserBookmarks, query),
    addBookmark: (entry) => ipcRenderer.invoke(IPC.browserAddBookmark, entry),
    deleteBookmark: (clientBookmarkId) => ipcRenderer.invoke(IPC.browserDeleteBookmark, clientBookmarkId),
    insightsInfo: () => ipcRenderer.invoke(IPC.browserInsightsInfo),
    metrics: () => ipcRenderer.invoke(IPC.browserMetricsGet),
    setMetricVerdict: (input) => ipcRenderer.invoke(IPC.browserMetricsVerdict, input),
    clearMetrics: () => ipcRenderer.invoke(IPC.browserMetricsClear),
    exportMetrics: () => ipcRenderer.invoke(IPC.browserMetricsExport),
    logs: () => ipcRenderer.invoke(IPC.browserLogsGet),
    clearLogs: () => ipcRenderer.invoke(IPC.browserLogsClear),
    onDataChanged: (callback) => subscribe(IPC.eventBrowserData, callback),
    onInsightsChanged: (callback) => subscribe(IPC.eventBrowserInsights, callback),
  },
  files: {
    url: (fileId) => ipcRenderer.invoke(IPC.filesUrl, fileId),
    open: (fileId) => ipcRenderer.invoke(IPC.filesOpen, fileId),
    listDirectory: (directoryId, relativePath) =>
      ipcRenderer.invoke(IPC.filesListDirectory, { directoryId, relativePath }),
    searchDirectory: (directoryId, keyword) =>
      ipcRenderer.invoke(IPC.filesSearchDirectory, { directoryId, keyword }),
  },
  info: () => ipcRenderer.invoke(IPC.info),
  clipboard: {
    writeText: (text) => ipcRenderer.invoke(IPC.clipboardWriteText, text),
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    update: (patch: Partial<DesktopSettings>) =>
      ipcRenderer.invoke(IPC.settingsUpdate, patch),
    test: (serverUrl: string) => ipcRenderer.invoke(IPC.settingsTest, serverUrl),
    pickDirectory: () => ipcRenderer.invoke(IPC.settingsPickDirectory),
  },
  localTools: {
    openWorkspace: () => ipcRenderer.invoke(IPC.localToolsOpenWorkspace),
    listApplications: () => ipcRenderer.invoke(IPC.localToolsListApplications),
    secrets: () => ipcRenderer.invoke(IPC.localToolsSecrets),
    setMinimaxApiKey: (key: string | null) =>
      ipcRenderer.invoke(IPC.localToolsSetMinimaxKey, key),
  },
  runtime: {
    status: () => ipcRenderer.invoke(IPC.runtimeStatus),
    configure: (input) => ipcRenderer.invoke(IPC.runtimeConfigure, input),
    reconnect: () => ipcRenderer.invoke(IPC.runtimeReconnect),
    pause: () => ipcRenderer.invoke(IPC.runtimePause),
    resume: () => ipcRenderer.invoke(IPC.runtimeResume),
  },
  drivers: {
    detect: () => ipcRenderer.invoke(IPC.driversDetect),
    models: (kind) => ipcRenderer.invoke(IPC.driversModels, kind),
  },
  profiles: {
    list: () => ipcRenderer.invoke(IPC.profilesList),
    save: (profile) => ipcRenderer.invoke(IPC.profilesSave, profile),
    remove: (agentId: number) => ipcRenderer.invoke(IPC.profilesRemove, agentId),
    pickWorkspace: () => ipcRenderer.invoke(IPC.profilesPickWorkspace),
  },
  tasks: {
    list: () => ipcRenderer.invoke(IPC.tasksList),
    cancel: (taskId: number) => ipcRenderer.invoke(IPC.taskCancel, taskId),
  },
  approvals: {
    list: () => ipcRenderer.invoke(IPC.approvalsList),
    respond: (id: string, decision: ApprovalDecision) =>
      ipcRenderer.invoke(IPC.approvalRespond, id, decision),
    onRequest: (callback: (request: ApprovalView) => void) =>
      subscribe(IPC.eventApproval, callback),
  },
  logs: {
    open: () => ipcRenderer.invoke(IPC.logsOpen),
    export: () => ipcRenderer.invoke(IPC.logsExport),
  },
  events: {
    onRuntime: (callback: (status: RuntimeStatus) => void) =>
      subscribe(IPC.eventRuntime, callback),
    onTabs: (callback) => subscribe(IPC.eventTabs, callback),
    onApprovalOpen: (callback: () => void) =>
      subscribe(IPC.eventApprovalOpen, callback),
    onTask: (callback: (task: TaskView) => void) =>
      subscribe(IPC.eventTask, callback),
    onChunk: (callback: (chunk: TaskChunk) => void) =>
      subscribe(IPC.eventChunk, callback),
  },
};

if (!isFallbackPage && bootstrap) {
  contextBridge.exposeInMainWorld('agentSphereDesktop', bridge);
}
