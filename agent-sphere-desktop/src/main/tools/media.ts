import type { LocalArtifact } from './artifacts';
import { LocalJobLimitError } from './jobs';
import { probe, trim, concat, replaceAudio, addSubtitles, exportVideo } from './media/ffmpeg';
import { generateVideo } from './media/minimax';
import { synthesize } from './media/tts';
import type { LocalToolCall, LocalToolContext, LocalToolResult } from './types';

interface MediaArguments {
  operation?: unknown;
  action?: unknown;
  prompt?: unknown;
  durationSec?: unknown;
  resolution?: unknown;
  model?: unknown;
  videoRef?: unknown;
  videoRefs?: unknown;
  audioRef?: unknown;
  startSec?: unknown;
  endSec?: unknown;
  subtitles?: unknown;
  burnIn?: unknown;
  fps?: unknown;
  bitrate?: unknown;
  text?: unknown;
  voice?: unknown;
  speed?: unknown;
  jobId?: unknown;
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

function parseArgs(call: LocalToolCall): MediaArguments {
  try {
    const parsed = JSON.parse(call.argumentsJson || '{}') as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as MediaArguments) : {};
  } catch {
    return {};
  }
}

function publicArtifact(artifact: LocalArtifact, kind: 'video' | 'audio'): Record<string, unknown> {
  return {
    [`${kind}Ref`]: artifact.ref,
    fileName: artifact.fileName,
    contentType: artifact.contentType,
    sizeBytes: artifact.sizeBytes,
    durationSec: artifact.durationSec,
    width: artifact.width,
    height: artifact.height,
  };
}

async function resolveVideo(
  context: LocalToolContext,
  ref: unknown,
): Promise<LocalArtifact | undefined> {
  return typeof ref === 'string' && ref ? context.artifacts.resolve(ref) : undefined;
}

async function resolveAudio(
  context: LocalToolContext,
  ref: unknown,
): Promise<LocalArtifact | undefined> {
  return typeof ref === 'string' && ref ? context.artifacts.resolve(ref) : undefined;
}

async function runMediaJob(
  call: LocalToolCall,
  context: LocalToolContext,
  kind: string,
  runner: (
    update: (progress: number, message: string) => void,
    signal: AbortSignal,
  ) => Promise<LocalArtifact>,
): Promise<LocalToolResult> {
  const controller = new AbortController();
  const jobId = await context.jobs.start(kind, call.runId, async (update) => {
    const artifact = await runner(
      (progress, message) => update({ progress, message }),
      controller.signal,
    );
    return publicArtifact(artifact, 'video');
  }, () => controller.abort());
  const view = await context.jobs.wait(jobId);
  if (view.status === 'SUCCEEDED') {
    const body = view.result && typeof view.result === 'object'
      ? (view.result as Record<string, unknown>)
      : {};
    return ok(call, body, `${kind} completed`);
  }
  if (view.status === 'CANCELLED') {
    return fail(call, 'local_job_cancelled', `job ${kind} cancelled`);
  }
  return fail(call, view.errorCode || 'local_job_failed', view.errorMessage || `job ${kind} failed`);
}

