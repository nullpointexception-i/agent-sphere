import type { LocalToolManifest } from './types';

export const SHELL_TOOL_NAME = 'shell';
export const SHELL_BACKGROUND_TOOL_NAME = 'shell_background';
export const COMPUTER_TOOL_NAME = 'computer';
export const VIDEO_GENERATE_TOOL_NAME = 'video_generate';
export const VIDEO_EDIT_TOOL_NAME = 'video_edit';
export const TTS_TOOL_NAME = 'tts';
export const JOB_TOOL_NAME = 'job';

export const SHELL_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    argv: {
      type: 'array',
      items: { type: 'string' },
      minItems: 1,
      maxItems: 32,
      description: 'Command and arguments. Never a shell string.',
    },
    cwd: {
      type: 'string',
      description: 'Optional working directory, relative to the local tool workspace.',
    },
    timeoutSec: {
      type: 'integer',
      minimum: 1,
      maximum: 300,
    },
    env: {
      type: 'object',
      additionalProperties: { type: 'string' },
    },
  },
  required: ['argv'],
  additionalProperties: false,
} as const;

export const SHELL_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    exitCode: { type: 'integer' },
    stdout: { type: 'string' },
    stderr: { type: 'string' },
    truncated: { type: 'boolean' },
  },
} as const;

export function shellManifest(): LocalToolManifest {
  return {
    name: SHELL_TOOL_NAME,
    version: '1.0.0',
    displayName: 'Local shell',
    description:
      'Run a short local command as an argv array (no shell interpolation) inside the configured workspace. ' +
      'Only allowlisted executables are accepted. Long-running processes (dev servers, watchers, background jobs) ' +
      'must use local_shell_background; synchronous commands that leave child processes running fail and clean up.',
    risk: 'CRITICAL',
    platforms: ['win32', 'darwin', 'linux'],
    inputSchema: SHELL_INPUT_SCHEMA as unknown as Record<string, unknown>,
    outputSchema: SHELL_OUTPUT_SCHEMA as unknown as Record<string, unknown>,
    enabled: true,
    async: false,
    maxTimeoutSec: 25,
  };
}

const SHELL_BACKGROUND_MAX_TIMEOUT_SEC = 24 * 60 * 60;

export function shellBackgroundManifest(): LocalToolManifest {
  return {
    name: SHELL_BACKGROUND_TOOL_NAME,
    version: '1.0.0',
    displayName: 'Local shell (background)',
    description:
      'Start a long-running local command as an argv array (no shell interpolation) inside the configured workspace ' +
      'as a tracked background job. Returns immediately; the result is delivered when the process tree exits. ' +
      'Use this instead of spawning detached children from local_shell.',
    risk: 'CRITICAL',
    platforms: ['win32', 'darwin', 'linux'],
    inputSchema: SHELL_INPUT_SCHEMA as unknown as Record<string, unknown>,
    outputSchema: SHELL_OUTPUT_SCHEMA as unknown as Record<string, unknown>,
    enabled: true,
    async: true,
    maxTimeoutSec: SHELL_BACKGROUND_MAX_TIMEOUT_SEC,
  };
}

const COMPUTER_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: [
        'screenshot',
        'observe',
        'click',
        'scroll',
        'type',
        'key',
        'launchApp',
        'focusWindow',
        'listWindows',
        'activeWindow',
      ],
    },
    x: { type: 'integer' },
    y: { type: 'integer' },
    button: { type: 'string', enum: ['left', 'right'] },
    count: { type: 'integer', minimum: 1, maximum: 3 },
    dy: { type: 'integer', description: 'Wheel delta; positive scrolls up.' },
    text: { type: 'string' },
    keys: { type: 'string', description: 'Key combo such as CTRL+S or ENTER.' },
    app: { type: 'string', description: 'Allowlisted executable or path.' },
    title: { type: 'string', description: 'Visible window title substring.' },
    screenshotId: {
      type: 'string',
      description: 'The screenshotId returned by the last screenshot/observe; rejects stale clicks.',
    },
  },
  required: ['action'],
  additionalProperties: false,
} as const;

const COMPUTER_OUTPUT_SCHEMA = {
  type: 'object',
  properties: {
    data: {
      type: 'object',
      properties: {
        screenshot: {
          type: 'object',
          properties: {
            fileKey: { type: 'string' },
            width: { type: 'integer' },
            height: { type: 'integer' },
            scaleFactor: { type: 'number' },
          },
        },
      },
    },
    activeWindow: { type: 'object' },
    windows: { type: 'array' },
    ok: { type: 'boolean' },
  },
} as const;

