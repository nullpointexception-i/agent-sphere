import { mkdir } from 'node:fs/promises';
import type { SettingsStore } from '../config/settings';
import { localWorkspaceRoot } from '../config/settings';
import { logger } from '../logging/logger';
import type { ApprovalBroker } from '../runtime/approval';
import type { ApprovalCategory } from '../../shared/types';
import {
  shellManifest,
  shellBackgroundManifest,
  SHELL_TOOL_NAME,
  SHELL_BACKGROUND_TOOL_NAME,
  computerManifest,
  COMPUTER_TOOL_NAME,
  videoGenerateManifest,
  videoEditManifest,
  ttsManifest,
  jobManifest,
  VIDEO_GENERATE_TOOL_NAME,
  VIDEO_EDIT_TOOL_NAME,
  TTS_TOOL_NAME,
  JOB_TOOL_NAME,
} from './registry';
import { LocalArtifactRegistry } from './artifacts';
import { LocalJobRegistry } from './jobs';
import { LocalRateLimiter } from './rate-limit';
import { executeShell, ShellExecutionControl } from './shell';
import { executeComputer } from './computer';
import { executeMedia } from './media';
import { appKey, findAllowedApp } from './apps';
import { ActiveProcessStore } from './processes';
import type { ArtifactUploadResult, LocalToolCall, LocalToolContext, LocalToolManifest, LocalToolResult } from './types';

const DEFAULT_ALLOWED_COMMANDS = [
  'python',
  'python3',
  'node',
  'npm',
  'git',
  'ffmpeg',
  'ffprobe',
];

const DEFAULT_TIMEOUT_SEC = 60;
const DEFAULT_RATE_LIMIT_PER_MINUTE = 60;
const DEFAULT_MAX_CONCURRENT_JOBS = 2;

function fail(call: LocalToolCall, code: string, message: string): LocalToolResult {
  return {
    commandId: call.commandId,
    runId: call.runId,
    status: 'FAILED',
    errorCode: code,
    errorMessage: message,
  };
}

interface ActiveShellExecution {
  commandId: string;
  control: ShellExecutionControl;
  abort: () => void;
}

export class LocalToolExecutor {
  private readonly artifacts: LocalArtifactRegistry;
  private readonly jobs: LocalJobRegistry;
  private readonly processStore = new ActiveProcessStore();
  private readonly activeShells = new Map<number, Set<ActiveShellExecution>>();
  private readonly rateLimiter = new LocalRateLimiter();
  private readonly sessionApprovals = new Set<string>();

  constructor(
    private readonly deps: {
      settings: SettingsStore;
      approvals: ApprovalBroker;
      isToolAuthorized: () => boolean;
      uploadArtifact: (
        base64: string,
        contentType: string,
        fileName: string,
      ) => Promise<ArtifactUploadResult>;
      notifyBackgrounded?: (call: LocalToolCall, summary: string) => Promise<void>;
      reportStaleProcesses?: (
        entries: Array<{ commandId: string; runId: number }>,
      ) => Promise<void>;
    },
  ) {
    this.jobs = new LocalJobRegistry(
      () => this.deps.settings.get().localTools.maxConcurrentJobs ?? DEFAULT_MAX_CONCURRENT_JOBS,
    );
    this.artifacts = new LocalArtifactRegistry(
      () => this.workspaceRoot(),
      () => {
        const config = this.deps.settings.get().localTools;
        return {
          ttlHours: config.artifactTtlHours ?? 168,
          maxEntries: config.maxArtifacts ?? 200,
          maxBytes: config.maxArtifactBytes ?? 2 * 1024 * 1024 * 1024,
        };
      },
    );
    setTimeout(() => {
      void this.processStore.cleanupStale().then((stale) => {
        if (stale.length && this.deps.reportStaleProcesses) {
          void this.deps.reportStaleProcesses(stale).catch((error) => {
            logger.warn(`Failed to report stale local processes: ${String(error)}`);
          });
        }
      });
    }, 0);
  }

  private workspaceRoot(): string {
    return localWorkspaceRoot(this.deps.settings.get());
  }

