import { mkdir } from 'node:fs/promises';
import { app, dialog, ipcMain, shell } from 'electron';
import type { BrowserWindow } from 'electron';
import { z } from 'zod';
import type {
  AgentProfile,
  ApprovalDecision,
  BootstrapConfig,
  ConnectionTestResult,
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
});

const configureSchema = z.object({
  serverUrl: z.string().min(1),
  deviceId: z.number().int().positive().optional(),
  deviceToken: z.string().min(1).optional(),
  connectionId: z.number().int().positive().optional(),
  connectionToken: z.string().min(1).optional(),
  runtimeName: z.string().min(1).optional(),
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
  approvals: ApprovalBroker;
  bootstrap: () => BootstrapConfig;
  info: () => DesktopInfo;
  window: () => BrowserWindow | null;
  reloadWindow: () => void;
  openLogs: () => Promise<void>;
  exportLogs: () => Promise<string>;
}

export function registerIpc(deps: IpcDependencies): void {
  ipcMain.on(IPC.bootstrap, (event) => {
    event.returnValue = deps.bootstrap();
  });

  ipcMain.handle(IPC.info, () => deps.info());
  ipcMain.handle(IPC.settingsGet, () => deps.settings.get());

  ipcMain.handle(IPC.settingsUpdate, async (_event, raw: unknown) => {
    const patch = settingsPatchSchema.parse(raw) as Partial<DesktopSettings>;
    if (patch.serverUrl) patch.serverUrl = normalizeServerUrl(patch.serverUrl);
    if (patch.webOrigin) patch.webOrigin = normalizeServerUrl(patch.webOrigin);
    const before = deps.settings.get();
    const next = await deps.settings.update(patch);
    applyLoginItem(next);
    if (patch.localTools) {
      await deps.runtime.syncLocalTools();
    }
    if (patch.deviceName) {
      await deps.runtime.syncDeviceProfile();
    }
    if (before.serverUrl !== next.serverUrl || before.webOrigin !== next.webOrigin) {
      await deps.runtime.restart();
      deps.reloadWindow();
    }
    return next;
  });

  ipcMain.handle(IPC.settingsTest, (_event, raw: unknown) => testConnection(raw));

  ipcMain.handle(IPC.settingsPickDirectory, () => pickDirectory(deps.window));

  ipcMain.handle(IPC.runtimeStatus, () => deps.runtime.getStatus());

  ipcMain.handle(IPC.runtimeConfigure, async (_event, raw: unknown) => {
    const input = configureSchema.parse(raw) as RuntimeConfigureInput;
    const serverUrl = normalizeServerUrl(input.serverUrl);
    await deps.settings.update({
      serverUrl,
      webOrigin: serverUrl,
      ...(input.runtimeName ? { runtimeName: input.runtimeName } : {}),
    });
    const deviceId = input.deviceId ?? deps.settings.getDeviceId(serverUrl);
    const deviceToken = input.deviceToken ?? deps.settings.getDeviceToken(serverUrl);
    const connectionId = input.connectionId ?? deps.settings.getConnectionId(serverUrl);
    const connectionToken =
      input.connectionToken ?? deps.settings.getConnectionToken(serverUrl);
    if (!deviceId || !deviceToken || !connectionId || !connectionToken) {
      throw new Error('device and connection credentials are required');
    }
    await deps.settings.setRuntimeBinding(
      deviceId,
      deviceToken,
      connectionId,
      connectionToken,
      serverUrl,
    );
    await deps.runtime.restart();
    return deps.runtime.getStatus();
  });

  ipcMain.handle(IPC.runtimeReconnect, async () => {
    await deps.runtime.reconnect();
    return deps.runtime.getStatus();
  });

  ipcMain.handle(IPC.runtimePause, () => deps.runtime.pause());
  ipcMain.handle(IPC.runtimeResume, () => deps.runtime.resume());
  ipcMain.handle(IPC.driversDetect, () => deps.runtime.detectDrivers());
  ipcMain.handle(IPC.driversModels, (_event, kind: unknown) =>
    deps.drivers.listModels(z.enum(['OPENCODE', 'CODEX']).parse(kind)),
  );

  ipcMain.handle(IPC.profilesList, () => deps.profiles.list());
  ipcMain.handle(IPC.profilesSave, async (_event, raw: unknown) => {
    const profile = profileSchema.parse(raw) as AgentProfile;
    return deps.profiles.save(profile);
  });
  ipcMain.handle(IPC.profilesRemove, async (_event, agentId: unknown) => {
    const id = z.number().int().positive().parse(agentId);
    return deps.profiles.remove(id);
  });
  ipcMain.handle(IPC.profilesPickWorkspace, () => pickDirectory(deps.window));

  ipcMain.handle(IPC.tasksList, () => deps.runtime.listTasks());
  ipcMain.handle(IPC.taskCancel, async (_event, taskId: unknown) => {
    const id = z.number().int().positive().parse(taskId);
    await deps.runtime.cancelTask(id);
  });

  ipcMain.handle(IPC.approvalsList, () => deps.approvals.list());
  ipcMain.handle(IPC.approvalRespond, (_event, raw: unknown) => {
    const parsed = approvalSchema.parse(raw) as {
      id: string;
      decision: ApprovalDecision;
    };
    deps.approvals.respond(parsed.id, parsed.decision);
  });

  ipcMain.handle(IPC.localToolsOpenWorkspace, async () => {
    const root = localWorkspaceRoot(deps.settings.get());
    await mkdir(root, { recursive: true });
    await shell.openPath(root);
    return root;
  });

  ipcMain.handle(IPC.localToolsListApplications, async () => listInstalledApplications());

  ipcMain.handle(IPC.localToolsSecrets, () => secretStatus(deps.settings));

  ipcMain.handle(IPC.localToolsSetMinimaxKey, async (_event, raw: unknown) => {
    const key = minimaxKeySchema.parse(raw);
    await deps.settings.updateSecrets({
      minimaxApiKey: key && key.trim() ? key.trim() : undefined,
    });
    return secretStatus(deps.settings);
  });

  ipcMain.handle(IPC.logsOpen, () => deps.openLogs());
  ipcMain.handle(IPC.logsExport, () => deps.exportLogs());
}

function applyLoginItem(settings: DesktopSettings): void {
  if (process.platform === 'linux') return;
  app.setLoginItemSettings({ openAtLogin: settings.startAtLogin });
}
