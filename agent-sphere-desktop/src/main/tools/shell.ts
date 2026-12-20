import { spawn } from 'node:child_process';
import path from 'node:path';
import type { LocalToolCall, LocalToolContext, LocalToolResult } from './types';
import {
  ActiveProcessStore,
  collectDescendants,
  collectProcessGroup,
  collectWmiSpawned,
  isProcessAlive,
  killProcessTree,
  snapshotProcesses,
} from './processes';

const MAX_OUTPUT_CHARS = 64 * 1024;
const TRACK_INTERVAL_MS = 500;
const PROMOTED_LEFTOVER_SUMMARY =
  'Command exited but left running processes; promoted to a session background task';
const PROMOTED_TIMEOUT_SUMMARY =
  'Command exceeded the foreground timeout; promoted to a session background task';

interface ShellArguments {
  argv?: unknown;
  cwd?: unknown;
  timeoutSec?: unknown;
  env?: unknown;
}

/** Mutable live state of one shell execution: detach keeps a foreground command alive as a background job. */
export class ShellExecutionControl {
  private background: boolean;
  private readonly detachListeners = new Set<() => void>();

  constructor(background: boolean) {
    this.background = background;
  }

  isBackground(): boolean {
    return this.background;
  }

  detach(): void {
    if (this.background) return;
    this.background = true;
    for (const listener of [...this.detachListeners]) listener();
  }

  onDetach(listener: () => void): () => void {
    if (this.background) {
      listener();
      return () => {};
    }
    this.detachListeners.add(listener);
    return () => this.detachListeners.delete(listener);
  }
}

function fail(call: LocalToolCall, code: string, message: string): LocalToolResult {
  return {
    commandId: call.commandId,
    runId: call.runId,
    status: 'FAILED',
    errorCode: code,
    errorMessage: message,
  };
}

function normalizeExecutable(value: string): string {
  const base = path.basename(value).toLowerCase();
  return base.endsWith('.exe') ? base.slice(0, -4) : base;
}

function resolveCwd(call: LocalToolCall, context: LocalToolContext, cwd: unknown): string | null {
  const root = path.resolve(context.workspaceRoot);
  const target = typeof cwd === 'string' && cwd.trim()
    ? path.resolve(root, cwd.trim())
    : root;
  if (target !== root && !target.startsWith(root + path.sep)) {
    return null;
  }
  return target;
}

function parseArguments(call: LocalToolCall): ShellArguments | null {
  try {
    const parsed = JSON.parse(call.argumentsJson || '{}') as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as ShellArguments) : null;
  } catch {
    return null;
  }
}