export function computerManifest(): LocalToolManifest {
  return {
    name: COMPUTER_TOOL_NAME,
    version: '1.0.0',
    displayName: 'Local computer',
    description:
      'Observe and control the primary Windows desktop: screenshot, click, scroll, type, key, launch an allowlisted app, focus/list windows. ' +
      'Coordinates are pixels in the last screenshot.',
    risk: 'CRITICAL',
    platforms: ['win32'],
    inputSchema: COMPUTER_INPUT_SCHEMA as unknown as Record<string, unknown>,
    outputSchema: COMPUTER_OUTPUT_SCHEMA as unknown as Record<string, unknown>,
    enabled: true,
    async: false,
    maxTimeoutSec: 60,
  };
}

const VIDEO_GENERATE_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    prompt: { type: 'string', description: 'Video prompt.' },
    durationSec: { type: 'integer', minimum: 1, maximum: 30 },
    resolution: { type: 'string', description: 'e.g. 1080x1920' },
    model: { type: 'string' },
  },
  required: ['prompt'],
  additionalProperties: false,
} as const;

export function videoGenerateManifest(): LocalToolManifest {
  return {
    name: VIDEO_GENERATE_TOOL_NAME,
    version: '1.0.0',
    displayName: 'Generate video (MiniMax)',
    description:
      'Generate a video with MiniMax. Files stay on the desktop; the result is a local videoRef. ' +
      'Poll local_job with the returned jobId until it succeeds.',
    risk: 'WRITE',
    platforms: ['win32', 'darwin', 'linux'],
    inputSchema: VIDEO_GENERATE_INPUT_SCHEMA as unknown as Record<string, unknown>,
    enabled: true,
    async: true,
    maxTimeoutSec: 30,
  };
}

const VIDEO_EDIT_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    operation: {
      type: 'string',
      enum: ['probe', 'trim', 'concat', 'replace_audio', 'add_subtitles', 'export'],
    },
    videoRef: { type: 'string', description: 'Local video artifact ref.' },
    videoRefs: { type: 'array', items: { type: 'string' } },
    audioRef: { type: 'string', description: 'Local audio artifact ref.' },
    startSec: { type: 'number' },
    endSec: { type: 'number' },
    subtitles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          startSec: { type: 'number' },
          endSec: { type: 'number' },
        },
        required: ['text', 'startSec', 'endSec'],
      },
    },
    burnIn: { type: 'boolean' },
    resolution: { type: 'string' },
    fps: { type: 'integer', minimum: 1, maximum: 120 },
    bitrate: { type: 'string' },
  },
  required: ['operation'],
  additionalProperties: false,
} as const;

export function videoEditManifest(): LocalToolManifest {
  return {
    name: VIDEO_EDIT_TOOL_NAME,
    version: '1.0.0',
    displayName: 'Edit video (ffmpeg)',
    description:
      'Probe and edit local video files with ffmpeg. Files stay on the desktop; outputs are local videoRefs. ' +
      'Long operations return a jobId; poll local_job.',
    risk: 'WRITE',
    platforms: ['win32', 'darwin', 'linux'],
    inputSchema: VIDEO_EDIT_INPUT_SCHEMA as unknown as Record<string, unknown>,
    enabled: true,
    async: true,
    maxTimeoutSec: 30,
  };
}

const TTS_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    text: { type: 'string', maxLength: 2000 },
    voice: { type: 'string', description: 'Optional Windows SAPI voice name.' },
    speed: { type: 'number', minimum: 0.5, maximum: 2 },
  },
  required: ['text'],
  additionalProperties: false,
} as const;

export function ttsManifest(): LocalToolManifest {
  return {
    name: TTS_TOOL_NAME,
    version: '1.0.0',
    displayName: 'Text to speech',
    description:
      'Generate a local audio file from text with Windows SAPI. The result is a local audioRef; no audio is uploaded.',
    risk: 'WRITE',
    platforms: ['win32'],
    inputSchema: TTS_INPUT_SCHEMA as unknown as Record<string, unknown>,
    enabled: true,
    async: false,
    maxTimeoutSec: 25,
  };
}

const JOB_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    action: { type: 'string', enum: ['status', 'cancel'] },
    jobId: { type: 'string' },
  },
  required: ['action', 'jobId'],
  additionalProperties: false,
} as const;

export function jobManifest(): LocalToolManifest {
  return {
    name: JOB_TOOL_NAME,
    version: '1.0.0',
    displayName: 'Local job status',
    description: 'Read or cancel a long-running local media job.',
    risk: 'READ',
    platforms: ['win32', 'darwin', 'linux'],
    inputSchema: JOB_INPUT_SCHEMA as unknown as Record<string, unknown>,
    enabled: true,
    async: false,
    maxTimeoutSec: 15,
  };
}
