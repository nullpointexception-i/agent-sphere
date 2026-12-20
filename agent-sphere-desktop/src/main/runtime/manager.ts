import { app } from 'electron';
import {
  STREAM_EVENT_TYPE,
  TOOL_AUTHORIZATION,
  TOOL_AUTHORIZATION_PAYLOAD_KEY,
  type DriverStatus,
  type RuntimeStatus,
  type TaskChunk,
  type TaskView,
  type ToolAuthorization,
} from '../../shared/types';
import type { SettingsStore } from '../config/settings';
import type { ProfileStore } from '../config/profiles';
import { ApiError, type LocalApiClient } from '../api/client';
import type { StreamEvent } from '../api/contracts';
import type { DriverRegistry } from './drivers/registry';
import type { ApprovalBroker } from './approval';
import { TaskRunner } from './runner';
import { TaskScheduler } from './queue';
import { LocalToolExecutor } from '../tools/executor';
import type { LocalToolCall, LocalToolResult } from '../tools/types';
import { logger } from '../logging/logger';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class RuntimeManager {
  private status: RuntimeStatus = {
    state: 'UNCONFIGURED',
    since: Date.now(),
    runningTasks: 0,
    driverStatus: [],
    deviceOnline: false,
    connectionOnline: false,
    toolAuthorization: TOOL_AUTHORIZATION.PROMPT,
  };
  private readonly tasks = new Map<number, TaskView>();
  private readonly runner: TaskRunner;
  private readonly scheduler: TaskScheduler;
  private readonly localTools: LocalToolExecutor;
  private heartbeatTimer?: NodeJS.Timeout;
  private deviceHeartbeatTimer?: NodeJS.Timeout;
  private pollTimer?: NodeJS.Timeout;
  private streamController?: AbortController;
  private reconnectTimer?: NodeJS.Timeout;
  private started = false;
  private heartbeatFailures = 0;
  private lastDeviceHeartbeatAt?: number;
  private lastConnectionHeartbeatAt?: number;
  private deviceLastSeenAt?: string;
  private connectionLastSeenAt?: string;
  private lastHeartbeatError?: string;
  private toolAuthorization: ToolAuthorization = TOOL_AUTHORIZATION.PROMPT;

  constructor(
    private readonly deps: {
      api: LocalApiClient;
      settings: SettingsStore;
      profiles: ProfileStore;
      drivers: DriverRegistry;
      approvals: ApprovalBroker;
    },
    private readonly emitRuntime: (status: RuntimeStatus) => void,
    private readonly emitTask: (task: TaskView) => void,
    private readonly emitChunk: (chunk: TaskChunk) => void,
  ) {
    this.runner = new TaskRunner(
      deps,
      (task) => this.upsertTask(task),
      (chunk) => this.emitChunk(chunk),
    );
    this.scheduler = new TaskScheduler(
      () => this.deps.settings.get().maxConcurrentTasks,
      (item) => this.runner.run(item),
    );
    this.localTools = new LocalToolExecutor({
      settings: deps.settings,
      approvals: deps.approvals,
      uploadArtifact: (base64, contentType, fileName) =>
        this.deps.api.uploadArtifact(base64, contentType, fileName),
      isToolAuthorized: () => this.toolAuthorization === TOOL_AUTHORIZATION.ALLOW_ALL,
      notifyBackgrounded: async (call, summary) => {
        const payload: LocalToolResult = {
          commandId: call.commandId,
          runId: call.runId,
          status: 'RUNNING',
          jobId: call.commandId,
          summary,
        };
        for (let attempt = 0; attempt < 2; attempt += 1) {
          try {
            await this.deps.api.toolCallback(payload);
            return;
          } catch (error) {
            if (attempt === 1) {
              logger.warn(
                `Local tool background promotion callback failed: commandId=${call.commandId} error=${String(error)}`,
              );
              return;
            }
            await delay(250);
          }
        }
      },
      reportStaleProcesses: async (entries) => {
        for (const entry of entries) {
          try {
            await this.deps.api.toolCallback({
              commandId: entry.commandId,
              runId: entry.runId,
              status: 'FAILED',
              errorCode: 'desktop_restarted',
              errorMessage: 'Desktop restarted before the local task completed',
              summary: 'Desktop restarted before the local task completed',
            });
          } catch (error) {
            logger.warn(
              `Stale local process callback failed: commandId=${entry.commandId} error=${String(error)}`,
            );
          }
        }
      },
    });
  }

  async start(): Promise<void> {
    if (this.started) return;
    this.started = true;
    if (!this.deps.settings.isDeviceConfigured()) {
      this.setStatus('UNCONFIGURED', 'Device is not configured');
      return;
    }
    this.startDeviceHeartbeat();
    if (!this.deps.settings.isConfigured()) {
      this.setStatus('OFFLINE', 'No runtime connection');
      return;
    }
    await this.connect();
  }

  async restart(): Promise<void> {
    this.stop();
    this.started = true;
    if (!this.deps.settings.isDeviceConfigured()) {
      this.setStatus('UNCONFIGURED', 'Device is not configured');
      return;
    }
    this.startDeviceHeartbeat();
    if (!this.deps.settings.isConfigured()) {
      this.setStatus('OFFLINE', 'No runtime connection');
      return;
    }
    await this.connect();
  }

  /** Recover heartbeat/SSE without clearing tasks or rotating tokens. */
  async reconnect(): Promise<void> {
    if (!this.started) {
      await this.start();
      return;
    }
    if (!this.deps.settings.isDeviceConfigured()) {
      this.setStatus('UNCONFIGURED', 'Device is not configured');
      return;
    }
    this.clearTimers();
    this.streamController?.abort();
    this.streamController = undefined;
    this.heartbeatFailures = 0;
    this.startDeviceHeartbeat();
    if (!this.deps.settings.isConfigured()) {
      this.setStatus('OFFLINE', 'No runtime connection');
      return;
    }
    this.setStatus('CONNECTING');
    await this.connect();
  }

  private clearTimers(): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (this.deviceHeartbeatTimer) clearInterval(this.deviceHeartbeatTimer);
    if (this.pollTimer) clearInterval(this.pollTimer);
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.heartbeatTimer = undefined;
    this.deviceHeartbeatTimer = undefined;
    this.pollTimer = undefined;
    this.reconnectTimer = undefined;
  }

  stop(): void {
    this.started = false;
    this.clearTimers();
    this.streamController?.abort();
    this.streamController = undefined;
    this.scheduler.clearPending();
  }

  getStatus(): RuntimeStatus {
    return {
      ...this.status,
      runningTasks: this.scheduler.runningIds().length,
      deviceOnline: this.status.deviceOnline,
      connectionOnline: this.status.connectionOnline,
      lastDeviceHeartbeatAt: this.lastDeviceHeartbeatAt,
      deviceLastSeenAt: this.deviceLastSeenAt,
      lastConnectionHeartbeatAt: this.lastConnectionHeartbeatAt,
      connectionLastSeenAt: this.connectionLastSeenAt,
      lastHeartbeatError: this.lastHeartbeatError,
      toolAuthorization: this.toolAuthorization,
    };
  }

  listTasks(): TaskView[] {
    return [...this.tasks.values()].sort(
      (left, right) => (right.startedAt ?? right.taskId) - (left.startedAt ?? left.taskId),
    );
  }

  async cancelTask(taskId: number): Promise<void> {
    await this.runner.cancel(taskId);
  }

  pause(): void {
    this.setStatus('PAUSED', 'Task intake paused');
    this.scheduler.clearPending();
  }

  resume(): void {
    if (!this.deps.settings.isConfigured()) {
      this.setStatus('UNCONFIGURED', 'Runtime is not configured');
      return;
    }
    this.setStatus('ONLINE');
    void this.heartbeat();
    this.startStream();
  }

  async detectDrivers(): Promise<DriverStatus[]> {
    const statuses = await this.deps.drivers.detectAll();
    this.status = { ...this.status, driverStatus: statuses };
    this.emitRuntime(this.getStatus());
    return statuses;
  }

  /** Re-publish manifests after the local-tool settings changed. */
  async syncLocalTools(): Promise<void> {
    await this.registerLocalTools();
  }

  /** Push a renamed device to the backend without reconnecting. */
  async syncDeviceProfile(): Promise<void> {
    await this.heartbeat();
  }

  private async connect(): Promise<void> {
    if (!this.started) return;
    this.setStatus('CONNECTING', 'Connecting to AgentSphere');
    try {
      const info = await this.deps.api.getDeviceConnection();
      logger.info(`device connection online: ${info.name} (${info.id})`);
      this.heartbeatFailures = 0;
      this.status = {
        ...this.status,
        connectionId: info.id,
        connectionName: info.name,
        connectionKind: info.connectionKind,
        connectionOnline: Boolean(info.online ?? true),
        connectionLastSeenAt: info.lastSeenAt,
        deviceId: info.deviceId ?? this.deps.settings.getDeviceId(),
      };
      this.setStatus('ONLINE');
      this.startDeviceHeartbeat();
      this.startHeartbeat();
      this.startStream();
      void this.registerLocalTools();
      void this.catchUp();
      void this.detectDrivers();
    } catch (error) {
      logger.warn(`runtime connect failed: ${String(error)}`);
      this.handleHeartbeatError(error);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (!this.started || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined;
      void this.connect();
    }, 5_000);
  }

  private startHeartbeat(): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    if (!this.pollTimer) {
      this.pollTimer = setInterval(() => {
        void this.catchUp();
      }, 60_000);
    }
    void this.heartbeat();
    this.heartbeatTimer = setInterval(() => {
      void this.heartbeat();
    }, 20_000);
  }

  private startDeviceHeartbeat(): void {
    if (this.deviceHeartbeatTimer) clearInterval(this.deviceHeartbeatTimer);
    void this.deviceHeartbeat();
    this.deviceHeartbeatTimer = setInterval(() => {
      void this.deviceHeartbeat();
    }, 20_000);
  }

  /** Device heartbeat: independent of the runtime connection. */
  private async deviceHeartbeat(): Promise<void> {
    if (!this.started) return;
    try {
      const device = await this.deps.api.deviceHeartbeat({
        appVersion: app.getVersion(),
        os: process.platform,
        arch: process.arch,
        name: this.deps.settings.get().deviceName,
      });
      this.lastDeviceHeartbeatAt = Date.now();
      this.deviceLastSeenAt = device.lastSeenAt;
      this.toolAuthorization = device.toolAuthorization === TOOL_AUTHORIZATION.ALLOW_ALL
        ? TOOL_AUTHORIZATION.ALLOW_ALL : TOOL_AUTHORIZATION.PROMPT;
      const connection = device.connections?.find(
        (item) => item.id === this.deps.settings.getConnectionId(),
      );
      this.status = {
        ...this.status,
        deviceId: device.id,
        deviceOnline: device.online,
        deviceLastSeenAt: device.lastSeenAt,
        toolAuthorization: this.toolAuthorization,
        connectionOnline: Boolean(connection?.online),
        connectionLastSeenAt: connection?.lastSeenAt,
      };
      if (!device.online && this.status.state === 'ONLINE') {
        this.setStatus('DEGRADED', 'Device heartbeat is stale');
      } else {
        this.emitRuntime(this.getStatus());
      }
    } catch (error) {
      logger.warn(`device heartbeat failed: ${String(error)}`);
      this.handleHeartbeatError(error);
    }
  }

  /** SSE is notification-only: recover tasks created while the stream was down. */
  private async catchUp(): Promise<void> {
    if (!this.started || this.status.state === 'PAUSED') return;
    try {
      const tasks = await this.deps.api.listTasks(['PENDING']);
      for (const task of tasks) {
        if (task.taskId) void this.acceptTask(task.taskId);
      }
    } catch (error) {
      logger.debug(`local task catch-up failed: ${String(error)}`);
    }
  }

  private async heartbeat(): Promise<void> {
    if (!this.started) return;
    try {
      const driver = this.currentDriver();
      const info = await this.deps.api.heartbeat({
        appVersion: app.getVersion(),
        os: process.platform,
        arch: process.arch,
        runningTaskIds: this.scheduler.runningIds(),
        name: this.deps.settings.get().deviceName,
        driverState: driver?.state,
        driverVersion: driver?.version,
        driverMessage: driver?.message,
      });
      this.heartbeatFailures = 0;
      this.lastHeartbeatError = undefined;
      this.lastConnectionHeartbeatAt = Date.now();
      this.connectionLastSeenAt = info.lastSeenAt;
      this.status = {
        ...this.status,
        connectionId: info.id,
        connectionName: info.name,
        connectionKind: info.connectionKind ?? this.status.connectionKind,
        connectionOnline: Boolean(info.online ?? true),
        connectionLastSeenAt: info.lastSeenAt,
      };
      if (info.online === false) {
        this.setStatus('DEGRADED', 'Connection heartbeat is stale');
      } else if (
        this.status.state === 'OFFLINE' ||
        this.status.state === 'DEGRADED' ||
        this.status.state === 'AUTH_FAILED'
      ) {
        this.setStatus('ONLINE');
        this.startStream();
      } else {
        this.emitRuntime(this.getStatus());
      }
    } catch (error) {
      this.handleHeartbeatError(error);
    }
  }

  private currentDriver(): DriverStatus | undefined {
    const kind = this.status.connectionKind;
    if (!kind) return undefined;
    return this.status.driverStatus.find((driver) => driver.kind === kind);
  }

  private handleHeartbeatError(error: unknown): void {
    this.lastHeartbeatError = error instanceof Error ? error.message : String(error);
    if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
      this.setStatus('AUTH_FAILED', 'Device credentials are invalid');
      return;
    }
    this.heartbeatFailures += 1;
    logger.warn(`heartbeat failed (${this.heartbeatFailures}): ${String(error)}`);
    if (this.heartbeatFailures >= 3) {
      this.setStatus('OFFLINE', 'Connection lost; retrying');
    } else {
      this.setStatus('DEGRADED', 'Heartbeat is delayed');
    }
  }

  private startStream(): void {
    if (this.streamController) return;
    const controller = new AbortController();
    this.streamController = controller;
    void this.streamLoop(controller);
  }

  private async streamLoop(controller: AbortController): Promise<void> {
    while (this.started && !controller.signal.aborted) {
      try {
        await this.deps.api.streamTasks((event) => this.onStreamEvent(event), controller.signal);
      } catch (error) {
        if (controller.signal.aborted) return;
        logger.warn(`task stream failed: ${String(error)}`);
        this.setStatus('OFFLINE', 'Connection lost; retrying');
      }
      await delay(5_000);
    }
    if (this.streamController === controller) {
      this.streamController = undefined;
    }
  }

  private onStreamEvent(event: StreamEvent): void {
    if (event.type === STREAM_EVENT_TYPE.TOOL_AUTHORIZATION_CHANGED) {
      const payload = event.payload as Record<string, unknown> | undefined;
      const value = payload?.[TOOL_AUTHORIZATION_PAYLOAD_KEY];
      if (value === TOOL_AUTHORIZATION.ALLOW_ALL || value === TOOL_AUTHORIZATION.PROMPT) {
        this.toolAuthorization = value;
        this.status = { ...this.status, toolAuthorization: value };
        this.emitRuntime(this.getStatus());
      }
      return;
    }
    if (event.type === 'approval_decided') {
      const payload = event.payload as { approvalId?: unknown } | undefined;
      const approvalId = typeof payload?.approvalId === 'string' ? payload.approvalId : '';
      if (approvalId) this.deps.approvals.notifyRemote(approvalId);
      return;
    }
    if (event.type === 'local_tool_call') {
      void this.handleLocalToolCall(event);
      return;
    }
    if (event.type === 'local_tool_cancel') {
      void this.handleLocalToolCancel(event);
      return;
    }
    if (event.type === 'local_tool_background') {
      void this.handleLocalToolBackground(event);
      return;
    }
    if (event.type !== 'task_ready') return;
    const taskId = Number(event.taskId);
    if (!Number.isFinite(taskId)) return;
    void this.acceptTask(taskId);
  }

  private async handleLocalToolCancel(event: StreamEvent): Promise<void> {
    const payload = event.payload as { runId?: unknown; commandId?: unknown } | undefined;
    const runId = Number(payload?.runId);
    if (!Number.isFinite(runId)) {
      logger.warn('ignoring malformed local_tool_cancel');
      return;
    }
    const commandId = typeof payload?.commandId === 'string' ? payload.commandId : undefined;
    await this.localTools.cancel(runId, commandId);
  }

  private async handleLocalToolBackground(event: StreamEvent): Promise<void> {
    const payload = event.payload as { runId?: unknown; commandId?: unknown } | undefined;
    const runId = Number(payload?.runId);
    if (!Number.isFinite(runId)) {
      logger.warn('ignoring malformed local_tool_background');
      return;
    }
    const commandId = typeof payload?.commandId === 'string' ? payload.commandId : undefined;
    await this.localTools.detachToBackground(runId, commandId);
  }

  private async registerLocalTools(): Promise<void> {
    const tools = this.localTools.manifests();
    try {
      await this.deps.api.registerTools(tools);
      logger.info(`local tools registered: ${tools.map((tool) => tool.name).join(',') || 'none'}`);
    } catch (error) {
      logger.warn(`local tool registration failed: ${String(error)}`);
    }
  }

  private async handleLocalToolCall(event: StreamEvent): Promise<void> {
    const call = event.payload as LocalToolCall | undefined;
    if (!call?.commandId || typeof call.runId !== 'number') {
      logger.warn('ignoring malformed local_tool_call');
      return;
    }
    let result: LocalToolResult;
    try {
      result = await this.localTools.execute(call);
    } catch (error) {
      result = {
        commandId: call.commandId,
        runId: call.runId,
        status: 'FAILED',
        errorCode: 'local_tool_error',
        errorMessage: String(error),
      };
    }
    try {
      await this.deps.api.toolCallback(result);
    } catch (error) {
      logger.warn(`local tool callback failed: ${String(error)}`);
    }
  }

  private async acceptTask(taskId: number): Promise<void> {
    if (!this.started || this.status.state === 'PAUSED') return;
    const existing = this.tasks.get(taskId);
    if (existing && !['FAILED', 'COMPLETED', 'CANCELLED'].includes(existing.status)) return;

    this.upsertTask({ taskId, status: 'RECEIVED' });
    try {
      const ack = await this.deps.api.ack(taskId);
      this.upsertTask({
        taskId,
        agentId: ack.task.agentId,
        agentName: ack.task.agentName,
        threadId: ack.task.thread.id,
        threadTitle: ack.task.thread.title,
        status: 'QUEUED',
      });
      this.scheduler.enqueue({ task: ack.task, leaseToken: ack.leaseToken });
    } catch (error) {
      logger.warn(`task ${taskId} ack failed: ${String(error)}`);
      this.upsertTask({
        taskId,
        status: 'FAILED',
        error: String(error),
        finishedAt: Date.now(),
      });
    }
  }

  private upsertTask(view: TaskView): void {
    const existing = this.tasks.get(view.taskId);
    const merged: TaskView = {
      ...existing,
      ...view,
      startedAt: existing?.startedAt ?? view.startedAt ?? (view.status === 'QUEUED' ? Date.now() : undefined),
    };
    this.tasks.set(view.taskId, merged);
    this.emitTask(merged);
    if (this.tasks.size > 200) {
      const completed = [...this.tasks.values()]
        .filter((task) => ['COMPLETED', 'FAILED', 'CANCELLED'].includes(task.status))
        .sort((left, right) => left.taskId - right.taskId);
      for (const task of completed.slice(0, completed.length - 100)) {
        this.tasks.delete(task.taskId);
      }
    }
  }

  private setStatus(state: RuntimeStatus['state'], message?: string): void {
    this.status = {
      ...this.status,
      state,
      message,
      since: Date.now(),
      runningTasks: this.scheduler.runningIds().length,
    };
    this.emitRuntime(this.getStatus());
  }

  dispose(): void {
    this.stop();
    this.deps.drivers.dispose();
  }
}
