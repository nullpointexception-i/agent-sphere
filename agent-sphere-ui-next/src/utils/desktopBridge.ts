export interface DesktopBridgeStatus {
  state:
    | 'UNCONFIGURED'
    | 'CONNECTING'
    | 'ONLINE'
    | 'DEGRADED'
    | 'OFFLINE'
    | 'AUTH_FAILED'
    | 'PAUSED';
  message?: string;
  runningTasks: number;
  deviceId?: number;
  deviceOnline: boolean;
  lastDeviceHeartbeatAt?: number;
  deviceLastSeenAt?: string;
  connectionId?: number;
  connectionName?: string;
  connectionKind?: string;
  connectionOnline: boolean;
  lastConnectionHeartbeatAt?: number;
  connectionLastSeenAt?: string;
  lastHeartbeatError?: string;
  driverStatus?: DesktopBridgeDriver[];
}

export interface DesktopEnvironmentBinding {
  deviceId?: number;
  connectionId?: number;
  ownerUserId?: number;
}

export interface DesktopBridgeInfo {
  appVersion: string;
  electronVersion: string;
  platform: string;
  arch: string;
  serverUrl: string;
  connectionId?: number;
  ownerUserId?: number;
  configured: boolean;
  deviceConfigured: boolean;
  connectionConfigured: boolean;
}

export interface DesktopBridgeLocalTools {
  enabled: boolean;
  shellEnabled: boolean;
  computerEnabled?: boolean;
  mediaEnabled?: boolean;
  workspaceRoot?: string;
  allowedCommands?: string[];
  allowedApps?: string[];
  timeoutSec?: number;
  ffmpegPath?: string;
  ffprobePath?: string;
  minimaxApiBase?: string;
  minimaxVideoModel?: string;
  minimaxVoice?: string;
  artifactTtlHours?: number;
  maxArtifacts?: number;
  maxArtifactBytes?: number;
  rateLimitPerMinute?: number;
  maxConcurrentJobs?: number;
}

export interface DesktopBridgeBrowserSettings {
  agentCursor: boolean;
  metricsEnabled: boolean;
  metricAudit: boolean;
  metricSample: number;
}

export interface DesktopBridgeSettings {
  serverUrl: string;
  webOrigin: string;
  deviceKey: string;
  deviceId?: number;
  ownerUserId?: number;
  connectionId?: number;
  environments?: Record<string, DesktopEnvironmentBinding>;
  recentServers?: string[];
  runtimeName: string;
  deviceName?: string;
  language: 'system' | 'zh-CN' | 'en-US';
  localTools?: DesktopBridgeLocalTools;
  browser?: DesktopBridgeBrowserSettings;
}

export type DesktopBridgeMetricVerdict =
  'correct' | 'wrong_element' | 'no_effect';

export interface DesktopBridgeMetricRecord {
  t: number;
  commandId: string;
  sessionId: number | string | null;
  action: string;
  ok: boolean;
  cat: string | null;
  ms: number | null;
  alignUsed: number | null;
  alignsTried: number | null;
  hitPath: string;
  degraded: boolean;
  matches: number | null;
  retargeted: boolean;
  settled: boolean | null;
  assertState: string | null;
  interceptor: string | null;
  tag: string;
  text: string;
  changed?: boolean;
  selfChanged?: boolean;
  echoOk: boolean | null;
  needsAudit: boolean;
  verdict: DesktopBridgeMetricVerdict | null;
}

export interface DesktopBridgeMetricsSnapshot {
  hasData: boolean;
  startedAt: number | null;
  updatedAt: number | null;
  lastRecordAt: number | null;
  ops: number;
  ok: number;
  fail: number;
  execRate: number | null;
  effectRate: number | null;
  typeRate: number | null;
  decidableRate: number | null;
  misclickRate: number | null;
  echoFailRate: number | null;
  degradedRate: number | null;
  retargetRate: number | null;
  unsettledRate: number | null;
  crossFrameRate: number | null;
  alignRescued: number | null;
  byAlign: Record<string, number>;
  byCategory: Record<string, number>;
  byAction: Record<string, { ops: number; ok: number }>;
  byHitPath: Record<string, number>;
  lat: { p50: number | null; p95: number | null; max: number | null };
  sessions: {
    count: number;
    firstTryRate: number | null;
    avgOps: number | null;
  };
}

