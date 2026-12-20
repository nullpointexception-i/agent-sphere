import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { LocalArtifactRegistry } from '../artifacts';
import type { LocalArtifact } from '../artifacts';
import type { LocalToolContext } from '../types';
import { killProcessTree } from '../processes';

export interface ProbeResult {
  durationSec: number;
  width?: number;
  height?: number;
  hasVideo: boolean;
  hasAudio: boolean;
}

interface RunOptions {
  timeoutSec?: number;
  durationSec?: number;
  onProgress?: (percent: number, message: string) => void;
  signal?: AbortSignal;
}

function run(
  binary: string,
  args: string[],
  options: RunOptions = {},
): Promise<{ stdout: string; stderr: string }> {
  if (options.signal?.aborted) return Promise.reject(new Error('cancelled'));
  return new Promise((resolve, reject) => {
    const detached = process.platform !== 'win32';
    const child = spawn(binary, args, {
      windowsHide: true,
      detached,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const timeoutMs = Math.max(5, options.timeoutSec ?? 120) * 1000;
    const timer = setTimeout(() => {
      if (child.pid) killProcessTree(child.pid, detached);
      finish(new Error(`${path.basename(binary)}_timeout`));
    }, timeoutMs);
    const onAbort = (): void => {
      if (child.pid) killProcessTree(child.pid, detached);
      finish(new Error('cancelled'));
    };
    options.signal?.addEventListener('abort', onAbort, { once: true });
    const finish = (error?: Error): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onAbort);
      if (error) reject(error);
      else resolve({ stdout, stderr });
    };
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
      if (options.onProgress && options.durationSec) {
        for (const line of stdout.split(/\r?\n/)) {
          const match = /^out_time_ms=(\d+)/.exec(line);
          if (match) {
            const seconds = Number(match[1]) / 1_000_000;
            const percent = Math.min(99, Math.round((seconds / options.durationSec) * 100));
            options.onProgress(percent, `${seconds.toFixed(1)}s / ${options.durationSec.toFixed(1)}s`);
          }
        }
      }
    });
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => finish(error));
    child.on('close', (code) => {
      if (code === 0) finish();
      else finish(new Error(stderr.trim() || `${path.basename(binary)}_exit_${code ?? 'unknown'}`));
    });
  });
}

async function ensureBinary(binary: string): Promise<void> {
  await run(binary, ['-version'], { timeoutSec: 10 });
}

export async function probe(context: LocalToolContext, filePath: string): Promise<ProbeResult> {
  const ffprobe = context.ffprobePath || 'ffprobe';
  await ensureBinary(ffprobe);
  const { stdout } = await run(ffprobe, [
    '-v', 'error',
    '-print_format', 'json',
    '-show_format',
    '-show_streams',
    filePath,
  ], { timeoutSec: 30 });
  const data = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
  };
  const streams = data.streams ?? [];
  const video = streams.find((stream) => stream.codec_type === 'video');
  return {
    durationSec: Number(data.format?.duration ?? 0) || 0,
    width: video?.width,
    height: video?.height,
    hasVideo: Boolean(video),
    hasAudio: streams.some((stream) => stream.codec_type === 'audio'),
  };
}

async function outputPath(context: LocalToolContext, suffix: string): Promise<string> {
  return context.artifacts.artifactPath(`output${suffix}`);
}

async function finishOutput(
  context: LocalToolContext,
  filePath: string,
  contentType: string,
  expectedDuration?: number,
): Promise<LocalArtifact> {
  let metadata: ProbeResult | undefined;
  try {
    metadata = await probe(context, filePath);
  } catch {
    // metadata is best effort
  }
  return context.artifacts.register(filePath, {
    contentType,
    fileName: path.basename(filePath),
    durationSec: metadata?.durationSec ?? expectedDuration,
    width: metadata?.width,
    height: metadata?.height,
  });
}

export interface EditProgress {
  onProgress?: (percent: number, message: string) => void;
}

export async function trim(
  context: LocalToolContext,
  input: LocalArtifact,
  startSec: number,
  endSec: number,
  onProgress?: (percent: number, message: string) => void,
  signal?: AbortSignal,
): Promise<LocalArtifact> {
  if (!(endSec > startSec)) throw new Error('endSec must be greater than startSec');
  const ffmpeg = context.ffmpegPath || 'ffmpeg';
  await ensureBinary(ffmpeg);
  const output = await outputPath(context, '.mp4');
  await run(ffmpeg, [
    '-y',
    '-progress', 'pipe:1',
    '-nostats',
    '-ss', String(startSec),
    '-to', String(endSec),
    '-i', input.path,
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-c:a', 'aac',
    '-movflags', '+faststart',
    output,
  ], {
    timeoutSec: 300,
    durationSec: endSec - startSec,
    onProgress,
    signal,
  });
  return finishOutput(context, output, 'video/mp4', endSec - startSec);
}

