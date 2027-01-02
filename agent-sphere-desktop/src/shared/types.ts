export type DriverKind = 'OPENCODE' | 'CODEX';

export type RuntimeState =
  | 'UNCONFIGURED'
  | 'CONNECTING'
  | 'ONLINE'
  | 'DEGRADED'
  | 'OFFLINE'
  | 'AUTH_FAILED'
  | 'PAUSED';

export const TOOL_AUTHORIZATION = {
  PROMPT: 'PROMPT',
  ALLOW_ALL: 'ALLOW_ALL',
} as const;

export type ToolAuthorization =
  (typeof TOOL_AUTHORIZATION)[keyof typeof TOOL_AUTHORIZATION];

export const STREAM_EVENT_TYPE = {
  TOOL_AUTHORIZATION_CHANGED: 'tool_authorization_changed',
} as const;

export const TOOL_AUTHORIZATION_PAYLOAD_KEY = 'toolAuthorization';

export interface DesktopSettings {
  serverUrl: string;
  webOrigin: string;
  /** Stable per-install key; the backend allows one runtime per device key. */
  deviceKey: string;
  /** Device id issued by the backend at registration. */
  deviceId?: number;
  /** User that owns the active device binding. */
  ownerUserId?: number;
  /** Legacy single-runtime id; new builds keep one binding per server origin. */
  connectionId?: number;
  /** Runtime id per normalized server origin, so local and online keep their own binding. */
  environments?: Record<string, DesktopEnvironment>;
  /** Recently used server origins, newest first. */
  recentServers?: string[];
  runtimeName: string;
  /** Human-facing name of this computer; independent from the task runtime name. */
  deviceName?: string;
  /** Desktop chrome language; the web UI keeps its own locale switcher. */
  language: 'system' | 'zh-CN' | 'en-US';
  startAtLogin: boolean;
  closeToTray: boolean;
  maxConcurrentTasks: number;
  taskTimeoutSec: number;
  approvalTimeoutSec: number;
  autoApprove: {
    readOnly: boolean;
    network: boolean;
    fileWrite: boolean;
    shell: boolean;
  };
  /** Tools executed on this desktop and callable from cloud instances. */
  localTools: LocalToolsSettings;
  /** Built-in browser behavior and local diagnostics configuration. */
  browser: BrowserSettings;
  telemetryEnabled: boolean;
  codexPath?: string;
}

export interface BrowserSettings {
  agentCursor: boolean;
  metricsEnabled: boolean;
  metricAudit: boolean;
  /** Audit sample rate in percent (1-100). */
  metricSample: number;
}

export type BrowserMetricVerdict = 'correct' | 'wrong_element' | 'no_effect';

export interface BrowserMetricRecord {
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
  verdict: BrowserMetricVerdict | null;
}

export interface BrowserMetricsSnapshot {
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
  sessions: { count: number; firstTryRate: number | null; avgOps: number | null };
}

export interface BrowserMetricsPayload {
  enabled: boolean;
  snapshot: BrowserMetricsSnapshot;
  recent: BrowserMetricRecord[];
  latencies: number[];
}

export interface BrowserMetricsVerdictInput {
  t: number;
  commandId: string;
  verdict: BrowserMetricVerdict | null;
}

export interface BrowserLogEntry {
  time: number;
  action: string;
  success: boolean;
  detail?: string;
  source?: 'AGENT' | 'USER';
}

export type BrowserInsightsChangeKind = 'metrics' | 'logs' | 'settings';

