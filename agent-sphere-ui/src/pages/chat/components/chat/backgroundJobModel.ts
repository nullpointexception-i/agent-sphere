/** Pure helpers for the console floating background-job dock. */

export interface BackgroundJobLike {
  jobId?: string;
  status?: string;
  toolName?: string;
  displayName?: string;
  displayNameCn?: string;
  displayNameEn?: string;
  channel?: string;
  resultSummary?: string;
  [key: string]: any;
}

export function isRunningBackgroundJob(
  job: BackgroundJobLike | null | undefined,
): boolean {
  if (!job) return false;
  return String(job.status ?? 'RUNNING').toUpperCase() === 'RUNNING';
}

export function normalizeRunningBackgroundJobs(jobs: any): BackgroundJobLike[] {
  if (!Array.isArray(jobs)) return [];
  return jobs.filter((job) => isRunningBackgroundJob(job));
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

export function removeBackgroundJob(
  jobs: BackgroundJobLike[],
  jobId: string,
): BackgroundJobLike[] {
  return jobs.filter((job) => String(job?.jobId ?? '') !== jobId);
}