  manifests(): LocalToolManifest[] {
    const config = this.deps.settings.get().localTools;
    if (!config?.enabled) {
      return [];
    }
    const tools: LocalToolManifest[] = [];
    if (config.shellEnabled) {
      tools.push(shellManifest(), shellBackgroundManifest());
    }
    if (config.computerEnabled) {
      tools.push(computerManifest());
    }
    if (config.mediaEnabled) {
      tools.push(videoGenerateManifest(), videoEditManifest(), ttsManifest(), jobManifest());
    }
    return tools;
  }

  async execute(call: LocalToolCall): Promise<LocalToolResult> {
    const config = this.deps.settings.get().localTools;
    if (!config?.enabled) {
      return fail(call, 'local_tools_disabled', 'local tools are disabled on this runtime');
    }
    const workspaceRoot = this.workspaceRoot();
    const limitPerMinute = config.rateLimitPerMinute ?? DEFAULT_RATE_LIMIT_PER_MINUTE;
    if (!this.rateLimiter.tryAcquire(call.toolName, limitPerMinute)) {
      return fail(
        call,
        'rate_limited',
        `${call.toolName} exceeded ${limitPerMinute} calls per minute; retry shortly`,
      );
    }
    try {
      await mkdir(workspaceRoot, { recursive: true });
    } catch (error) {
      logger.warn(`local tool workspace unavailable: ${String(error)}`);
      return fail(call, 'workspace_unavailable', 'workspace directory is not available');
    }
    const isShellTool = call.toolName === SHELL_TOOL_NAME
      || call.toolName === SHELL_BACKGROUND_TOOL_NAME;
    const isBackgroundShell = call.toolName === SHELL_BACKGROUND_TOOL_NAME || call.async;
    const configuredTimeout = config.timeoutSec && config.timeoutSec > 0
      ? config.timeoutSec : DEFAULT_TIMEOUT_SEC;
    const callTimeout = call.timeoutSec && call.timeoutSec > 0 ? call.timeoutSec : configuredTimeout;
    const context: LocalToolContext = {
      workspaceRoot,
      allowedCommands: config.allowedCommands?.length
        ? config.allowedCommands
        : DEFAULT_ALLOWED_COMMANDS,
      allowedApps: config.allowedApps ?? [],
      timeoutSec: isBackgroundShell ? callTimeout : Math.min(configuredTimeout, callTimeout),
      artifacts: this.artifacts,
      jobs: this.jobs,
      ffmpegPath: config.ffmpegPath,
      ffprobePath: config.ffprobePath,
      minimaxApiBase: config.minimaxApiBase,
      minimaxVideoModel: config.minimaxVideoModel,
      minimaxApiKey: process.env.MINIMAX_API_KEY
        || this.deps.settings.getSecrets().minimaxApiKey,
      uploadArtifact: this.deps.uploadArtifact,
      notifyBackgrounded: this.deps.notifyBackgrounded
        ? (summary) => this.deps.notifyBackgrounded!(call, summary)
        : undefined,
    };

    if (isShellTool) {
      const controller = new AbortController();
      const control = new ShellExecutionControl(isBackgroundShell);
      const entry: ActiveShellExecution = {
        commandId: call.commandId,
        control,
        abort: () => controller.abort(),
      };
      this.registerShell(call.runId, entry);
      context.signal = controller.signal;
      try {
        return await this.executeShell(call, config, context, control);
      } finally {
        this.unregisterShell(call.runId, entry);
      }
    }
    if (call.toolName === COMPUTER_TOOL_NAME) {
      return this.executeComputer(call, config, context);
    }
    if ([VIDEO_GENERATE_TOOL_NAME, VIDEO_EDIT_TOOL_NAME, TTS_TOOL_NAME, JOB_TOOL_NAME]
      .includes(call.toolName)) {
      return this.executeMediaTool(call, config, context);
    }
    return fail(call, 'local_tool_unknown', `unknown local tool: ${call.toolName}`);
  }

