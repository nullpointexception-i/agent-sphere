import { safeStorage } from 'electron';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { paths } from './paths';
import type { DesktopEnvironment, DesktopSettings } from '../../shared/types';

export interface DesktopSecrets {
  /** Legacy flat connection token; migrated into connectionTokens on load. */
  connectionToken?: string;
  /** Connection token per normalized server origin; authenticates task/tool/SSE APIs. */
  connectionTokens?: Record<string, string>;
  /** Device token per normalized server origin; authenticates device-level APIs. */
  deviceTokens?: Record<string, string>;
  /** Optional MiniMax API key used by local media tools. */
  minimaxApiKey?: string;
}

export const DEFAULT_SERVER_URL =
  process.env.AS_DEFAULT_SERVER_URL || 'https://as.buukle.top';

/** Keep a short list: enough to jump between local and online, not a full history. */
export const MAX_RECENT_SERVERS = 5;

/**
 * Normalize a user-entered server address to its origin.
 * Drops trailing slashes and any path so every lookup uses the same storage key.
 */
export function normalizeServerUrl(value: string): string {
  const url = new URL(value.trim());
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('server URL must start with http:// or https://');
  }
  return url.origin;
}

export function pushRecentServer(
  origin: string,
  recent: string[] | undefined,
): string[] {
  return [origin, ...(recent ?? []).filter((item) => item !== origin)].slice(
    0,
    MAX_RECENT_SERVERS,
  );
}

/**
 * Local videos, audio and screenshots live here. The cloud never stores these
 * files, only an opaque artifact reference.
 */
export function localWorkspaceRoot(settings: DesktopSettings): string {
  const configured = settings.localTools?.workspaceRoot?.trim();
  return configured ? configured : path.join(paths.userData(), 'workspace');
}

function defaultSettings(): DesktopSettings {
  return {
    serverUrl: DEFAULT_SERVER_URL,
    webOrigin: DEFAULT_SERVER_URL,
    deviceKey: randomUUID(),
    environments: {},
    recentServers: [DEFAULT_SERVER_URL],
    runtimeName: process.env.COMPUTERNAME || process.env.HOSTNAME || 'AgentSphere Desktop',
    deviceName: process.env.COMPUTERNAME || process.env.HOSTNAME || 'AgentSphere Desktop',
    language: 'system',
    startAtLogin: false,
    closeToTray: true,
    maxConcurrentTasks: 2,
    taskTimeoutSec: 600,
    approvalTimeoutSec: 300,
    autoApprove: {
      readOnly: true,
      network: false,
      fileWrite: false,
      shell: false,
    },
    localTools: {
      enabled: false,
      shellEnabled: false,
      computerEnabled: false,
      mediaEnabled: false,
      allowedApps: [],
      artifactTtlHours: 168,
      maxArtifacts: 200,
      maxArtifactBytes: 2 * 1024 * 1024 * 1024,
      rateLimitPerMinute: 60,
      maxConcurrentJobs: 2,
    },
    telemetryEnabled: false,
  };
}

async function atomicWrite(file: string, data: string | Buffer): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, file);
}

export class SettingsStore {
  private settings: DesktopSettings = defaultSettings();
  private secrets: DesktopSecrets = {};

  async load(): Promise<void> {
    let storedDeviceKey: string | undefined;
    try {
      const raw = JSON.parse(await readFile(paths.settingsFile(), 'utf8')) as Partial<DesktopSettings>;
      storedDeviceKey = raw.deviceKey;
      const defaults = defaultSettings();
      this.settings = {
        ...defaults,
        ...raw,
        environments: { ...(raw.environments ?? {}) },
        recentServers: [...(raw.recentServers ?? defaults.recentServers ?? [])],
        autoApprove: {
          ...defaults.autoApprove,
          ...(raw.autoApprove ?? {}),
        },
        localTools: {
          ...defaults.localTools,
          ...(raw.localTools ?? {}),
        },
      };
      if (!this.settings.deviceName || !this.settings.deviceName.trim()) {
        this.settings.deviceName = defaults.deviceName;
      }
      if (!this.settings.approvalTimeoutSec || this.settings.approvalTimeoutSec < 180) {
        // Older builds defaulted to 120s, which is too short once the approval
        // prompt lives behind a hidden window.
        this.settings.approvalTimeoutSec = defaults.approvalTimeoutSec;
      }
    } catch {
      this.settings = defaultSettings();
    }

    // Older installs have no device key; persist one so the backend can keep
    // one runtime per physical device across restarts.
    if (!storedDeviceKey) {
      this.settings.deviceKey = randomUUID();
      await atomicWrite(paths.settingsFile(), JSON.stringify(this.settings, null, 2));
    }

    try {
      const encrypted = await readFile(paths.secretsFile());
      if (safeStorage.isEncryptionAvailable()) {
        this.secrets = JSON.parse(safeStorage.decryptString(encrypted)) as DesktopSecrets;
      } else {
        this.secrets = JSON.parse(encrypted.toString('utf8')) as DesktopSecrets;
      }
    } catch {
      this.secrets = {};
    }

    await this.migrateBindings();
  }

