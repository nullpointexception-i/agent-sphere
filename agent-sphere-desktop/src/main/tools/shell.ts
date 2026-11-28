import { spawn } from 'node:child_process';
import path from 'node:path';
import type { LocalToolCall, LocalToolContext, LocalToolResult } from './types';

const MAX_OUTPUT_CHARS = 64 * 1024;

interface ShellArguments {
  argv?: unknown;
  cwd?: unknown;
  timeoutSec?: unknown;
  env?: unknown;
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

function killTree(pid: number | undefined, detached: boolean): void {
  if (!pid) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/PID', String(pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    });
    return;
  }
  try {
    process.kill(-pid, 'SIGKILL');
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // already gone
    }
  }
}

export function executeShell(call: LocalToolCall, context: LocalToolContext): Promise<LocalToolResult> {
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

  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let truncated = false;
    let settled = false;
    const child = spawn(argv[0], argv.slice(1), {
      cwd,
      shell: false,
      windowsHide: true,
      detached,
      env: { ...process.env, ...extraEnv },
    });

    const finish = (result: LocalToolResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    const timer = setTimeout(() => {
      killTree(child.pid, detached);
      finish({
        ...fail(call, 'shell_timeout', `command timed out after ${timeoutSec}s`),
        resultJson: JSON.stringify({ exitCode: null, stdout, stderr, truncated }),
      });
    }, timeoutSec * 1000);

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
      finish(fail(call, 'spawn_failed', String(error)));
    });

    child.on('close', (code) => {
      const resultJson = JSON.stringify({ exitCode: code, stdout, stderr, truncated });
      if (code === 0) {
        finish({
          commandId: call.commandId,
          runId: call.runId,
          status: 'SUCCEEDED',
          summary: `command exited with code 0`,
          resultJson,
        });
      } else {
        finish({
          ...fail(call, `shell_exit_${code ?? 'unknown'}`, `command exited with code ${code ?? 'unknown'}`),
          resultJson,
        });
      }
    });
  });
}
