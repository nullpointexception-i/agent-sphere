import { TIMELINE_KIND } from '@/constants/timeline';
import type { LocalizedToolFields } from '@/features/chat/model';
import { parseMaybeJson } from '@/features/chat/toolModel';
import { rowKind, type TimelineRow } from '@/models/timeline';

export const BACKGROUND_JOB_DELIVERY_MODE = 'BACKGROUND';

export const BACKGROUND_JOB_STATUS = {
  RUNNING: 'RUNNING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
  TIMED_OUT: 'TIMED_OUT',
  CANCELLED: 'CANCELLED',
  INTERRUPTED: 'INTERRUPTED',
} as const;

export type BackgroundJobStatus =
  (typeof BACKGROUND_JOB_STATUS)[keyof typeof BACKGROUND_JOB_STATUS];

export const BACKGROUND_JOB_KIND = {
  BROWSER: 'browser',
  SHELL: 'shell',
  TOOL: 'tool',
} as const;

export type BackgroundJobKind =
  (typeof BACKGROUND_JOB_KIND)[keyof typeof BACKGROUND_JOB_KIND];

export interface BackgroundJobLike {
  jobId?: string;
  status?: string;
  toolName?: string;
  channel?: string;
  callId?: string;
  displayName?: string;
  displayNameCn?: string;
  displayNameEn?: string;
  resultSummary?: string;
  argumentsJson?: string;
  args?: string;
  startedAt?: string;
  startedAtMs?: number;
  finishedAt?: string;
  finishedAtMs?: number;
  durationMs?: number;
  [key: string]: any;
}

export function backgroundJobStatus(
  job: BackgroundJobLike | null | undefined,
): string {
  return String(job?.status || BACKGROUND_JOB_STATUS.RUNNING).toUpperCase();
}

export function isRunningBackgroundJob(
  job: BackgroundJobLike | null | undefined,
): boolean {
  if (!job) return false;
  return backgroundJobStatus(job) === BACKGROUND_JOB_STATUS.RUNNING;
}

export function normalizeRunningBackgroundJobs(
  jobs: unknown,
): BackgroundJobLike[] {
  if (!Array.isArray(jobs)) return [];
  return jobs.filter((job) => isRunningBackgroundJob(job));
}

export function backgroundJobKind(
  job: BackgroundJobLike | null | undefined,
): BackgroundJobKind {
  const text = `${job?.channel || ''} ${job?.toolName || ''}`.toLowerCase();
  if (
    text.includes('browser') ||
    text.includes('chrome') ||
    text.includes('builtin_5')
  ) {
    return BACKGROUND_JOB_KIND.BROWSER;
  }
  if (
    text.includes('shell') ||
    text.includes('terminal') ||
    text.includes('cli') ||
    text.includes('local') ||
    text.includes('desktop') ||
    text.includes('device')
  ) {
    return BACKGROUND_JOB_KIND.SHELL;
  }
  return BACKGROUND_JOB_KIND.TOOL;
}

export function backgroundJobToolFields(
  job: BackgroundJobLike | null | undefined,
): LocalizedToolFields {
  if (!job) return {};
  return {
    displayNameCn: job.displayNameCn,
    displayNameEn: job.displayNameEn,
    displayName: job.displayName,
    title: job.resultSummary,
    toolName: job.toolName,
  };
}

export function backgroundJobSummary(
  job: BackgroundJobLike | null | undefined,
): string {
  if (!job) return '';
  return String(
    job.displayNameCn ||
      job.displayNameEn ||
      job.displayName ||
      job.toolName ||
      '',
  ).trim();
}

export function backgroundJobDockSummary(
  jobs: BackgroundJobLike[],
  fallback: string,
): string {
  if (!jobs.length) return '';
  return backgroundJobSummary(jobs[0]) || fallback;
}