export interface DesktopBridgeMetricsPayload {
  enabled: boolean;
  snapshot: DesktopBridgeMetricsSnapshot;
  recent: DesktopBridgeMetricRecord[];
  latencies: number[];
}

export interface DesktopBridgeLogEntry {
  time: number;
  action: string;
  success: boolean;
  detail?: string;
  source?: 'AGENT' | 'USER';
}

export type DesktopBridgeInsightKind = 'metrics' | 'logs' | 'settings';

export interface DesktopBridgeInsightInfo {
  appVersion: string;
  electronVersion: string;
  platform: string;
  arch: string;
  serverUrl: string;
  webOrigin: string;
  deviceId: string;
  deviceName: string;
  connectionId?: number;
  ownerUserId?: number;
  configured: boolean;
  deviceConfigured: boolean;
  connectionConfigured: boolean;
  runtimeState: string;
  connectionOnline: boolean;
  connectionName?: string;
  toolAuthorization?: string;
}

export interface DesktopLocalToolSecrets {
  minimaxApiKey: boolean;
}

export interface DesktopConnectionTestResult {
  ok: boolean;
  status?: number;
  message?: string;
}

export type DesktopDriverKind = 'OPENCODE' | 'CODEX';
export type DesktopApprovalDecision =
  'accept' | 'acceptForSession' | 'acceptAlways' | 'decline' | 'cancel';

export interface DesktopBridgeDriver {
  kind: DesktopDriverKind;
  state: string;
  version?: string;
  path?: string;
  message?: string;
}

export interface DesktopBridgeModel {
  providerID: string;
  id: string;
  name: string;
}

export interface DesktopBridgeTask {
  taskId: number;
  agentId?: number;
  agentName?: string;
  threadId?: number;
  threadTitle?: string;
  status: string;
  startedAt?: number;
  finishedAt?: number;
  error?: string;
}

/** One optimistic fragment emitted straight by the desktop runtime. */
export interface DesktopBridgeChunk {
  taskId: number;
  agentId: number;
  threadId: number;
  seq: number;
  phase: 'reply' | 'thinking';
  delta: string;
  at: number;
}

export interface DesktopAgentProfile {
  agentId: number;
  agentName: string;
  driver: DesktopDriverKind;
  workspace: string;
  additionalDirs?: string[];
  model?: string;
  approvalPolicy: 'untrusted' | 'on-request' | 'never';
  sandbox: 'read-only' | 'workspace-write' | 'danger-full-access';
  autoRun: 'always' | 'mention-only' | 'confirm';
  enabled: boolean;
}

export interface DesktopBridgeApproval {
  id: string;
  taskId: number;
  kind: string;
  category: string;
  title: string;
  detail: string;
  command?: string;
  cwd?: string;
  createdAt: number;
  app?: { name: string; path?: string; executable?: string };
  allowPermanent?: boolean;
}

export type DesktopBridgeTabKind =
  'CONSOLE' | 'BROWSER' | 'LOCAL_FILE' | 'LOCAL_DIRECTORY';
export type DesktopBridgeFileKind =
  'image' | 'pdf' | 'text' | 'markdown' | 'audio' | 'video' | 'binary';