  private async approved(
    taskId: number,
    kind: string,
    category: ApprovalCategory,
    title: string,
    detail: string,
    command?: string,
    cwd?: string,
  ): Promise<boolean> {
    if (this.deps.isToolAuthorized()) {
      logger.info(`local tool authorized by device policy: ${kind}`);
      return true;
    }
    if (this.sessionApprovals.has(kind)) {
      return true;
    }
    const decision = await this.deps.approvals.request({
      taskId,
      kind,
      category,
      title,
      detail,
      command,
      cwd,
    });
    if (decision === 'decline' || decision === 'cancel') {
      return false;
    }
    if (decision === 'acceptForSession') {
      this.sessionApprovals.add(kind);
    }
    return true;
  }

  private registerShell(runId: number, entry: ActiveShellExecution): void {
    const set = this.activeShells.get(runId) ?? new Set<ActiveShellExecution>();
    set.add(entry);
    this.activeShells.set(runId, set);
  }

  private unregisterShell(runId: number, entry: ActiveShellExecution): void {
    const set = this.activeShells.get(runId);
    if (!set) return;
    set.delete(entry);
    if (!set.size) this.activeShells.delete(runId);
  }

  async cancel(runId: number, commandId?: string): Promise<boolean> {
    let cancelled = false;
    const entries = this.activeShells.get(runId);
    if (entries) {
      for (const entry of [...entries]) {
        if (commandId && entry.commandId !== commandId) continue;
        entry.abort();
        cancelled = true;
      }
    }
    const mediaCancelled = await this.jobs.cancelByRunId(runId);
    return cancelled || mediaCancelled;
  }

  async detachToBackground(runId: number, commandId?: string): Promise<boolean> {
    const entries = this.activeShells.get(runId);
    if (!entries) return false;
    let changed = false;
    for (const entry of entries) {
      if (commandId && entry.commandId !== commandId) continue;
      entry.control.detach();
      changed = true;
    }
    return changed;
  }

  private async executeShell(
    call: LocalToolCall,
    config: NonNullable<ReturnType<SettingsStore['get']>['localTools']>,
    context: LocalToolContext,
    control: ShellExecutionControl,
  ): Promise<LocalToolResult> {
    if (!config.shellEnabled) {
      return fail(call, 'local_shell_disabled', 'local shell is disabled on this runtime');
    }
    let argv: string[] = [];
    try {
      const args = JSON.parse(call.argumentsJson || '{}') as { argv?: unknown };
      argv = Array.isArray(args.argv)
        ? args.argv.filter((item): item is string => typeof item === 'string')
        : [];
    } catch {
      return fail(call, 'invalid_arguments', 'arguments must be a JSON object');
    }

    const approved = await this.approved(
      call.agentRunId ?? call.runId,
      'local_tool.shell',
      'shell',
      'Run a local command',
      argv.length > 0 ? argv.join(' ') : '(invalid arguments)',
      argv.join(' '),
      config.workspaceRoot,
    );
    if (!approved) {
      return fail(call, 'approval_denied', 'local shell command was not approved');
    }
    if (context.signal?.aborted) {
      return {
        commandId: call.commandId,
        runId: call.runId,
        status: 'CANCELLED',
        errorCode: 'shell_cancelled',
        errorMessage: 'command cancelled by user',
      };
    }
    return executeShell(call, context, control, this.processStore);
  }

  private async executeComputer(
    call: LocalToolCall,
    config: NonNullable<ReturnType<SettingsStore['get']>['localTools']>,
    context: LocalToolContext,
  ): Promise<LocalToolResult> {
    if (!config.computerEnabled) {
      return fail(call, 'local_computer_disabled', 'local computer is disabled on this runtime');
    }
    let action = '';
    let app: unknown;
    try {
      const args = JSON.parse(call.argumentsJson || '{}') as { action?: unknown; app?: unknown };
      action = typeof args.action === 'string' ? args.action : '';
      app = args.app;
    } catch {
      return fail(call, 'invalid_arguments', 'arguments must be a JSON object');
    }
    if (action === 'launchApp') {
      return this.executeLaunchApp(call, config, context, app);
    }
    const readOnly = ['screenshot', 'observe', 'listWindows', 'activeWindow'].includes(action);
    const approved = await this.approved(
      call.agentRunId ?? call.runId,
      `local_tool.computer.${action || 'unknown'}`,
      readOnly ? 'read' : 'input',
      readOnly ? 'Observe the local desktop' : `Control the local desktop: ${action}`,
      action ? `action=${action}` : '(invalid arguments)',
      undefined,
      config.workspaceRoot,
    );
    if (!approved) {
      return fail(call, 'approval_denied', 'local computer action was not approved');
    }
    context.allowActiveInput = true;
    return executeComputer(call, context);
  }

