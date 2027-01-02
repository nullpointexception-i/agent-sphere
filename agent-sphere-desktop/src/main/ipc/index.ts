import { mkdir } from 'node:fs/promises';
import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  shell,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from 'electron';
import { resolveDesktopLocale, getDesktopMessages } from '../i18n/desktopMessages';
import { z } from 'zod';
import type {
  AgentProfile,
  ApprovalDecision,
  BootstrapConfig,
  ConnectionTestResult,
  DesktopFallbackState,
  DesktopInfo,
  DesktopSettings,
  LocalToolSecretsStatus,
  RuntimeConfigureInput,
} from '../../shared/types';
import { localWorkspaceRoot, normalizeServerUrl } from '../config/settings';
import type { SettingsStore } from '../config/settings';
import type { ProfileStore } from '../config/profiles';
import type { DriverRegistry } from '../runtime/drivers/registry';
import type { RuntimeManager } from '../runtime/manager';
import type { DesktopTabManager } from '../tabs/DesktopTabManager';
import type { ApprovalBroker } from '../runtime/approval';
import { IPC } from './channels';
import { listInstalledApplications } from '../apps/registry';

const localToolsPatchSchema = z.object({
  enabled: z.boolean().optional(),
  shellEnabled: z.boolean().optional(),
  computerEnabled: z.boolean().optional(),
  mediaEnabled: z.boolean().optional(),
  workspaceRoot: z.string().max(1_024).optional(),
  allowedCommands: z.array(z.string().min(1).max(64)).max(100).optional(),
  allowedApps: z.array(z.string().min(1).max(260)).max(100).optional(),
  timeoutSec: z.number().int().min(1).max(300).optional(),
  ffmpegPath: z.string().max(1_024).optional(),
  ffprobePath: z.string().max(1_024).optional(),
  minimaxApiBase: z.string().max(1_024).optional(),
  minimaxVideoModel: z.string().max(128).optional(),
  minimaxVoice: z.string().max(128).optional(),
  artifactTtlHours: z.number().int().min(1).max(8_760).optional(),
  maxArtifacts: z.number().int().min(1).max(5_000).optional(),
  maxArtifactBytes: z.number().int().min(1_048_576).max(1_099_511_627_776).optional(),
  rateLimitPerMinute: z.number().int().min(1).max(600).optional(),
  maxConcurrentJobs: z.number().int().min(1).max(8).optional(),
});

const browserSettingsPatchSchema = z.object({
  agentCursor: z.boolean().optional(),
  metricsEnabled: z.boolean().optional(),
  metricAudit: z.boolean().optional(),
  metricSample: z.number().int().min(1).max(100).optional(),
});

const settingsPatchSchema = z.object({
  serverUrl: z.string().min(1).optional(),
  webOrigin: z.string().min(1).optional(),
  runtimeName: z.string().min(1).optional(),
  deviceName: z.string().min(1).optional(),
  language: z.enum(['system', 'zh-CN', 'en-US']).optional(),
  startAtLogin: z.boolean().optional(),
  closeToTray: z.boolean().optional(),
  maxConcurrentTasks: z.number().int().min(1).max(8).optional(),
  taskTimeoutSec: z.number().int().min(30).max(7_200).optional(),
  approvalTimeoutSec: z.number().int().min(10).max(3_600).optional(),
  autoApprove: z
    .object({
      readOnly: z.boolean().optional(),
      network: z.boolean().optional(),
      fileWrite: z.boolean().optional(),
      shell: z.boolean().optional(),
    })
    .optional(),
  telemetryEnabled: z.boolean().optional(),
  codexPath: z.string().optional(),
  localTools: localToolsPatchSchema.optional(),
  browser: browserSettingsPatchSchema.optional(),
});

const configureSchema = z.object({
  serverUrl: z.string().min(1),
  deviceId: z.number().int().positive().optional(),
  deviceToken: z.string().min(1).optional(),
  connectionId: z.number().int().positive().optional(),
  connectionToken: z.string().min(1).optional(),
  runtimeName: z.string().min(1).optional(),
  ownerUserId: z.number().int().positive().optional(),
});