export async function concat(
  context: LocalToolContext,
  inputs: LocalArtifact[],
  onProgress?: (percent: number, message: string) => void,
  signal?: AbortSignal,
): Promise<LocalArtifact> {
  if (inputs.length < 2) throw new Error('concat requires at least two inputs');
  const ffmpeg = context.ffmpegPath || 'ffmpeg';
  await ensureBinary(ffmpeg);
  const listPath = await context.artifacts.artifactPath('concat.txt');
  const list = inputs
    .map((item) => `file '${item.path.replace(/'/g, "'\\''")}'`)
    .join('\n');
  await writeFile(listPath, list, 'utf8');
  const totalDuration = inputs.reduce((sum, item) => sum + (item.durationSec ?? 0), 0);
  const output = await outputPath(context, '.mp4');
  await run(ffmpeg, [
    '-y',
    '-progress', 'pipe:1',
    '-nostats',
    '-f', 'concat',
    '-safe', '0',
    '-i', listPath,
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-c:a', 'aac',
    '-movflags', '+faststart',
    output,
  ], {
    timeoutSec: 600,
    durationSec: totalDuration || undefined,
    onProgress,
    signal,
  });
  return finishOutput(context, output, 'video/mp4', totalDuration || undefined);
}

export async function replaceAudio(
  context: LocalToolContext,
  video: LocalArtifact,
  audio: LocalArtifact,
  onProgress?: (percent: number, message: string) => void,
  signal?: AbortSignal,
): Promise<LocalArtifact> {
  const ffmpeg = context.ffmpegPath || 'ffmpeg';
  await ensureBinary(ffmpeg);
  const output = await outputPath(context, '.mp4');
  await run(ffmpeg, [
    '-y',
    '-progress', 'pipe:1',
    '-nostats',
    '-i', video.path,
    '-i', audio.path,
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-shortest',
    output,
  ], { timeoutSec: 300, durationSec: video.durationSec, onProgress, signal });
  return finishOutput(context, output, 'video/mp4', video.durationSec);
}

export interface SubtitleLine {
  text: string;
  startSec: number;
  endSec: number;
}

function srtTime(seconds: number): string {
  const total = Math.max(0, seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = Math.floor(total % 60);
  const ms = Math.round((total - Math.floor(total)) * 1000);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export async function addSubtitles(
  context: LocalToolContext,
  video: LocalArtifact,
  subtitles: SubtitleLine[],
  burnIn: boolean,
  onProgress?: (percent: number, message: string) => void,
  signal?: AbortSignal,
): Promise<LocalArtifact> {
  if (subtitles.length === 0) throw new Error('subtitles must not be empty');
  const ffmpeg = context.ffmpegPath || 'ffmpeg';
  await ensureBinary(ffmpeg);
  const srtPath = await context.artifacts.artifactPath('subtitles.srt');
  const srt = subtitles
    .map((line, index) => `${index + 1}\n${srtTime(line.startSec)} --> ${srtTime(line.endSec)}\n${line.text}\n`)
    .join('\n');
  await writeFile(srtPath, srt, 'utf8');
  const output = await outputPath(context, '.mp4');
  if (burnIn) {
    const filterPath = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
    await run(ffmpeg, [
      '-y',
      '-progress', 'pipe:1',
      '-nostats',
      '-i', video.path,
      '-vf', `subtitles='${filterPath}'`,
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-c:a', 'aac',
      output,
    ], { timeoutSec: 600, durationSec: video.durationSec, onProgress, signal });
  } else {
    await run(ffmpeg, [
      '-y',
      '-progress', 'pipe:1',
      '-nostats',
      '-i', video.path,
      '-i', srtPath,
      '-c:v', 'copy',
      '-c:a', 'copy',
      '-c:s', 'mov_text',
      '-metadata:s:s:0', 'language=chi',
      output,
    ], { timeoutSec: 300, durationSec: video.durationSec, onProgress, signal });
  }
  return finishOutput(context, output, 'video/mp4', video.durationSec);
}

export async function exportVideo(
  context: LocalToolContext,
  input: LocalArtifact,
  resolution?: string,
  fps?: number,
  bitrate?: string,
  onProgress?: (percent: number, message: string) => void,
  signal?: AbortSignal,
): Promise<LocalArtifact> {
  const ffmpeg = context.ffmpegPath || 'ffmpeg';
  await ensureBinary(ffmpeg);
  const args = [
    '-y',
    '-progress', 'pipe:1',
    '-nostats',
    '-i', input.path,
  ];
  if (resolution) {
    const [width, height] = resolution.split('x').map(Number);
    if (!width || !height) throw new Error('resolution must look like 1080x1920');
    args.push('-vf', `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`);
  }
  if (fps) args.push('-r', String(fps));
  args.push('-c:v', 'libx264', '-preset', 'veryfast');
  if (bitrate) args.push('-b:v', bitrate);
  args.push('-c:a', 'aac', '-movflags', '+faststart', await outputPath(context, '.mp4'));
  const output = args[args.length - 1];
  await run(ffmpeg, args, { timeoutSec: 600, durationSec: input.durationSec, onProgress, signal });
  return finishOutput(context, output, 'video/mp4', input.durationSec);
}