export async function executeMedia(
  call: LocalToolCall,
  context: LocalToolContext,
): Promise<LocalToolResult> {
  const args = parseArgs(call);
  try {
    if (call.toolName === 'job') {
      const jobId = typeof args.jobId === 'string' ? args.jobId : '';
      if (!jobId) return fail(call, 'invalid_arguments', 'jobId is required');
      if (args.action === 'cancel') {
        const job = await context.jobs.cancel(jobId);
        return job
          ? ok(call, { job }, `job ${job.status}`)
          : fail(call, 'job_not_found', `unknown job: ${jobId}`);
      }
      const job = await context.jobs.get(jobId);
      return job
        ? ok(call, { job }, `job ${job.status}`)
        : fail(call, 'job_not_found', `unknown job: ${jobId}`);
    }

    if (call.toolName === 'video_generate') {
      if (typeof args.prompt !== 'string' || !args.prompt.trim()) {
        return fail(call, 'invalid_arguments', 'prompt is required');
      }
      const prompt = args.prompt;
      const durationSec = Number.isFinite(Number(args.durationSec)) ? Number(args.durationSec) : undefined;
      const resolution = typeof args.resolution === 'string' ? args.resolution : undefined;
      const model = typeof args.model === 'string' ? args.model : undefined;
      return runMediaJob(call, context, 'video_generate', async (update, signal) => generateVideo(
        context,
        { prompt, durationSec, resolution, model },
        (progress, message) => update(progress, message),
        signal,
      ));
    }

    if (call.toolName === 'tts') {
      if (typeof args.text !== 'string' || !args.text.trim()) {
        return fail(call, 'invalid_arguments', 'text is required');
      }
      const artifact = await synthesize(
        context,
        args.text,
        typeof args.voice === 'string' ? args.voice : undefined,
        Number.isFinite(Number(args.speed)) ? Number(args.speed) : 1,
      );
      return ok(call, publicArtifact(artifact, 'audio'), `generated ${artifact.fileName}`);
    }

    if (call.toolName !== 'video_edit') {
      return fail(call, 'local_tool_unknown', `unknown media tool: ${call.toolName}`);
    }
    const operation = typeof args.operation === 'string' ? args.operation : '';
    if (operation === 'probe') {
      const video = await resolveVideo(context, args.videoRef);
      if (!video) return fail(call, 'artifact_not_found', 'videoRef was not found on this desktop');
      const metadata = await probe(context, video.path);
      return ok(call, { videoRef: video.ref, ...metadata }, 'probed video');
    }

    if (operation === 'trim') {
      const video = await resolveVideo(context, args.videoRef);
      if (!video) return fail(call, 'artifact_not_found', 'videoRef was not found on this desktop');
      const startSec = Number(args.startSec);
      const endSec = Number(args.endSec);
      if (!Number.isFinite(startSec) || !Number.isFinite(endSec) || endSec <= startSec) {
        return fail(call, 'invalid_arguments', 'startSec/endSec must be valid and increasing');
      }
      return runMediaJob(call, context, 'video_edit.trim', (update, signal) =>
        trim(context, video, startSec, endSec, (progress, message) => update(progress, message), signal));
    }

    if (operation === 'concat') {
      const refs = Array.isArray(args.videoRefs) ? args.videoRefs.filter((item): item is string => typeof item === 'string') : [];
      if (refs.length < 2) return fail(call, 'invalid_arguments', 'videoRefs must contain at least two refs');
      const inputs: LocalArtifact[] = [];
      for (const ref of refs) {
        const artifact = await context.artifacts.resolve(ref);
        if (!artifact) return fail(call, 'artifact_not_found', `videoRef was not found: ${ref}`);
        inputs.push(artifact);
      }
      return runMediaJob(call, context, 'video_edit.concat', (update, signal) =>
        concat(context, inputs, (progress, message) => update(progress, message), signal));
    }

    if (operation === 'replace_audio') {
      const video = await resolveVideo(context, args.videoRef);
      const audio = await resolveAudio(context, args.audioRef);
      if (!video) return fail(call, 'artifact_not_found', 'videoRef was not found on this desktop');
      if (!audio) return fail(call, 'artifact_not_found', 'audioRef was not found on this desktop');
      return runMediaJob(call, context, 'video_edit.replace_audio', (update, signal) =>
        replaceAudio(context, video, audio, (progress, message) => update(progress, message), signal));
    }

    if (operation === 'add_subtitles') {
      const video = await resolveVideo(context, args.videoRef);
      if (!video) return fail(call, 'artifact_not_found', 'videoRef was not found on this desktop');
      if (!Array.isArray(args.subtitles) || args.subtitles.length === 0) {
        return fail(call, 'invalid_arguments', 'subtitles must not be empty');
      }
      const subtitles = args.subtitles
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
        .map((item) => ({
          text: String(item.text ?? ''),
          startSec: Number(item.startSec),
          endSec: Number(item.endSec),
        }))
        .filter((item) => item.text && Number.isFinite(item.startSec) && Number.isFinite(item.endSec));
      if (subtitles.length === 0) return fail(call, 'invalid_arguments', 'subtitles are invalid');
      const burnIn = Boolean(args.burnIn);
      return runMediaJob(call, context, 'video_edit.add_subtitles', (update, signal) =>
        addSubtitles(context, video, subtitles, burnIn, (progress, message) => update(progress, message), signal));
    }

    if (operation === 'export') {
      const video = await resolveVideo(context, args.videoRef);
      if (!video) return fail(call, 'artifact_not_found', 'videoRef was not found on this desktop');
      const resolution = typeof args.resolution === 'string' ? args.resolution : undefined;
      const fps = Number.isFinite(Number(args.fps)) ? Number(args.fps) : undefined;
      const bitrate = typeof args.bitrate === 'string' ? args.bitrate : undefined;
      return runMediaJob(call, context, 'video_edit.export', (update, signal) =>
        exportVideo(context, video, resolution, fps, bitrate,
          (progress, message) => update(progress, message), signal));
    }

    return fail(call, 'unsupported_operation', `unsupported video operation: ${operation}`);
  } catch (error) {
    if (error instanceof LocalJobLimitError) {
      return fail(call, 'too_many_jobs', `${error.message}; wait for a running job to finish`);
    }
    const message = error instanceof Error ? error.message : String(error);
    return fail(call, 'media_error', message);
  }
}
