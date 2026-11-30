import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { clipboard, desktopCapturer, screen, shell } from 'electron';
import type { LocalToolCall, LocalToolContext, LocalToolResult } from './types';
import { findAllowedApp, normalizeApp } from './apps';
import { listInstalledApplications } from '../apps/registry';
import { logger } from '../logging/logger';
import {
  activeWindow,
  clickAt,
  focusWindow,
  listWindows,
  pressKeys,
  scrollAt,
  sensitiveWindow,
  userIdleMs,
} from './win32';

interface ComputerArguments {
  action?: unknown;
  x?: unknown;
  y?: unknown;
  button?: unknown;
  count?: unknown;
  dy?: unknown;
  text?: unknown;
  keys?: unknown;
  app?: unknown;
  title?: unknown;
  screenshotId?: unknown;
}

const USER_IDLE_MIN_MS = 1500;
const SCREENSHOT_MAX_AGE_MS = 5 * 60 * 1000;
let lastScreenshot: { id: string; at: number } | undefined;

const SENSITIVE_REASONS: Record<string, string> = {
  secure_desktop: 'the secure desktop is active',
  credential_window: 'a credential window is open',
  credential_process: 'a credential window is open',
  password_field: 'a password field has focus',
};

/**
 * Refuse to type or click into credential prompts and password fields. The
 * model must ask the person to finish sign-in by hand.
 */
async function requireNonSensitive(call: LocalToolCall): Promise<LocalToolResult | null> {
  try {
    const reason = await sensitiveWindow();
    if (!reason) return null;
    const label = SENSITIVE_REASONS[reason] ?? reason;
    return fail(call, 'sensitive_window',
      `${label}; ask the user to complete this step manually`);
  } catch {
    // detection is best effort; the idle guard still applies
    return null;
  }
}

async function requireUserIdle(call: LocalToolCall): Promise<LocalToolResult | null> {
  try {
    const idle = await userIdleMs();
    if (idle < USER_IDLE_MIN_MS) {
      return fail(call, 'user_active',
        'the user is using this computer; retry after they are idle');
    }
    return null;
  } catch {
    // idle detection is best effort; do not block on a probe failure
    return null;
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

function ok(call: LocalToolCall, body: Record<string, unknown>, summary: string): LocalToolResult {
  return {
    commandId: call.commandId,
    runId: call.runId,
    status: 'SUCCEEDED',
    summary,
    resultJson: JSON.stringify(body),
  };
}

function parseArgs(call: LocalToolCall): ComputerArguments {
  try {
    const parsed = JSON.parse(call.argumentsJson || '{}') as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as ComputerArguments) : {};
  } catch {
    return {};
  }
}

async function screenshot(call: LocalToolCall, context: LocalToolContext): Promise<LocalToolResult> {
  const display = screen.getPrimaryDisplay();
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.max(1, Math.round(display.size.width * display.scaleFactor)),
      height: Math.max(1, Math.round(display.size.height * display.scaleFactor)),
    },
  });
  const source = sources.find((item) => item.display_id === String(display.id)) ?? sources[0];
  if (!source) {
    return fail(call, 'no_display', 'no screen source is available');
  }
  const image = source.thumbnail;
  const size = image.getSize();
  const screenshotId = randomUUID();
  lastScreenshot = { id: screenshotId, at: Date.now() };
  const upload = await context.uploadArtifact(
    image.toPNG().toString('base64'),
    'image/png',
    'screenshot.png',
  );
  return ok(call, {
    data: {
      screenshot: {
        screenshotId,
        fileKey: upload.fileKey,
        width: size.width,
        height: size.height,
        scaleFactor: display.scaleFactor,
      },
    },
  }, `captured ${size.width}x${size.height} screenshot`);
}

async function launchApp(
  call: LocalToolCall,
  context: LocalToolContext,
  app: unknown,
): Promise<LocalToolResult> {
  if (typeof app !== 'string' || !app.trim()) {
    return fail(call, 'invalid_arguments', 'app is required');
  }
  const value = app.trim();
  const executable = normalizeApp(value);
  const allowed = findAllowedApp(context.allowedApps, value);
  if (!allowed) {
    return fail(call, 'app_not_allowed', `application is not allowlisted: ${value}`);
  }
  const target = await resolveLaunchTarget(allowed, executable, value);
  if (!target) {
    logger.warn(`launchApp unresolved: requested=${value} allowed=${allowed}`);
    return fail(call, 'app_not_found',
      `application could not be resolved: ${value}`);
  }
  try {
    if (process.platform === 'win32') {
      if (path.isAbsolute(target)) {
        const failure = await shell.openPath(target);
        if (failure) {
          logger.warn(`launchApp failed: target=${target} error=${failure}`);
          return fail(call, 'app_launch_failed', failure);
        }
      } else {
        await spawnAndWait(target, []);
      }
    } else if (process.platform === 'darwin') {
      await spawnAndWait('open', ['-a', target]);
    } else {
      await spawnAndWait(target, []);
    }
  } catch (error) {
    logger.warn(`launchApp failed: target=${target} error=${String(error)}`);
    return fail(call, 'app_launch_failed', String(error));
  }
  logger.info(`launchApp: requested=${value} target=${target}`);
  return ok(call, { ok: true, app: value, executable, target }, `launched ${value}`);
}