export function backgroundJobKindLabelKey(
  kind: BackgroundJobKind | string | null | undefined,
): string {
  switch (kind) {
    case BACKGROUND_JOB_KIND.BROWSER:
      return 'chat.backgroundJob.kind.browser';
    case BACKGROUND_JOB_KIND.SHELL:
      return 'chat.backgroundJob.kind.shell';
    default:
      return 'chat.backgroundJob.kind.tool';
  }
}

/**
 * Extract the human-readable command from the job arguments payload.
 * Shell jobs carry `{ argv: [...] }`; other jobs may carry command/cmd/url.
 */
export function backgroundJobCommand(
  job: BackgroundJobLike | null | undefined,
): string {
  if (!job) return '';
  const parsed = parseMaybeJson(job.argumentsJson ?? job.args);
  if (typeof parsed === 'string') {
    return parsed.replace(/\s+/g, ' ').trim();
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return '';
  }
  const record = parsed as Record<string, unknown>;
  if (Array.isArray(record.argv)) {
    const argv = record.argv
      .filter(
        (item): item is string | number =>
          typeof item === 'string' || typeof item === 'number',
      )
      .map(String);
    if (argv.length) return argv.join(' ').replace(/\s+/g, ' ').trim();
  }
  for (const key of ['command', 'cmd', 'url', 'script']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value.replace(/\s+/g, ' ').trim();
    }
  }
  return '';
}

function timestampMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function backgroundJobElapsedMs(
  job: BackgroundJobLike | null | undefined,
  nowMs: number = Date.now(),
): number | null {
  if (!job) return null;
  const started = timestampMs(job.startedAtMs ?? job.startedAt);
  const finished = timestampMs(job.finishedAtMs ?? job.finishedAt);
  if (started != null && finished != null) {
    return Math.max(0, finished - started);
  }
  if (started != null && isRunningBackgroundJob(job)) {
    return Math.max(0, nowMs - started);
  }
  const explicit = Number(job.durationMs);
  if (
    job.durationMs !== undefined &&
    job.durationMs !== null &&
    Number.isFinite(explicit) &&
    explicit >= 0
  ) {
    return explicit;
  }
  return null;
}

export function formatBackgroundJobDuration(ms?: number | null): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '';
  const totalSeconds = Math.floor(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) return `${totalMinutes}m`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

export function backgroundJobStatusLabelKey(status?: string | null): string {
  switch (String(status || '').toUpperCase()) {
    case BACKGROUND_JOB_STATUS.RUNNING:
      return 'chat.backgroundJob.status.running';
    case BACKGROUND_JOB_STATUS.SUCCEEDED:
      return 'chat.backgroundJob.status.completed';
    case BACKGROUND_JOB_STATUS.CANCELLED:
      return 'chat.backgroundJob.status.stopped';
    case BACKGROUND_JOB_STATUS.TIMED_OUT:
      return 'chat.backgroundJob.status.timedOut';
    case BACKGROUND_JOB_STATUS.INTERRUPTED:
      return 'chat.backgroundJob.status.interrupted';
    case BACKGROUND_JOB_STATUS.FAILED:
      return 'chat.backgroundJob.status.failed';
    default:
      return 'chat.backgroundJob.status.unknown';
  }
}

export function backgroundJobStatusTone(status?: string | null): string {
  switch (String(status || '').toUpperCase()) {
    case BACKGROUND_JOB_STATUS.RUNNING:
      return 'blue';
    case BACKGROUND_JOB_STATUS.SUCCEEDED:
      return 'green';
    case BACKGROUND_JOB_STATUS.CANCELLED:
      return 'amber';
    case BACKGROUND_JOB_STATUS.FAILED:
    case BACKGROUND_JOB_STATUS.TIMED_OUT:
    case BACKGROUND_JOB_STATUS.INTERRUPTED:
      return 'red';
    default:
      return 'default';
  }
}

