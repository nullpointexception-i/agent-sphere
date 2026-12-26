import { BrowserWindow, Notification, app, powerMonitor, shell } from 'electron';
import { access, cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import type {
  BootstrapConfig,
  DesktopInfo,
  RuntimeStatus,
  TaskView,
} from '../shared/types';
import { paths } from './config/paths';
import { ProfileStore } from './config/profiles';
import { SettingsStore } from './config/settings';
import { DriverRegistry } from './runtime/drivers/registry';
import { ApprovalBroker } from './runtime/approval';
import { RuntimeManager } from './runtime/manager';
import { LocalApiClient } from './api/client';
import { createMainWindow } from './windows/mainWindow';
import { type TrayController, createTray } from './windows/tray';
import { type UpdaterController, createUpdater } from './update/updater';
import { registerIpc } from './ipc';
import { DesktopTabManager } from './tabs/DesktopTabManager';
import { browserProfileDirectoryName } from './browser/BrowserIdentity';
import { resolveDesktopLocale } from './i18n/desktopMessages';
import { IPC } from './ipc/channels';
import { logger } from './logging/logger';

/** Default console landing route; use the full web console shell on desktop. */
export const DEFAULT_CONSOLE_PATH = '/chat';

export class AppController {
  private readonly settings = new SettingsStore();
  private readonly profiles = new ProfileStore();
  private drivers!: DriverRegistry;
  private approvals!: ApprovalBroker;
  private runtime!: RuntimeManager;
  private tabs!: DesktopTabManager;
  private window: BrowserWindow | null = null;
  private tray: TrayController | null = null;
  private updater: UpdaterController | null = null;
  private quitting = false;

  async start(): Promise<void> {
    await this.settings.load();
    await this.profiles.load();
    await migrateLegacyBrowserProfile(this.settings);

    this.drivers = new DriverRegistry(this.settings);
    const api = new LocalApiClient(this.settings);
    this.approvals = new ApprovalBroker(this.settings, (request) => {
      this.send(IPC.eventApproval, request);
      if (Notification.isSupported()) {
        const notification = new Notification({
          title: request.title,
          body: request.detail.slice(0, 200),
        });
        notification.on('click', () => {
          this.show();
          this.send(IPC.eventApprovalOpen, { id: request.id });
        });
        notification.show();
      }
    }, {
      create: async (request) => {
        const record = await api.createApproval({
          runId: request.taskId,
          scope: request.allowPermanent ? 'SESSION' : 'ONCE',
          toolCalls: [{
            callId: request.id,
            toolRef: request.kind,
            toolName: request.kind,
            displayName: request.title,
            arguments: JSON.stringify({ detail: request.detail, app: request.app }),
            approvalScope: request.allowPermanent ? 'SESSION' : 'ONCE',
            pending: true,
          }],
        });
        return record?.approvalId ?? null;
      },
      decide: async (approvalId, decisions, status) => {
        await api.decideApproval(approvalId, decisions, status);
      },
      status: async (approvalId) => {
        const record = await api.approvalStatus(approvalId);
        return record ? { status: record.status, decisions: record.decisions } : null;
      },
    });
    this.runtime = new RuntimeManager(
      {
        api,
        settings: this.settings,
        profiles: this.profiles,
        drivers: this.drivers,
        approvals: this.approvals,
      },
      (status) => this.onRuntimeStatus(status),
      (task) => this.send(IPC.eventTask, task),
      (chunk) => this.send(IPC.eventChunk, chunk),
    );

    this.tabs = new DesktopTabManager({
      api,
      settings: this.settings,
      window: () => this.window,
      events: (state) => this.send(IPC.eventTabs, state),
      dataChanged: (kind) => this.send(IPC.eventBrowserData, kind),
    });

    registerIpc({
      settings: this.settings,
      profiles: this.profiles,
      drivers: this.drivers,
      runtime: this.runtime,
      tabs: this.tabs,
      approvals: this.approvals,
      bootstrap: () => this.bootstrap(),
      info: () => this.info(),
      window: () => this.window,
      reloadWindow: () => this.loadHome(),
      refreshTray: () => this.tray?.refresh(),
      openLogs: async () => {
        await shell.openPath(paths.logsDir());
      },
      exportLogs: () => this.exportLogs(),
    });

    this.window = createMainWindow(DEFAULT_CONSOLE_PATH);
    this.window.on('close', (event) => {
      if (!this.quitting && this.settings.get().closeToTray) {
        event.preventDefault();
        this.window?.hide();
      }
    });
    this.window.on('closed', () => {
      this.window = null;
    });

    this.updater = createUpdater(() => this.window);

    this.tray = createTray({
      getLanguage: () => this.settings.get().language,
      onOpen: () => this.show(),
      onTogglePause: () => this.togglePause(),
      onReconnect: () => void this.runtime.reconnect(),
      onOpenLogs: () => {
        void shell.openPath(paths.logsDir());
      },
      onCheckUpdates: () => void this.updater?.check(true),
      onQuit: () => app.quit(),
    });

    powerMonitor.on('resume', () => void this.runtime.reconnect());
    powerMonitor.on('unlock-screen', () => void this.runtime.reconnect());

    applyLoginItem(this.settings.get().startAtLogin);
    void this.runtime.start();
    this.tabs.start();
    logger.info(`AgentSphere Desktop ${app.getVersion()} started`);
  }

  show(): void {
    if (!this.window) {
      this.window = createMainWindow(DEFAULT_CONSOLE_PATH);
    }
    if (this.window.isMinimized()) this.window.restore();
    this.window.show();
    this.window.focus();
  }

  prepareQuit(): void {
    this.quitting = true;
  }

  private loadHome(): void {
    if (!this.window || this.window.isDestroyed()) return;
    const devUrl = process.env.AS_DEV_URL;
    void this.window.loadURL(
      devUrl
        ? `${devUrl.replace(/\/+$/, '')}${DEFAULT_CONSOLE_PATH}`
        : `app://bundle${DEFAULT_CONSOLE_PATH}`,
    );
  }

  dispose(): void {
    this.quitting = true;
    this.updater?.dispose();
    this.runtime?.dispose();
    this.tabs?.dispose();
    this.tray?.destroy();
  }

  private bootstrap(): BootstrapConfig {
    const settings = this.settings.get();
    const origin = settings.serverUrl.replace(/\/+$/, '');
    return {
      desktop: true,
      apiOrigin: origin,
      webOrigin: settings.webOrigin || origin,
      appVersion: app.getVersion(),
      platform: process.platform,
      configured: this.settings.isConfigured(),
      locale: resolveDesktopLocale(settings.language, app.getLocale()),
    };
  }

  private info(): DesktopInfo {
    const settings = this.settings.get();
    return {
      appVersion: app.getVersion(),
      electronVersion: process.versions.electron ?? '',
      platform: process.platform,
      arch: process.arch,
      serverUrl: settings.serverUrl,
      connectionId: this.settings.getConnectionId(),
      ownerUserId: this.settings.getOwnerUserId(),
      configured: this.settings.isConfigured(),
      deviceConfigured: this.settings.isDeviceConfigured(),
      connectionConfigured: this.settings.isConnectionConfigured(),
    };
  }

  private onRuntimeStatus(status: RuntimeStatus): void {
    this.tray?.update(status);
    this.send(IPC.eventRuntime, status);
  }

  private send(channel: string, payload: TaskView | RuntimeStatus | unknown): void {
    if (!this.window || this.window.isDestroyed()) return;
    if (this.window.webContents.isDestroyed()) return;
    this.window.webContents.send(channel, payload);
  }

  private togglePause(): void {
    const status = this.runtime.getStatus();
    if (status.state === 'PAUSED') this.runtime.resume();
    else this.runtime.pause();
  }

  private async exportLogs(): Promise<string> {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const target = path.join(paths.diagnosticsDir(), stamp);
    await mkdir(target, { recursive: true });
    await cp(paths.logsDir(), path.join(target, 'logs'), { recursive: true }).catch(() => undefined);
    await cp(paths.settingsFile(), path.join(target, 'settings.json')).catch(() => undefined);
    logger.info(`diagnostics exported to ${target}`);
    return target;
  }
}

/** Copies the legacy connection-id keyed browser partition once so existing logins survive the upgrade. */
async function migrateLegacyBrowserProfile(settings: SettingsStore): Promise<void> {
  const current = settings.get();
  const connectionId = settings.getConnectionId();
  if (!current.deviceKey || connectionId == null) return;
  const partitionsDir = path.join(paths.userData(), 'Partitions');
  const source = path.join(partitionsDir, browserProfileDirectoryName(undefined, connectionId));
  const target = path.join(partitionsDir, browserProfileDirectoryName(current.deviceKey, connectionId));
  try {
    await access(target);
    return;
  } catch {
    // target profile does not exist yet
  }
  try {
    await access(source);
  } catch {
    return;
  }
  try {
    await cp(source, target, { recursive: true });
    logger.info(`Migrated legacy embedded browser profile: ${source} -> ${target}`);
  } catch (error) {
    logger.warn(`Legacy embedded browser profile migration failed: ${String(error)}`);
  }
}

function applyLoginItem(openAtLogin: boolean): void {
  if (process.platform === 'linux') return;
  app.setLoginItemSettings({ openAtLogin });
}