async function resolveLaunchTarget(
  allowed: string,
  executable: string,
  requested: string,
): Promise<string | null> {
  if (path.isAbsolute(allowed) && existsSync(allowed)) {
    return allowed;
  }
  if (path.isAbsolute(requested) && existsSync(requested)) {
    return requested;
  }
  const apps = await listInstalledApplications();
  const match = apps.find((item) =>
    [item.name, item.executable, item.path]
      .some((candidate) => normalizeApp(candidate) === executable));
  return match?.path ?? allowed;
}

function spawnAndWait(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { detached: true, stdio: 'ignore' });
    const timer = setTimeout(() => resolve(), 500);
    child.once('spawn', () => {
      clearTimeout(timer);
      child.unref();
      resolve();
    });
    child.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

export async function executeComputer(
  call: LocalToolCall,
  context: LocalToolContext,
): Promise<LocalToolResult> {
  const args = parseArgs(call);
  const action = typeof args.action === 'string' ? args.action : '';
  try {
    switch (action) {
      case 'screenshot':
        return await screenshot(call, context);
      case 'observe': {
        const shot = await screenshot(call, context);
        if (shot.status !== 'SUCCEEDED') return shot;
        const window = await activeWindow();
        return ok(call, {
          ...(JSON.parse(shot.resultJson ?? '{}') as Record<string, unknown>),
          activeWindow: window,
        }, 'observed screen and active window');
      }
      case 'click': {
        const x = Number(args.x);
        const y = Number(args.y);
        if (!Number.isFinite(x) || !Number.isFinite(y)) {
          return fail(call, 'invalid_arguments', 'x and y are required');
        }
        const expectedScreenshot = typeof args.screenshotId === 'string' ? args.screenshotId : undefined;
        if (expectedScreenshot) {
          if (!lastScreenshot || lastScreenshot.id !== expectedScreenshot
            || Date.now() - lastScreenshot.at > SCREENSHOT_MAX_AGE_MS) {
            return fail(call, 'stale_screenshot', 'take a new screenshot before clicking');
          }
        }
        const blocked = await requireNonSensitive(call);
        if (blocked) return blocked;
        const busy = context.allowActiveInput ? null : await requireUserIdle(call);
        if (busy) return busy;
        const button = args.button === 'right' ? 'right' : 'left';
        const count = Number.isFinite(Number(args.count)) ? Number(args.count) : 1;
        await clickAt(x, y, button, count);
        return ok(call, { ok: true }, `clicked ${button} at ${x},${y}`);
      }
      case 'scroll': {
        const x = Number(args.x);
        const y = Number(args.y);
        const dy = Number(args.dy);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(dy)) {
          return fail(call, 'invalid_arguments', 'x, y and dy are required');
        }
        const blocked = await requireNonSensitive(call);
        if (blocked) return blocked;
        const busy = context.allowActiveInput ? null : await requireUserIdle(call);
        if (busy) return busy;
        await scrollAt(x, y, dy);
        return ok(call, { ok: true }, `scrolled ${dy} at ${x},${y}`);
      }
      case 'type': {
        if (typeof args.text !== 'string') {
          return fail(call, 'invalid_arguments', 'text is required');
        }
        const blocked = await requireNonSensitive(call);
        if (blocked) return blocked;
        const busy = context.allowActiveInput ? null : await requireUserIdle(call);
        if (busy) return busy;
        const previous = await clipboard.readText();
        await clipboard.writeText(args.text);
        try {
          await pressKeys('CTRL+V');
        } finally {
          await clipboard.writeText(previous);
        }
        return ok(call, { ok: true }, `typed ${args.text.length} characters`);
      }
      case 'key': {
        if (typeof args.keys !== 'string' || !args.keys.trim()) {
          return fail(call, 'invalid_arguments', 'keys is required');
        }
        const blocked = await requireNonSensitive(call);
        if (blocked) return blocked;
        const busy = context.allowActiveInput ? null : await requireUserIdle(call);
        if (busy) return busy;
        await pressKeys(args.keys);
        return ok(call, { ok: true, keys: args.keys }, `pressed ${args.keys}`);
      }
      case 'launchApp': {
        const busy = context.allowActiveInput ? null : await requireUserIdle(call);
        if (busy) return busy;
        return await launchApp(call, context, args.app);
      }
      case 'focusWindow': {
        if (typeof args.title !== 'string' || !args.title.trim()) {
          return fail(call, 'invalid_arguments', 'title is required');
        }
        const busy = context.allowActiveInput ? null : await requireUserIdle(call);
        if (busy) return busy;
        const focused = await focusWindow(args.title);
        return focused
          ? ok(call, { ok: true }, `focused ${args.title}`)
          : fail(call, 'window_not_found', `no visible window matching ${args.title}`);
      }
      case 'listWindows': {
        const windows = await listWindows();
        return ok(call, { windows }, `found ${windows.length} windows`);
      }
      case 'activeWindow': {
        const window = await activeWindow();
        return ok(call, { window }, window ? `active window: ${window.title}` : 'no active window');
      }
      default:
        return fail(call, 'unsupported_action', `unsupported computer action: ${action}`);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return fail(call, 'computer_error', message);
  }
}