export function executeShell(
  call: LocalToolCall,
  context: LocalToolContext,
  control: ShellExecutionControl,
  processStore?: ActiveProcessStore,
): Promise<LocalToolResult> {
  const args = parseArguments(call);
  if (!args) {
    return Promise.resolve(fail(call, 'invalid_arguments', 'arguments must be a JSON object'));
  }
  const argv = Array.isArray(args.argv)
    ? args.argv.filter((item): item is string => typeof item === 'string')
    : [];
  if (argv.length === 0 || argv.some((item) => item.includes('\0'))) {
    return Promise.resolve(fail(call, 'invalid_arguments', 'argv must be a non-empty string array'));
  }

  const executable = normalizeExecutable(argv[0]);
  const allowed = context.allowedCommands.map(normalizeExecutable);
  if (!allowed.includes(executable)) {
    return Promise.resolve(fail(call, 'command_not_allowed',
      `executable is not allowlisted: ${argv[0]}`));
  }

  const cwd = resolveCwd(call, context, args.cwd);
  if (!cwd) {
    return Promise.resolve(fail(call, 'path_outside_workspace',
      'cwd must stay inside the local tool workspace'));
  }

  const requestedTimeout = typeof args.timeoutSec === 'number' ? args.timeoutSec : context.timeoutSec;
  const timeoutSec = Math.max(1, Math.min(context.timeoutSec, 300, requestedTimeout));
  const extraEnv = args.env && typeof args.env === 'object'
    ? Object.fromEntries(Object.entries(args.env as Record<string, unknown>)
      .filter(([, value]) => typeof value === 'string')
      .map(([key, value]) => [key, value as string]))
    : {};
  const detached = process.platform !== 'win32';
  const isBackground = () => control.isBackground();
  const backgroundAtStart = isBackground();

  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let truncated = false;
    let settled = false;
    let cancelled = false;
    let trackedPids = new Set<number>();
    let lastPersisted = '';
    let snapshotBusy = false;
    let closeHandler: ((code: number | null) => void) | null = null;
    let timer: NodeJS.Timeout | undefined;
    let trackInterval: NodeJS.Timeout | undefined;
    let detachUnsubscribe = (): void => {};

    const startedAtMs = Date.now();
    let shellSessionId: number | undefined;
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      shell: false,
      windowsHide: true,
      detached,
      env: { ...process.env, ...extraEnv },
    });
    if (child.pid) {
      trackedPids.add(child.pid);
    }

    const finish = (result: LocalToolResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearInterval(trackInterval);
      detachUnsubscribe();
      if (context.signal) {
        context.signal.removeEventListener('abort', onAbort);
      }
      void processStore?.remove(call.commandId);
      resolve(result);
    };

    const persistTracked = async (): Promise<void> => {
      if (!processStore) return;
      const key = [...trackedPids].sort((a, b) => a - b).join(',');
      if (key === lastPersisted) return;
      lastPersisted = key;
      await processStore.record(call.commandId, call.runId, [...trackedPids]);
    };

    const refreshTracked = async (): Promise<void> => {
      if (!trackedPids.size) return;
      while (snapshotBusy) {
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
      if (!trackedPids.size) return;
      snapshotBusy = true;
      try {
        const snapshot = await snapshotProcesses();
        const descendants = collectDescendants(snapshot, trackedPids);
        if (detached && child.pid) {
          for (const pid of collectProcessGroup(snapshot, child.pid)) {
            descendants.add(pid);
          }
        }
        if (process.platform === 'win32') {
          const rootEntry = child.pid
            ? snapshot.find((entry) => entry.pid === child.pid)
            : undefined;
          if (rootEntry?.sessionId !== undefined) shellSessionId = rootEntry.sessionId;
          for (const pid of collectWmiSpawned(snapshot, startedAtMs, shellSessionId)) {
            descendants.add(pid);
          }
        }
        let changed = false;
        for (const pid of descendants) {
          if (!trackedPids.has(pid)) {
            trackedPids.add(pid);
            changed = true;
          }
        }
        const live = new Set<number>();
        for (const pid of trackedPids) {
          if (isProcessAlive(pid)) live.add(pid);
        }
        if (live.size !== trackedPids.size) {
          trackedPids = live;
          changed = true;
        }
        if (changed) await persistTracked();
      } finally {
        snapshotBusy = false;
      }
    };

    const liveDescendantPids = (): number[] => {
      const rootPid = child.pid;
      return [...trackedPids].filter((pid) => pid !== rootPid && isProcessAlive(pid));
    };

    const killAll = (): void => {
      if (child.pid) killProcessTree(child.pid, detached);
      for (const pid of [...trackedPids]) {
        if (pid !== child.pid && isProcessAlive(pid)) killProcessTree(pid);
      }
    };

    const onAbort = (): void => {
      if (settled) return;
      cancelled = true;
      killAll();
      serialiseAndFinish('CANCELLED', 'shell_cancelled', 'command cancelled by user', null);
    };
    context.signal?.addEventListener('abort', onAbort, { once: true });

    const serialiseAndFinish = (
      status: LocalToolResult['status'],
      errorCode: string | null,
      errorMessage: string | null,
      exitCode: number | null,
    ): void => {
      const resultJson = JSON.stringify({ exitCode, stdout, stderr, truncated });
      if (status === 'SUCCEEDED') {
        finish({
          commandId: call.commandId,
          runId: call.runId,
          status: 'SUCCEEDED',
          summary: 'command exited with code 0',
          resultJson,
        });
        return;
      }
      if (status === 'CANCELLED') {
        finish({
          commandId: call.commandId,
          runId: call.runId,
          status: 'CANCELLED',
          summary: errorMessage ?? 'command cancelled',
          errorCode: errorCode ?? 'shell_cancelled',
          errorMessage: errorMessage ?? 'command cancelled',
          resultJson,
        });
        return;
      }
      finish({
        commandId: call.commandId,
        runId: call.runId,
        status: 'FAILED',
        errorCode: errorCode ?? `shell_exit_${exitCode ?? 'unknown'}`,
        errorMessage: errorMessage ?? `command exited with code ${exitCode ?? 'unknown'}`,
        resultJson,
      });
    };

    let promotedToBackground = isBackground();
    const promoteToBackground = async (summary: string): Promise<void> => {
      if (settled || cancelled || promotedToBackground) return;
      promotedToBackground = true;
      control.detach();
      try {
        await context.notifyBackgrounded?.(summary);
      } catch {
        // Best effort: the backend timeout/cancel path still governs if the callback cannot be delivered.
      }
    };

    detachUnsubscribe = control.onDetach(() => {
      if (timer) clearTimeout(timer);
    });

    if (!backgroundAtStart) {
      timer = setTimeout(() => {
        if (settled || isBackground()) return;
        void promoteToBackground(PROMOTED_TIMEOUT_SUMMARY);
      }, timeoutSec * 1000);
    }

    trackInterval = setInterval(() => {
      if (settled) return;
      if (trackedPids.size && !snapshotBusy) void refreshTracked();
    }, TRACK_INTERVAL_MS);
    void persistTracked();
    void refreshTracked();

    const handleClose = async (code: number | null): Promise<void> => {
      if (settled || cancelled) return;
      await refreshTracked();
      const leftover = liveDescendantPids();
      if (leftover.length) {
        if (!isBackground()) {
          await promoteToBackground(PROMOTED_LEFTOVER_SUMMARY);
          if (settled || cancelled) return;
        }
        // A background launcher may exit while its server/worker children keep running.
        while (!settled && !cancelled && liveDescendantPids().length) {
          await new Promise((resolve) => setTimeout(resolve, TRACK_INTERVAL_MS));
          await refreshTracked();
        }
        if (settled || cancelled) return;
      }
      if (code === 0) {
        serialiseAndFinish('SUCCEEDED', null, null, code);
      } else {
        serialiseAndFinish('FAILED', `shell_exit_${code ?? 'unknown'}`,
          `command exited with code ${code ?? 'unknown'}`, code);
      }
    };

    closeHandler = (code) => {
      void handleClose(code);
    };

    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < MAX_OUTPUT_CHARS) {
        stdout += chunk.toString('utf8');
        if (stdout.length > MAX_OUTPUT_CHARS) {
          stdout = stdout.slice(0, MAX_OUTPUT_CHARS);
          truncated = true;
        }
      } else {
        truncated = true;
      }
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < MAX_OUTPUT_CHARS) {
        stderr += chunk.toString('utf8');
        if (stderr.length > MAX_OUTPUT_CHARS) {
          stderr = stderr.slice(0, MAX_OUTPUT_CHARS);
          truncated = true;
        }
      } else {
        truncated = true;
      }
    });

    child.on('error', (error) => {
      if (settled) return;
      finish(fail(call, 'spawn_failed', String(error)));
    });

    child.on('close', (code) => {
      if (closeHandler) closeHandler(code);
    });
  });
}