export interface BrowserInsightInfo {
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

export interface LocalToolsSettings {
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
  /** Client-side cap for one tool name, per minute. */
  rateLimitPerMinute?: number;
  /** Long-running media jobs allowed at the same time. */
  maxConcurrentJobs?: number;
}

/** Secrets never leave the desktop; the UI only learns whether one is set. */
export interface LocalToolSecretsStatus {
  minimaxApiKey: boolean;
}

export interface DesktopEnvironment {
  deviceId?: number;
  connectionId?: number;
  ownerUserId?: number;
}

export interface AgentProfile {
  agentId: number;
  agentName: string;
  driver: DriverKind;
  workspace: string;
  additionalDirs?: string[];
  /** opencode only: `provider/model`; empty keeps the local default. */
  model?: string;
  approvalPolicy: 'untrusted' | 'on-request' | 'never';
  sandbox: 'read-only' | 'workspace-write' | 'danger-full-access';
  autoRun: 'always' | 'mention-only' | 'confirm';
  enabled: boolean;
}

export type DriverState =
  | 'MISSING'
  | 'DETECTED'
  | 'AUTH_REQUIRED'
  | 'READY'
  /** Outside the tested version range, but still allowed to run. Surface it as a warning only. */
  | 'VERSION_MISMATCH'
  | 'ERROR';

export interface DriverStatus {
  kind: DriverKind;
  state: DriverState;
  version?: string;
  path?: string;
  message?: string;
}

/** Version mismatches are advisory: detection should not block a task from running. */
export function isDriverStateUsable(state: DriverState): boolean {
  return state === 'READY' || state === 'VERSION_MISMATCH';
}

export interface DriverModel {
  providerID: string;
  id: string;
  name: string;
}

export interface RuntimeStatus {
  state: RuntimeState;
  since: number;
  message?: string;
  runningTasks: number;
  driverStatus: DriverStatus[];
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
  toolAuthorization: ToolAuthorization;
}

export type TaskState =
  | 'QUEUED'
  | 'RECEIVED'
  | 'RUNNING'
  | 'WAITING_APPROVAL'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface TaskView {
  taskId: number;
  agentId?: number;
  agentName?: string;
  threadId?: number;
  threadTitle?: string;
  status: TaskState;
  startedAt?: number;
  finishedAt?: number;
  error?: string;
}

/**
 * One optimistic streaming fragment produced by a local driver. It is rendered
 * immediately by the desktop UI; the same delta is uploaded to the backend,
 * whose SSE stream stays authoritative.
 */
export interface TaskChunk {
  taskId: number;
  agentId: number;
  threadId: number;
  seq: number;
  phase: 'reply' | 'thinking';
  delta: string;
  at: number;
}

export type ApprovalCategory = 'read' | 'write' | 'shell' | 'network' | 'input';

export interface ApprovalView {
  id: string;
  taskId: number;
  kind: string;
  category: ApprovalCategory;
  title: string;
  detail: string;
  command?: string;
  cwd?: string;
  createdAt: number;
  /** Set for launchApp: the app the model wants to start. */
  app?: { name: string; path?: string; executable?: string };
  /** Whether "always allow" can persist this approval into settings. */
  allowPermanent?: boolean;
}

export type ApprovalDecision =
  | 'accept'
  | 'acceptForSession'
  | 'acceptAlways'
  | 'decline'
  | 'cancel';

export interface DesktopInfo {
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

export interface BootstrapConfig {
  desktop: true;
  apiOrigin: string;
  webOrigin: string;
  appVersion: string;
  platform: string;
  configured: boolean;
  /** Resolved UI/chrome locale from desktop settings plus system locale fallback. */
  locale: 'zh-CN' | 'en-US';
  /** BrowserWindow.id of the renderer that received this bootstrap. */
  windowId?: number;
}

export interface RuntimeConfigureInput {
  serverUrl: string;
  deviceId?: number;
  deviceToken?: string;
  connectionId?: number;
  connectionToken?: string;
  runtimeName?: string;
  ownerUserId?: number;
}

export interface ConnectionTestResult {
  ok: boolean;
  status?: number;
  message?: string;
}

export interface BrowserHistoryEntry {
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

export interface BrowserBookmark {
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

export type DesktopTabKind = 'CONSOLE' | 'BROWSER' | 'LOCAL_FILE' | 'LOCAL_DIRECTORY';
export type DesktopFileKind = 'image' | 'pdf' | 'text' | 'markdown' | 'audio' | 'video' | 'binary';

export interface DesktopTab {
  id: string;
  kind: DesktopTabKind;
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
  fileKind?: DesktopFileKind;
  directoryId?: string;
  directoryName?: string;
}

export interface DesktopDirectoryEntry {
  name: string;
  /** Path relative to the opened directory root, using forward slashes. */
  path: string;
  isDirectory: boolean;
  fileId?: string;
  fileName?: string;
  mime?: string;
  size?: number;
  lastModified?: number;
  fileKind?: DesktopFileKind;
}

export interface BrowserBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DesktopFallbackState {
  appVersion: string;
  serverUrl: string;
  webOrigin: string;
  targetUrl: string;
  error?: string;
}

export interface DesktopFallbackBridge {
  state(): Promise<DesktopFallbackState>;
  retry(): Promise<void>;
  setServer(origin: string): Promise<void>;
  openLogs(): Promise<void>;
  quit(): Promise<void>;
}

export interface DesktopBridge {
  tabs: {
    list(sessionId?: number): Promise<DesktopTab[]>;
    active(sessionId?: number): Promise<string>;
    activeBySession(): Promise<Record<string, string>>;
    createBrowser(options?: { url?: string; sessionId?: number }): Promise<DesktopTab>;
    createLocalFile(): Promise<DesktopTab[]>;
    createLocalDirectory(): Promise<DesktopTab | null>;
    openWorkspaceDirectory(sessionId?: number): Promise<DesktopTab | null>;
    showAddMenu(): Promise<void>;
    activate(tabId: string, sessionId?: number): Promise<void>;
    close(tabId: string, sessionId?: number): Promise<void>;
    releaseSession(sessionId: number): Promise<void>;
    setBrowserBounds(bounds: BrowserBounds, sessionId?: number): Promise<void>;
    /** Hide or restore the native browser view without changing the active tab. */
    setBrowserVisibility(visible: boolean): Promise<void>;
    /** Temporarily hide the native view while a DOM floating window overlaps it. */
    setBrowserOcclusion(occluded: boolean): Promise<void>;
    reset(): Promise<void>;
    onChanged(
      callback: (state: {
        tabs: DesktopTab[];
        activeTabId: string;
        activeTabIdBySession?: Record<string, string>;
        sourceWindowId?: number | null;
      }) => void,
    ): () => void;
  };
  taskbar?: {
    /** Show or clear the animated indeterminate progress bar on the window's taskbar button. */
    setWorking(working: boolean): Promise<void>;
  };
  browser: {
    navigate(tabId: string, url: string): Promise<void>;
    back(tabId: string): Promise<void>;
    forward(tabId: string): Promise<void>;
    reload(tabId: string): Promise<void>;
    stop(tabId: string): Promise<void>;
    history(query?: { keyword?: string; deviceId?: number; limit?: number }): Promise<BrowserHistoryEntry[]>;
    deleteHistory(clientEntryId: string): Promise<void>;
    clearHistory(beforeVisitedAt?: number): Promise<void>;
    bookmarks(query?: { keyword?: string; folder?: string }): Promise<BrowserBookmark[]>;
    addBookmark(entry: { url: string; title?: string; faviconUrl?: string; folder?: string; clientBookmarkId?: string }): Promise<BrowserBookmark>;
    deleteBookmark(clientBookmarkId: string): Promise<void>;
    insightsInfo?(): Promise<BrowserInsightInfo>;
    metrics?(): Promise<BrowserMetricsPayload>;
    setMetricVerdict?(input: BrowserMetricsVerdictInput): Promise<void>;
    clearMetrics?(): Promise<void>;
    exportMetrics?(): Promise<string>;
    logs?(): Promise<BrowserLogEntry[]>;
    clearLogs?(): Promise<void>;
    onDataChanged(callback: (kind: 'history' | 'bookmarks') => void): () => void;
    onInsightsChanged?(callback: (kind: BrowserInsightsChangeKind) => void): () => void;
  };
  files: {
    url(fileId: string): Promise<string>;
    open(fileId: string): Promise<void>;
    listDirectory(directoryId: string, relativePath?: string): Promise<DesktopDirectoryEntry[]>;
    searchDirectory(directoryId: string, keyword: string): Promise<DesktopDirectoryEntry[]>;
  };
  info(): Promise<DesktopInfo>;
  clipboard: {
    writeText(text: string): Promise<boolean>;
  };
  settings: {
    get(): Promise<DesktopSettings>;
    update(patch: Partial<DesktopSettings>): Promise<DesktopSettings>;
    test(serverUrl: string): Promise<ConnectionTestResult>;
    pickDirectory(): Promise<string | null>;
  };
  localTools: {
    /** Reveal the folder that keeps videos, audio and screenshots on this machine. */
    openWorkspace(): Promise<string>;
    /** Installed applications for the allowlist picker; optional on older builds. */
    listApplications(): Promise<Array<{
      id: string;
      name: string;
      path: string;
      executable: string;
      platform: string;
    }>>;
    secrets(): Promise<LocalToolSecretsStatus>;
    setMinimaxApiKey(key: string | null): Promise<LocalToolSecretsStatus>;
  };
  runtime: {
    status(): Promise<RuntimeStatus>;
    configure(input: RuntimeConfigureInput): Promise<RuntimeStatus>;
    reconnect(): Promise<RuntimeStatus>;
    pause(): Promise<void>;
    resume(): Promise<void>;
  };
  drivers: {
    detect(): Promise<DriverStatus[]>;
    models(kind: DriverKind): Promise<DriverModel[]>;
  };
  profiles: {
    list(): Promise<AgentProfile[]>;
    save(profile: AgentProfile): Promise<AgentProfile[]>;
    remove(agentId: number): Promise<AgentProfile[]>;
    pickWorkspace(): Promise<string | null>;
  };
  tasks: {
    list(): Promise<TaskView[]>;
    cancel(taskId: number): Promise<void>;
  };
  approvals: {
    list(): Promise<ApprovalView[]>;
    respond(id: string, decision: ApprovalDecision): Promise<void>;
    onRequest(callback: (request: ApprovalView) => void): () => void;
  };
  logs: {
    open(): Promise<void>;
    export(): Promise<string>;
  };
  events: {
    onRuntime(callback: (status: RuntimeStatus) => void): () => void;
    onTabs(callback: (state: { tabs: DesktopTab[]; activeTabId: string }) => void): () => void;
    onApprovalOpen(callback: () => void): () => void;
    onTask(callback: (task: TaskView) => void): () => void;
    onChunk(callback: (chunk: TaskChunk) => void): () => void;
  };
}