export interface DesktopBridgeTab {
  id: string;
  kind: DesktopBridgeTabKind;
  title: string;
  closable: boolean;
  faviconUrl?: string;
  url?: string;
  loading?: boolean;
  canGoBack?: boolean;
  canGoForward?: boolean;
  blank?: boolean;
  sessionId?: number;
  owner?: 'USER' | 'AGENT';
  controlledByAgent?: boolean;
  /** True while the agent is actively issuing browser commands for this tab. */
  agentOperating?: boolean;
  groupKey?: string;
  fileId?: string;
  fileName?: string;
  mime?: string;
  size?: number;
  lastModified?: number;
  fileKind?: DesktopBridgeFileKind;
  directoryId?: string;
  directoryName?: string;
}

export interface DesktopBridgeDirectoryEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  fileId?: string;
  fileName?: string;
  mime?: string;
  size?: number;
  lastModified?: number;
  fileKind?: DesktopBridgeFileKind;
}

export interface DesktopBridgeBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DesktopBridgeHistoryQuery {
  keyword?: string;
  deviceId?: number;
  limit?: number;
}

export interface DesktopBridgeHistoryEntry {
  id?: number;
  clientEntryId: string;
  url: string;
  title?: string;
  faviconUrl?: string;
  visitedAt: number;
  deviceId?: number;
  source?: string;
  visitedBy?: 'USER' | 'AGENT';
}

export interface DesktopBridgeBookmarkQuery {
  keyword?: string;
  folder?: string;
}

export interface DesktopBridgeBookmark {
  id?: number;
  clientBookmarkId: string;
  url: string;
  title?: string;
  faviconUrl?: string;
  folder?: string;
  sortOrder?: number;
  createdAt?: number;
  updatedAt?: number;
}