  /**
   * Move the pre-environment flat binding onto the active server so upgrading users
   * keep their runtime without re-binding.
   */
  private async migrateBindings(): Promise<void> {
    const origin = this.activeOrigin();
    let settingsChanged = false;
    let secretsChanged = false;

    if (this.settings.connectionId && !this.settings.environments?.[origin]?.connectionId) {
      this.settings.environments = {
        ...(this.settings.environments ?? {}),
        [origin]: { connectionId: this.settings.connectionId },
      };
      settingsChanged = true;
    }
    if (!(this.settings.recentServers ?? []).includes(origin)) {
      this.settings.recentServers = pushRecentServer(
        origin,
        this.settings.recentServers,
      );
      settingsChanged = true;
    }
    if (this.secrets.connectionToken && !this.secrets.connectionTokens?.[origin]) {
      this.secrets.connectionTokens = {
        ...(this.secrets.connectionTokens ?? {}),
        [origin]: this.secrets.connectionToken,
      };
      this.secrets.connectionToken = undefined;
      secretsChanged = true;
    }

    if (settingsChanged) {
      await atomicWrite(paths.settingsFile(), JSON.stringify(this.settings, null, 2));
    }
    if (secretsChanged) {
      await this.writeSecrets();
    }
  }

  get(): DesktopSettings {
    return this.settings;
  }

  getSecrets(): DesktopSecrets {
    return this.secrets;
  }

  activeOrigin(): string {
    try {
      return normalizeServerUrl(this.settings.serverUrl);
    } catch {
      return DEFAULT_SERVER_URL;
    }
  }

  getConnectionId(origin: string = this.activeOrigin()): number | undefined {
    const scoped = this.settings.environments?.[origin]?.connectionId;
    if (scoped !== undefined) return scoped;
    return origin === this.activeOrigin() ? this.settings.connectionId : undefined;
  }

  getDeviceId(origin: string = this.activeOrigin()): number | undefined {
    const scoped = this.settings.environments?.[origin]?.deviceId;
    if (scoped !== undefined) return scoped;
    return origin === this.activeOrigin() ? this.settings.deviceId : undefined;
  }

  getConnectionToken(origin: string = this.activeOrigin()): string | undefined {
    return this.secrets.connectionTokens?.[origin];
  }

  getDeviceToken(origin: string = this.activeOrigin()): string | undefined {
    return this.secrets.deviceTokens?.[origin];
  }

  recentServers(): string[] {
    return this.settings.recentServers ?? [];
  }

  isDeviceConfigured(): boolean {
    return Boolean(
      this.settings.serverUrl && this.getDeviceId() && this.getDeviceToken(),
    );
  }

  isConfigured(): boolean {
    return Boolean(
      this.settings.serverUrl &&
        this.getDeviceId() &&
        this.getDeviceToken() &&
        this.getConnectionId() &&
        this.getConnectionToken(),
    );
  }

  async update(patch: Partial<DesktopSettings>): Promise<DesktopSettings> {
    const next: DesktopSettings = {
      ...this.settings,
      ...patch,
      environments: { ...(this.settings.environments ?? {}) },
      recentServers: [...(this.settings.recentServers ?? [])],
      autoApprove: {
        ...this.settings.autoApprove,
        ...(patch.autoApprove ?? {}),
      },
      localTools: {
        ...this.settings.localTools,
        ...(patch.localTools ?? {}),
      },
    };
    if (patch.serverUrl) {
      const origin = normalizeServerUrl(patch.serverUrl);
      next.serverUrl = origin;
      next.webOrigin = patch.webOrigin
        ? normalizeServerUrl(patch.webOrigin)
        : origin;
      next.recentServers = pushRecentServer(origin, next.recentServers);
      next.deviceId = next.environments?.[origin]?.deviceId;
      next.connectionId = next.environments?.[origin]?.connectionId;
    } else if (patch.webOrigin) {
      next.webOrigin = normalizeServerUrl(patch.webOrigin);
    }
    if (!next.webOrigin) next.webOrigin = next.serverUrl;
    this.settings = next;
    await atomicWrite(paths.settingsFile(), JSON.stringify(next, null, 2));
    return next;
  }

  /**
   * Bind a runtime to the given server. Each environment keeps its own id/token so
   * switching servers does not clobber the other one.
   */
  async setRuntimeBinding(
    deviceId: number,
    deviceToken: string,
    connectionId: number,
    connectionToken: string,
    origin: string = this.activeOrigin(),
  ): Promise<void> {
    const environments: Record<string, DesktopEnvironment> = {
      ...(this.settings.environments ?? {}),
      [origin]: { deviceId, connectionId },
    };
    this.settings = {
      ...this.settings,
      deviceId,
      connectionId,
      environments,
      recentServers: pushRecentServer(origin, this.settings.recentServers),
    };
    await atomicWrite(paths.settingsFile(), JSON.stringify(this.settings, null, 2));
    await this.writeSecrets({
      deviceTokens: {
        ...(this.secrets.deviceTokens ?? {}),
        [origin]: deviceToken,
      },
      connectionTokens: {
        ...(this.secrets.connectionTokens ?? {}),
        [origin]: connectionToken,
      },
    });
  }

  async updateSecrets(patch: Partial<DesktopSecrets>): Promise<void> {
    this.secrets = { ...this.secrets, ...patch };
    await this.writeSecrets();
  }

  private async writeSecrets(patch?: Partial<DesktopSecrets>): Promise<void> {
    if (patch) {
      this.secrets = { ...this.secrets, ...patch };
    }
    const json = JSON.stringify(this.secrets);
    const payload = safeStorage.isEncryptionAvailable()
      ? safeStorage.encryptString(json)
      : Buffer.from(json, 'utf8');
    await atomicWrite(paths.secretsFile(), payload);
  }
}