const CONNECTIVITY_TIMEOUT_MS = 5_000;
const HEALTH_PATH = '/actuator/health';
const minimaxKeySchema = z.union([z.string().max(256), z.null()]);

/** Probe the server from the main process: app:// pages cannot call plain http directly. */
async function testConnection(raw: unknown): Promise<ConnectionTestResult> {
  const origin = normalizeServerUrl(z.string().min(1).parse(raw));
  try {
    const response = await fetch(`${origin}${HEALTH_PATH}`, {
      signal: AbortSignal.timeout(CONNECTIVITY_TIMEOUT_MS),
    });
    return {
      ok: response.ok,
      status: response.status,
      message: response.ok ? undefined : `HTTP ${response.status}`,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}

const profileSchema = z.object({
  agentId: z.number().int().positive(),
  agentName: z.string().min(1),
  driver: z.enum(['OPENCODE', 'CODEX']),
  workspace: z.string().min(1),
  additionalDirs: z.array(z.string()).optional(),
  model: z.string().optional(),
  approvalPolicy: z.enum(['untrusted', 'on-request', 'never']),
  sandbox: z.enum(['read-only', 'workspace-write', 'danger-full-access']),
  autoRun: z.enum(['always', 'mention-only', 'confirm']),
  enabled: z.boolean(),
});

const approvalSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(['accept', 'acceptForSession', 'decline', 'cancel']),
});

async function pickDirectory(window: () => BrowserWindow | null): Promise<string | null> {
  const parent = window();
  try {
    const result = parent
      ? await dialog.showOpenDialog(parent, { properties: ['openDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory'] });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  } catch {
    return null;
  }
}

function secretStatus(settings: SettingsStore): LocalToolSecretsStatus {
  return { minimaxApiKey: Boolean(settings.getSecrets().minimaxApiKey) };
}

export interface IpcDependencies {
  settings: SettingsStore;
  profiles: ProfileStore;
  drivers: DriverRegistry;
  runtime: RuntimeManager;
  tabs: DesktopTabManager;
  approvals: ApprovalBroker;
  bootstrap: () => BootstrapConfig;
  info: () => DesktopInfo;
  window: () => BrowserWindow | null;
  reloadWindow: () => void;
  refreshTray: () => void;
  openLogs: () => Promise<void>;
  exportLogs: () => Promise<string>;
  isTrustedWebUrl: (url?: string | null) => boolean;
  isFallbackUrl: (url?: string | null) => boolean;
  refreshTrustedOrigins: () => void;
  fallbackState: () => DesktopFallbackState;
  retryRemote: () => void;
  setServerFromFallback: (origin: string) => Promise<void>;
}