export interface DesktopBridge {
  tabs?: {
    list(sessionId?: number): Promise<DesktopBridgeTab[]>;
    active(sessionId?: number): Promise<string>;
    activeBySession?(): Promise<Record<string, string>>;
    createBrowser(options?: {
      url?: string;
      sessionId?: number;
    }): Promise<DesktopBridgeTab>;
    createLocalFile(): Promise<DesktopBridgeTab[]>;
    createLocalDirectory(): Promise<DesktopBridgeTab | null>;
    openWorkspaceDirectory?(
      sessionId?: number,
    ): Promise<DesktopBridgeTab | null>;
    showAddMenu?(): Promise<void>;
    activate(tabId: string, sessionId?: number): Promise<void>;
    close(tabId: string, sessionId?: number): Promise<void>;
    releaseSession?(sessionId: number): Promise<void>;
    setBrowserBounds(
      bounds: DesktopBridgeBounds,
      sessionId?: number,
    ): Promise<void>;
    /** Hide or restore the native browser view without changing the active tab. */
    setBrowserVisibility?(visible: boolean): Promise<void>;
    /** Temporarily hide the native view while a DOM floating window overlaps it. */
    setBrowserOcclusion?(occluded: boolean): Promise<void>;
    reset?(): Promise<void>;
    onChanged(
      callback: (state: {
        tabs: DesktopBridgeTab[];
        activeTabId: string;
        activeTabIdBySession?: Record<string, string>;
        sourceWindowId?: number | null;
      }) => void,
    ): () => void;
  };
  taskbar?: {
    setWorking(working: boolean): Promise<void>;
  };
  browser?: {
    navigate(tabId: string, url: string): Promise<void>;
    back(tabId: string): Promise<void>;
    forward(tabId: string): Promise<void>;
    reload(tabId: string): Promise<void>;
    stop(tabId: string): Promise<void>;
    history(
      query?: DesktopBridgeHistoryQuery,
    ): Promise<DesktopBridgeHistoryEntry[]>;
    deleteHistory(clientEntryId: string): Promise<void>;
    clearHistory(beforeVisitedAt?: number): Promise<void>;
    bookmarks(
      query?: DesktopBridgeBookmarkQuery,
    ): Promise<DesktopBridgeBookmark[]>;
    addBookmark(entry: {
      url: string;
      title?: string;
      faviconUrl?: string;
      folder?: string;
      clientBookmarkId?: string;
    }): Promise<DesktopBridgeBookmark>;
    deleteBookmark(clientBookmarkId: string): Promise<void>;
    insightsInfo?(): Promise<DesktopBridgeInsightInfo>;
    metrics?(): Promise<DesktopBridgeMetricsPayload>;
    setMetricVerdict?(input: {
      t: number;
      commandId: string;
      verdict: DesktopBridgeMetricVerdict | null;
    }): Promise<void>;
    clearMetrics?(): Promise<void>;
    exportMetrics?(): Promise<string>;
    logs?(): Promise<DesktopBridgeLogEntry[]>;
    clearLogs?(): Promise<void>;
    onDataChanged?(
      callback: (kind: 'history' | 'bookmarks') => void,
    ): () => void;
    onInsightsChanged?(
      callback: (kind: DesktopBridgeInsightKind) => void,
    ): () => void;
  };
  clipboard?: {
    writeText(text: string): Promise<boolean>;
  };
  files?: {
    url(fileId: string): Promise<string>;
    open?(fileId: string): Promise<void>;
    listDirectory(
      directoryId: string,
      relativePath?: string,
    ): Promise<DesktopBridgeDirectoryEntry[]>;
    searchDirectory(
      directoryId: string,
      keyword: string,
    ): Promise<DesktopBridgeDirectoryEntry[]>;
  };
  settings: {
    get(): Promise<DesktopBridgeSettings>;
    update(
      patch: Partial<DesktopBridgeSettings>,
    ): Promise<DesktopBridgeSettings>;
    test(serverUrl: string): Promise<DesktopConnectionTestResult>;
    pickDirectory(): Promise<string | null>;
  };
  info(): Promise<DesktopBridgeInfo>;
  localTools: {
    openWorkspace(): Promise<string>;
    listApplications?(): Promise<
      Array<{
        id: string;
        name: string;
        path: string;
        executable: string;
        platform: string;
      }>
    >;
    secrets(): Promise<DesktopLocalToolSecrets>;
    setMinimaxApiKey(key: string | null): Promise<DesktopLocalToolSecrets>;
  };
  runtime: {
    status(): Promise<DesktopBridgeStatus>;
    configure(input: {
      serverUrl: string;
      deviceId?: number;
      deviceToken?: string;
      connectionId?: number;
      connectionToken?: string;
      runtimeName?: string;
      ownerUserId?: number;
    }): Promise<DesktopBridgeStatus>;
    reconnect?(): Promise<DesktopBridgeStatus>;
    pause(): Promise<void>;
    resume(): Promise<void>;
  };
  drivers: {
    detect(): Promise<DesktopBridgeDriver[]>;
    models(kind: DesktopDriverKind): Promise<DesktopBridgeModel[]>;
  };
  profiles: {
    list(): Promise<DesktopAgentProfile[]>;
    save(profile: DesktopAgentProfile): Promise<DesktopAgentProfile[]>;
    remove(agentId: number): Promise<DesktopAgentProfile[]>;
    pickWorkspace(): Promise<string | null>;
  };
  tasks: {
    list(): Promise<DesktopBridgeTask[]>;
    cancel(taskId: number): Promise<void>;
  };
  approvals: {
    list(): Promise<DesktopBridgeApproval[]>;
    respond(id: string, decision: DesktopApprovalDecision): Promise<void>;
    onRequest(callback: (request: DesktopBridgeApproval) => void): () => void;
  };
  events: {
    onRuntime(callback: (status: DesktopBridgeStatus) => void): () => void;
    onTabs?(
      callback: (state: {
        tabs: DesktopBridgeTab[];
        activeTabId: string;
      }) => void,
    ): () => void;
    onApprovalOpen(callback: () => void): () => void;
    onTask(callback: (task: DesktopBridgeTask) => void): () => void;
    onChunk(callback: (chunk: DesktopBridgeChunk) => void): () => void;
  };
}

export function getDesktopBridge(): DesktopBridge | undefined {
  return window.agentSphereDesktop as DesktopBridge | undefined;
}