  private async executeLaunchApp(
    call: LocalToolCall,
    config: NonNullable<ReturnType<SettingsStore['get']>['localTools']>,
    context: LocalToolContext,
    app: unknown,
  ): Promise<LocalToolResult> {
    if (typeof app !== 'string' || !app.trim()) {
      return fail(call, 'invalid_arguments', 'app is required');
    }
    const requested = app.trim();
    const key = appKey(requested);
    const sessionKey = `local_tool.computer.launchApp:${key}`;
    let allowed = findAllowedApp(config.allowedApps, requested);
    const alreadyAllowed = Boolean(allowed);

    // A device-wide authorization covers launching applications too; the
    // allowlist still applies when the device is back to per-call approval.
    if (!allowed && this.deps.isToolAuthorized()) {
      logger.info(`launchApp authorized by device policy: requested=${requested}`);
      allowed = requested;
    }

    if (!allowed && !this.sessionApprovals.has(sessionKey)) {
      const decision = await this.deps.approvals.request({
        taskId: call.agentRunId ?? call.runId,
        kind: sessionKey,
        category: 'input',
        title: 'Allow launching this application?',
        detail: `The agent wants to start "${requested}" on this computer.`,
        app: { name: requested, executable: key },
        allowPermanent: true,
      });
      if (decision === 'decline' || decision === 'cancel') {
        return fail(call, 'app_denied', `user did not allow launching ${requested}`);
      }
      if (decision === 'acceptForSession') {
        this.sessionApprovals.add(sessionKey);
      }
      if (decision === 'acceptAlways') {
        const current = this.deps.settings.get().localTools;
        const allowedApps = [...new Set([...(current.allowedApps ?? []), requested])];
        await this.deps.settings.update({ localTools: { ...current, allowedApps } });
        config.allowedApps = allowedApps;
      }
      allowed = requested;
    }

    if (!allowed) {
      allowed = requested;
    }
    context.allowedApps = [...new Set([...(context.allowedApps ?? []), allowed])];
    context.allowActiveInput = true;

    // Already-allowlisted apps still use the normal desktop approval.
    if (alreadyAllowed) {
      const approved = await this.approved(
        call.agentRunId ?? call.runId,
        sessionKey,
        'input',
        'Launch a local application',
        `app=${requested}`,
        undefined,
        config.workspaceRoot,
      );
      if (!approved) {
        return fail(call, 'approval_denied', `launching ${requested} was not approved`);
      }
    }
    return executeComputer(call, context);
  }

  private async executeMediaTool(
    call: LocalToolCall,
    config: NonNullable<ReturnType<SettingsStore['get']>['localTools']>,
    context: LocalToolContext,
  ): Promise<LocalToolResult> {
    if (!config.mediaEnabled) {
      return fail(call, 'local_media_disabled', 'local media tools are disabled on this runtime');
    }
    let action = '';
    try {
      const args = JSON.parse(call.argumentsJson || '{}') as {
        action?: unknown;
        operation?: unknown;
      };
      action = typeof args.operation === 'string'
        ? args.operation
        : typeof args.action === 'string' ? args.action : '';
    } catch {
      return fail(call, 'invalid_arguments', 'arguments must be a JSON object');
    }
    const readOnly = call.toolName === VIDEO_EDIT_TOOL_NAME
      ? action === 'probe'
      : call.toolName === JOB_TOOL_NAME && action !== 'cancel';
    const approved = await this.approved(
      call.agentRunId ?? call.runId,
      `local_tool.${call.toolName}.${action || 'run'}`,
      readOnly ? 'read' : 'input',
      readOnly ? 'Inspect local media' : `Run local media: ${call.toolName}`,
      action ? `action=${action}` : call.toolName,
      undefined,
      config.workspaceRoot,
    );
    if (!approved) {
      return fail(call, 'approval_denied', 'local media action was not approved');
    }
    return executeMedia(call, context);
  }
}
