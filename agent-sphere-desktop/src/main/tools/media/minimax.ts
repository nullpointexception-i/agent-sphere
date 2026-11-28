import { writeFile } from 'node:fs/promises';
import type { LocalArtifact, LocalArtifactRegistry } from '../artifacts';
import type { LocalToolContext } from '../types';
import { probe } from './ffmpeg';

export interface VideoGenerateOptions {
  prompt: string;
  durationSec?: number;
  resolution?: string;
  model?: string;
}

interface MiniMaxTask {
  task_id?: string;
  taskId?: string;
  status?: string;
  file_id?: string;
  fileId?: string;
  base_resp?: { status_code?: number; status_msg?: string };
}

function apiBase(context: LocalToolContext): string {
  return (context.minimaxApiBase || 'https://api.minimaxi.com').replace(/\/+$/, '');
}

function apiKey(context: LocalToolContext): string {
  const key = context.minimaxApiKey || process.env.MINIMAX_API_KEY;
  if (!key) throw new Error('minimax_api_key_missing');
  return key;
}

async function requestJson<T>(
  context: LocalToolContext,
  path: string,
  init: RequestInit,
): Promise<T> {
  const response = await fetch(`${apiBase(context)}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey(context)}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`minimax_http_${response.status}: ${text.slice(0, 300)}`);
  }
  return JSON.parse(text) as T;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function pollTask(
  context: LocalToolContext,
  taskId: string,
  update: (progress: number, message: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const deadline = Date.now() + 10 * 60 * 1000;
  for (let attempt = 0; Date.now() < deadline; attempt += 1) {
    if (signal?.aborted) throw new Error('cancelled');
    await sleep(attempt === 0 ? 2000 : 5000);
    const task = await requestJson<MiniMaxTask>(
      context,
      `/v1/video_generation?task_id=${encodeURIComponent(taskId)}`,
      { method: 'GET' },
    );
    const status = String(task.status ?? '').toLowerCase();
    update(Math.min(90, 20 + attempt * 3), `MiniMax: ${status || 'processing'}`);
    if (status === 'success' || status === 'succeeded') {
      const fileId = task.file_id ?? task.fileId;
      if (!fileId) throw new Error('minimax_file_id_missing');
      return fileId;
    }
    if (status === 'fail' || status === 'failed') {
      throw new Error(task.base_resp?.status_msg || 'minimax_generation_failed');
    }
  }
  throw new Error('minimax_timeout');
}

async function resolveDownloadUrl(context: LocalToolContext, fileId: string): Promise<string> {
  const payload = await requestJson<{
    file?: { download_url?: string; downloadUrl?: string };
  }>(context, `/v1/files/retrieve?file_id=${encodeURIComponent(fileId)}`, { method: 'GET' });
  const url = payload.file?.download_url ?? payload.file?.downloadUrl;
  if (!url) throw new Error('minimax_download_url_missing');
  return url;
}

export async function generateVideo(
  context: LocalToolContext,
  options: VideoGenerateOptions,
  update: (progress: number, message: string) => void,
  signal?: AbortSignal,
): Promise<LocalArtifact> {
  if (!options.prompt.trim()) throw new Error('prompt is required');
  update(5, 'Submitting MiniMax task');
  const body: Record<string, unknown> = {
    model: options.model || context.minimaxVideoModel || 'video-01',
    prompt: options.prompt,
  };
  if (options.durationSec) body.duration = options.durationSec;
  if (options.resolution) body.resolution = options.resolution;
  const task = await requestJson<MiniMaxTask>(context, '/v1/video_generation', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  const taskId = task.task_id ?? task.taskId;
  if (!taskId) throw new Error('minimax_task_id_missing');
  update(15, `MiniMax task ${taskId}`);
  const fileId = await pollTask(context, taskId, update, signal);
  update(92, 'Resolving MiniMax download');
  const url = await resolveDownloadUrl(context, fileId);
  update(96, 'Downloading MiniMax video');
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`minimax_download_${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const output = await context.artifacts.artifactPath('minimax.mp4');
  await writeFile(output, bytes);
  let durationSec: number | undefined;
  let width: number | undefined;
  let height: number | undefined;
  try {
    const metadata = await probe(context, output);
    durationSec = metadata.durationSec;
    width = metadata.width;
    height = metadata.height;
  } catch {
    // metadata is best effort
  }
  update(100, 'MiniMax video ready');
  return context.artifacts.register(output, {
    contentType: 'video/mp4',
    fileName: 'minimax.mp4',
    durationSec,
    width,
    height,
  });
}