export function registerIpc(deps: IpcDependencies): void {
  const senderUrl = (event: IpcMainEvent | IpcMainInvokeEvent): string => {
    try {
      return event.senderFrame?.url || event.sender.getURL() || '';
    } catch {
      return '';
    }
  };
  const senderWindow = (
    event: IpcMainEvent | IpcMainInvokeEvent,
  ): BrowserWindow | null => {
    try {
      const win = BrowserWindow.fromWebContents(event.sender);
      return win && !win.isDestroyed() ? win : null;
    } catch {
      return null;
    }
  };
  const senderWindowId = (
    event: IpcMainEvent | IpcMainInvokeEvent,
  ): number | null => senderWindow(event)?.id ?? null;
  const trustedHandle = (
    channel: string,
    listener: (event: IpcMainInvokeEvent, ...args: any[]) => unknown,
  ): void => {
    ipcMain.handle(channel, (event, ...args) => {
      if (!deps.isTrustedWebUrl(senderUrl(event))) {
        throw new Error('Untrusted IPC sender');
      }
      return listener(event, ...args);
    });
  };
  const fallbackHandle = (
    channel: string,
    listener: (event: IpcMainInvokeEvent, ...args: any[]) => unknown,
  ): void => {
    ipcMain.handle(channel, (event, ...args) => {
      if (!deps.isFallbackUrl(senderUrl(event))) {
        throw new Error('Untrusted fallback IPC sender');
      }
      return listener(event, ...args);
    });
  };

  ipcMain.on(IPC.bootstrap, (event) => {
    event.returnValue = deps.isTrustedWebUrl(senderUrl(event))
      ? { ...deps.bootstrap(), windowId: senderWindowId(event) ?? undefined }
      : null;
  });

  fallbackHandle(IPC.fallbackState, () => deps.fallbackState());
  fallbackHandle(IPC.fallbackRetry, () => {
    deps.retryRemote();
  });
  fallbackHandle(IPC.fallbackSetServer, async (_event, raw: unknown) => {
    const origin = normalizeServerUrl(z.string().min(1).parse(raw));
    await deps.setServerFromFallback(origin);
  });
  fallbackHandle(IPC.fallbackOpenLogs, () => deps.openLogs());
  fallbackHandle(IPC.fallbackQuit, () => {
    app.quit();
  });

  trustedHandle(IPC.info, () => deps.info());
  trustedHandle(IPC.settingsGet, () => deps.settings.get());

  trustedHandle(IPC.settingsUpdate, async (_event, raw: unknown) => {
    const patch = settingsPatchSchema.parse(raw) as Partial<DesktopSettings>;
    if (patch.serverUrl) patch.serverUrl = normalizeServerUrl(patch.serverUrl);
    if (patch.webOrigin) patch.webOrigin = normalizeServerUrl(patch.webOrigin);
    const before = deps.settings.get();
    const next = await deps.settings.update(patch);
    deps.refreshTrustedOrigins();
    applyLoginItem(next);
    if (before.language !== next.language) {
      deps.refreshTray();
    }
    if (patch.localTools) {
      await deps.runtime.syncLocalTools();
    }
    if (patch.deviceName) {
      await deps.runtime.syncDeviceProfile();
    }
    if (patch.browser) {
      deps.tabs.notifyBrowserInsightsChanged('metrics');
    }
    if (before.serverUrl !== next.serverUrl || before.webOrigin !== next.webOrigin) {
      await deps.runtime.restart();
      await deps.tabs.restart().catch(() => undefined);
      deps.reloadWindow();
    }
    return next;
  });

  trustedHandle(IPC.settingsTest, (_event, raw: unknown) => testConnection(raw));

  trustedHandle(IPC.settingsPickDirectory, () => pickDirectory(deps.window));

  trustedHandle(IPC.runtimeStatus, () => deps.runtime.getStatus());

  trustedHandle(IPC.runtimeConfigure, async (_event, raw: unknown) => {
    const input = configureSchema.parse(raw) as RuntimeConfigureInput;
    const serverUrl = normalizeServerUrl(input.serverUrl);
    await deps.settings.update({
      serverUrl,
      webOrigin: serverUrl,
      ...(input.runtimeName ? { runtimeName: input.runtimeName } : {}),
    });
    deps.refreshTrustedOrigins();
    const connectionId = input.connectionId;
    const connectionToken = input.connectionToken;
    if (!connectionId || !connectionToken) {
      throw new Error('connection credentials are required');
    }
    const deviceId = input.deviceId ?? deps.settings.getDeviceId(serverUrl);
    const deviceToken = input.deviceToken ?? deps.settings.getDeviceToken(serverUrl);
    if (!deviceId || !deviceToken) {
      throw new Error('device and connection credentials are required');
    }
    await deps.settings.setRuntimeBinding(
      deviceId,
      deviceToken,
      connectionId,
      connectionToken,
      serverUrl,
      input.ownerUserId,
    );
    await deps.runtime.restart();
    await deps.tabs.restart().catch(() => undefined);
    return deps.runtime.getStatus();
  });

  trustedHandle(IPC.runtimeReconnect, async () => {
    await deps.runtime.reconnect();
    return deps.runtime.getStatus();
  });

  trustedHandle(IPC.runtimePause, () => deps.runtime.pause());
  trustedHandle(IPC.runtimeResume, () => deps.runtime.resume());
  trustedHandle(IPC.driversDetect, () => deps.runtime.detectDrivers());
  trustedHandle(IPC.driversModels, (_event, kind: unknown) =>
    deps.drivers.listModels(z.enum(['OPENCODE', 'CODEX']).parse(kind)),
  );

  trustedHandle(IPC.profilesList, () => deps.profiles.list());
  trustedHandle(IPC.profilesSave, async (_event, raw: unknown) => {
    const profile = profileSchema.parse(raw) as AgentProfile;
    return deps.profiles.save(profile);
  });
  trustedHandle(IPC.profilesRemove, async (_event, agentId: unknown) => {
    const id = z.number().int().positive().parse(agentId);
    return deps.profiles.remove(id);
  });
  trustedHandle(IPC.profilesPickWorkspace, () => pickDirectory(deps.window));

  trustedHandle(IPC.tasksList, () => deps.runtime.listTasks());
  trustedHandle(IPC.taskCancel, async (_event, taskId: unknown) => {
    const id = z.number().int().positive().parse(taskId);
    await deps.runtime.cancelTask(id);
  });

  trustedHandle(IPC.approvalsList, () => deps.approvals.list());
  trustedHandle(IPC.approvalRespond, (_event, raw: unknown) => {
    const parsed = approvalSchema.parse(raw) as {
      id: string;
      decision: ApprovalDecision;
    };
    deps.approvals.respond(parsed.id, parsed.decision);
  });

  trustedHandle(IPC.localToolsOpenWorkspace, async () => {
    const root = localWorkspaceRoot(deps.settings.get());
    await mkdir(root, { recursive: true });
    await shell.openPath(root);
    return root;
  });

  trustedHandle(IPC.localToolsListApplications, async () => listInstalledApplications());

  trustedHandle(IPC.localToolsSecrets, () => secretStatus(deps.settings));

  trustedHandle(IPC.localToolsSetMinimaxKey, async (_event, raw: unknown) => {
    const key = minimaxKeySchema.parse(raw);
    await deps.settings.updateSecrets({
      minimaxApiKey: key && key.trim() ? key.trim() : undefined,
    });
    return secretStatus(deps.settings);
  });

  trustedHandle(IPC.clipboardWriteText, (_event, raw: unknown) => {
    const text = z.string().max(5_000_000).parse(raw);
    clipboard.writeText(text);
    return true;
  });

  trustedHandle(IPC.logsOpen, () => deps.openLogs());
  trustedHandle(IPC.logsExport, () => deps.exportLogs());

  // ---- desktop tabs / embedded browser ----
  const tabIdSchema = z.string().min(1).max(100);
  const boundsSchema = z.object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().min(0),
    height: z.number().finite().min(0),
  });
  const optionalSessionIdSchema = z.number().int().positive().optional();
  trustedHandle(IPC.tabsList, (_event, raw: unknown) =>
    deps.tabs.listTabs(optionalSessionIdSchema.parse(raw ?? undefined)),
  );
  trustedHandle(IPC.tabsActive, (_event, raw: unknown) =>
    deps.tabs.active(optionalSessionIdSchema.parse(raw ?? undefined)),
  );
  trustedHandle(IPC.tabsActiveBySession, () => deps.tabs.activeBySession());
  trustedHandle(IPC.tabsCreateBrowser, (event, raw: unknown) => {
    const opts = (raw ?? {}) as { url?: string; sessionId?: number | null };
    return deps.tabs.createBrowserTab({
      url: typeof opts.url === 'string' ? opts.url : undefined,
      sessionId:
        opts.sessionId != null && Number.isInteger(opts.sessionId) && opts.sessionId > 0
          ? opts.sessionId
          : null,
      sourceWindowId: senderWindowId(event),
    });
  });
  trustedHandle(IPC.tabsCreateLocalFile, (event) =>
    deps.tabs.createLocalFileTab(senderWindowId(event)),
  );
  trustedHandle(IPC.tabsCreateLocalDirectory, (event) =>
    deps.tabs.createLocalDirectoryTab(senderWindowId(event)),
  );
  trustedHandle(IPC.tabsOpenWorkspaceDirectory, (event, raw: unknown) =>
    deps.tabs.openWorkspaceDirectoryTab(
      senderWindowId(event),
      optionalSessionIdSchema.parse(raw ?? undefined),
    ),
  );
  trustedHandle(IPC.tabsShowAddMenu, () => {
    const win = deps.window();
    if (!win || win.isDestroyed()) return;
    const labels = browserMenuLabels(deps.settings.get().language);
    // Native menu stays above the embedded WebContentsView; a DOM dropdown would be hidden by it.
    const menu = Menu.buildFromTemplate([
      {
        label: labels.newTab,
        click: () => void deps.tabs.createBrowserTab().catch(() => undefined),
      },
      {
        label: labels.openDirectory,
        click: () => void deps.tabs.createLocalDirectoryTab().catch(() => undefined),
      },
    ]);
    menu.popup({ window: win });
  });
  trustedHandle(IPC.tabsActivate, (event, raw: unknown, sessionId: unknown) =>
    deps.tabs.activateTab(
      tabIdSchema.parse(raw),
      senderWindowId(event),
      optionalSessionIdSchema.parse(sessionId ?? undefined),
    ),
  );
  trustedHandle(IPC.tabsClose, (event, raw: unknown, sessionId: unknown) =>
    deps.tabs.closeTab(
      tabIdSchema.parse(raw),
      senderWindowId(event),
      optionalSessionIdSchema.parse(sessionId ?? undefined),
    ),
  );
  trustedHandle(IPC.tabsReleaseSession, (event, raw: unknown) =>
    deps.tabs.releaseSession(
      z.number().int().positive().parse(raw),
      senderWindowId(event),
    ),
  );
  trustedHandle(IPC.tabsReset, () => deps.tabs.reset());
  trustedHandle(IPC.tabsSetBrowserBounds, (event, raw: unknown, sessionId: unknown) =>
    deps.tabs.setBrowserBounds(
      boundsSchema.parse(raw),
      senderWindow(event),
      sessionId == null ? undefined : optionalSessionIdSchema.parse(sessionId),
    ),
  );
  trustedHandle(IPC.tabsSetBrowserVisibility, (_event, raw: unknown) =>
    deps.tabs.setBrowserVisibility(z.boolean().parse(raw)));
  trustedHandle(IPC.tabsSetBrowserOcclusion, (_event, raw: unknown) =>
    deps.tabs.setBrowserOcclusion(z.boolean().parse(raw)));
  trustedHandle(IPC.taskbarSetWorking, (event, raw: unknown) => {
    const working = z.boolean().parse(raw);
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win || win.isDestroyed()) return;
    if (working) {
      win.setProgressBar(2, { mode: 'indeterminate' });
    } else {
      win.setProgressBar(-1);
    }
  });
  trustedHandle(IPC.browserNavigate, (_event, tabId: unknown, url: unknown) =>
    deps.tabs.navigate(tabIdSchema.parse(tabId), z.string().min(1).max(4096).parse(url)));
  trustedHandle(IPC.browserBack, (_event, tabId: unknown) => deps.tabs.back(tabIdSchema.parse(tabId)));
  trustedHandle(IPC.browserForward, (_event, tabId: unknown) => deps.tabs.forward(tabIdSchema.parse(tabId)));
  trustedHandle(IPC.browserReload, (_event, tabId: unknown) => deps.tabs.reload(tabIdSchema.parse(tabId)));
  trustedHandle(IPC.browserStop, (_event, tabId: unknown) => deps.tabs.stop(tabIdSchema.parse(tabId)));
  const historyQuerySchema = z.object({
    keyword: z.string().max(500).optional(),
    deviceId: z.number().int().positive().optional(),
    limit: z.number().int().min(1).max(100).optional(),
  });
  const bookmarkQuerySchema = z.object({
    keyword: z.string().max(500).optional(),
    folder: z.string().max(128).optional(),
  });
  trustedHandle(IPC.browserHistory, (_event, raw: unknown) =>
    deps.tabs.listHistory(historyQuerySchema.parse(raw ?? {})));
  trustedHandle(IPC.browserDeleteHistory, (_event, raw: unknown) =>
    deps.tabs.deleteHistory(z.string().min(1).max(100).parse(raw)));
  trustedHandle(IPC.browserClearHistory, (_event, raw: unknown) =>
    deps.tabs.clearHistory(z.number().finite().optional().parse(raw ?? undefined)));
  trustedHandle(IPC.browserBookmarks, (_event, raw: unknown) =>
    deps.tabs.listBookmarks(bookmarkQuerySchema.parse(raw ?? {})));
  trustedHandle(IPC.browserAddBookmark, (_event, raw: unknown) => {
    const entry = z.object({
      url: z.string().min(1).max(4096),
      title: z.string().optional(),
      faviconUrl: z.string().optional(),
      folder: z.string().optional(),
      clientBookmarkId: z.string().optional(),
    }).parse(raw);
    return deps.tabs.addBookmark(entry);
  });
  trustedHandle(IPC.browserDeleteBookmark, (_event, raw: unknown) =>
    deps.tabs.deleteBookmark(z.string().min(1).max(100).parse(raw)));
  trustedHandle(IPC.browserInsightsInfo, () => {
    const settings = deps.settings.get();
    const info = deps.info();
    const runtime = deps.runtime.getStatus();
    const identity = deps.tabs.browserDeviceIdentity();
    return {
      appVersion: info.appVersion,
      electronVersion: info.electronVersion,
      platform: info.platform,
      arch: info.arch,
      serverUrl: settings.serverUrl,
      webOrigin: settings.webOrigin,
      deviceId: identity.deviceId,
      deviceName: identity.deviceName,
      connectionId: info.connectionId,
      ownerUserId: info.ownerUserId,
      configured: info.configured,
      deviceConfigured: info.deviceConfigured,
      connectionConfigured: info.connectionConfigured,
      runtimeState: runtime.state,
      connectionOnline: runtime.connectionOnline,
      connectionName: runtime.connectionName,
      toolAuthorization: runtime.toolAuthorization,
    };
  });
  trustedHandle(IPC.browserMetricsGet, () => deps.tabs.getBrowserMetrics());
  const metricVerdictSchema = z.object({
    t: z.number().finite(),
    commandId: z.string().max(200),
    verdict: z.enum(['correct', 'wrong_element', 'no_effect']).nullable(),
  });
  trustedHandle(IPC.browserMetricsVerdict, (_event, raw: unknown) => {
    const input = metricVerdictSchema.parse(raw);
    return deps.tabs.setBrowserMetricVerdict(input.t, input.commandId, input.verdict);
  });
  trustedHandle(IPC.browserMetricsClear, () => deps.tabs.clearBrowserMetrics());
  trustedHandle(IPC.browserMetricsExport, () => deps.tabs.exportBrowserMetrics());
  trustedHandle(IPC.browserLogsGet, () => deps.tabs.getBrowserLogs());
  trustedHandle(IPC.browserLogsClear, () => deps.tabs.clearBrowserLogs());
  trustedHandle(IPC.filesUrl, (_event, raw: unknown) => {
    const fileId = z.string().min(1).max(100).parse(raw);
    return `as-local-file://file/${encodeURIComponent(fileId)}`;
  });
  trustedHandle(IPC.filesOpen, async (_event, raw: unknown) => {
    const fileId = z.string().min(1).max(100).parse(raw);
    await deps.tabs.openFileExternally(fileId);
  });
  const directoryQuerySchema = z.object({
    directoryId: z.string().min(1).max(100),
    relativePath: z.string().max(4_096).optional(),
  });
  trustedHandle(IPC.filesListDirectory, (_event, raw: unknown) => {
    const query = directoryQuerySchema.parse(raw ?? {});
    return deps.tabs.listDirectory(query.directoryId, query.relativePath);
  });
  trustedHandle(IPC.filesSearchDirectory, (_event, raw: unknown) => {
    const query = z.object({
      directoryId: z.string().min(1).max(100),
      keyword: z.string().min(1).max(200),
    }).parse(raw ?? {});
    return deps.tabs.searchDirectory(query.directoryId, query.keyword);
  });
}

function browserMenuLabels(language: DesktopSettings['language']): { newTab: string; openDirectory: string } {
  return getDesktopMessages(
    resolveDesktopLocale(language, app.getLocale()),
  ).browserMenu;
}

function applyLoginItem(settings: DesktopSettings): void {
  if (process.platform === 'linux') return;
  app.setLoginItemSettings({ openAtLogin: settings.startAtLogin });
}