export function backgroundJobScreenshotImages(
  content: Record<string, any> | null | undefined,
): Array<{ fileKey: string; contentType?: string }> {
  const payload = parseMaybeJson(content?.artifact);
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return [];
  }
  const data = (payload as Record<string, any>).data;
  const shot =
    data && typeof data === 'object' && !Array.isArray(data)
      ? (data as Record<string, any>).screenshot
      : null;
  if (
    !shot ||
    typeof shot !== 'object' ||
    typeof shot.fileKey !== 'string' ||
    !shot.fileKey.trim()
  ) {
    return [];
  }
  return [
    {
      fileKey: shot.fileKey,
      contentType:
        typeof shot.contentType === 'string' ? shot.contentType : undefined,
    },
  ];
}

export function backgroundJobRecordId(
  row: TimelineRow | null | undefined,
  latestCalls?: any[] | null,
): number | null {
  const direct = Number(row?.refToolCallId ?? row?.content?.toolCallRecordId);
  if (Number.isFinite(direct) && direct > 0) return direct;
  const callId = String(row?.content?.callId || '').trim();
  if (!callId || !Array.isArray(latestCalls)) return null;
  const match = latestCalls.find(
    (item) => String(item?.callId || '').trim() === callId,
  );
  const resolved = Number(match?.id ?? match?.toolCallRecordId);
  return Number.isFinite(resolved) && resolved > 0 ? resolved : null;
}

export function toBackgroundJobRow(
  row: TimelineRow,
  job: BackgroundJobLike,
): TimelineRow {
  const content = row?.content || {};
  const jobId = job?.jobId ?? content.jobId;
  return {
    ...row,
    kind: TIMELINE_KIND.BACKGROUND_JOB,
    refJobId: jobId,
    state: BACKGROUND_JOB_STATUS.RUNNING,
    content: {
      ...content,
      jobId,
      status: job?.status || BACKGROUND_JOB_STATUS.RUNNING,
      state: BACKGROUND_JOB_STATUS.RUNNING,
      canStop: true,
      displayName: job?.displayNameCn || content.displayName,
      displayNameCn: job?.displayNameCn || content.displayNameCn,
      displayNameEn: job?.displayNameEn || content.displayNameEn,
      callId: job?.callId ?? content.callId,
      toolName: job?.toolName ?? content.toolName,
      channel: job?.channel ?? content.channel,
      startedAt: job?.startedAt || content.startedAt,
      startedAtMs: job?.startedAtMs ?? content.startedAtMs,
      args: job?.argumentsJson ?? job?.args ?? content.args,
      argumentsJson: job?.argumentsJson ?? content.argumentsJson,
    },
  };
}

export function stopBackgroundJobRow(
  row: TimelineRow,
  jobId: string,
): TimelineRow {
  if (rowKind(row) !== TIMELINE_KIND.BACKGROUND_JOB) return row;
  const content = row?.content || {};
  const currentJobId = String(content.jobId ?? row?.refJobId ?? '');
  if (currentJobId !== jobId) return row;
  return {
    ...row,
    state: BACKGROUND_JOB_STATUS.CANCELLED,
    content: {
      ...content,
      status: BACKGROUND_JOB_STATUS.CANCELLED,
      state: BACKGROUND_JOB_STATUS.CANCELLED,
      canStop: false,
    },
  };
}

export function mergeBackgroundJobs(
  existing: BackgroundJobLike[],
  incoming: BackgroundJobLike[],
): BackgroundJobLike[] {
  const byId = new Map<string, BackgroundJobLike>();
  for (const job of existing) {
    const id = String(job?.jobId || '');
    if (id) byId.set(id, job);
  }
  for (const job of incoming) {
    const id = String(job?.jobId || '');
    if (id) byId.set(id, job);
  }
  return [...byId.values()];
}

export function removeBackgroundJob(
  jobs: BackgroundJobLike[],
  jobId: string,
): BackgroundJobLike[] {
  return jobs.filter((job) => String(job?.jobId ?? '') !== jobId);
}
