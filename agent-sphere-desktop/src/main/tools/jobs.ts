import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { paths } from '../config/paths';

export type LocalJobStatus = 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';

export interface LocalJobView {
  jobId: string;
  runId: number;
  kind: string;
  status: LocalJobStatus;
  progress: number;
  message?: string;
  result?: unknown;
  errorCode?: string;
  errorMessage?: string;
  createdAt: number;
  finishedAt?: number;
}

interface JobEntry extends LocalJobView {
  cancel?: () => void;
}

export interface JobUpdate {
  progress?: number;
  message?: string;
}

const MAX_JOBS = 100;
const KEEP_FINISHED_JOBS = 50;
const FINISHED_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_MAX_RUNNING = 2;

/** Thrown when the desktop already runs its allowed number of media jobs. */
export class LocalJobLimitError extends Error {
  constructor(readonly limit: number) {
    super(`too many running local jobs (limit ${limit})`);
    this.name = 'LocalJobLimitError';
  }
}

/** Long-running local jobs; persisted so a desktop restart is visible and honest. */
export class LocalJobRegistry {
  private readonly jobs = new Map<string, JobEntry>();
  private readonly waiters = new Map<string, Array<(view: LocalJobView) => void>>();
  private loaded = false;
  private lastPersist = 0;

  constructor(private readonly maxRunning?: () => number) {}

  private registryFile(): string {
    return path.join(paths.userData(), 'local-jobs.json');
  }

  private async loadIfNeeded(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = JSON.parse(await readFile(this.registryFile(), 'utf8')) as JobEntry[];
      const now = Date.now();
      let changed = false;
      for (const entry of raw) {
        if (!entry?.jobId) continue;
        if (entry.status === 'RUNNING') {
          entry.status = 'FAILED';
          entry.errorCode = 'desktop_restarted';
          entry.errorMessage = 'desktop restarted before the job finished';
          entry.finishedAt = now;
          changed = true;
        }
        if (entry.finishedAt && now - entry.finishedAt > FINISHED_TTL_MS) {
          changed = true;
          continue;
        }
        entry.cancel = undefined;
        this.jobs.set(entry.jobId, entry);
      }
      if (changed) await this.persist();
    } catch {
      // no registry yet
    }
  }

  private async persist(): Promise<void> {
    this.lastPersist = Date.now();
    try {
      const file = this.registryFile();
      await mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.${process.pid}.tmp`;
      await writeFile(tmp, JSON.stringify([...this.jobs.values()], null, 2));
      await rename(tmp, file);
    } catch {
      // persistence is best effort; the in-memory job still works
    }
  }

  private maybePersist(): void {
    if (Date.now() - this.lastPersist > 2000) {
      void this.persist();
    }
  }

  async start(
    kind: string,
    runId: number,
    runner: (update: (update: JobUpdate) => void) => Promise<unknown>,
    cancel?: () => void,
  ): Promise<string> {
    await this.loadIfNeeded();
    const limit = Math.max(1, this.maxRunning?.() ?? DEFAULT_MAX_RUNNING);
    const running = [...this.jobs.values()].filter((job) => job.status === 'RUNNING').length;
    if (running >= limit) {
      throw new LocalJobLimitError(limit);
    }
    const jobId = randomUUID();
    const entry: JobEntry = {
      jobId,
      runId,
      kind,
      status: 'RUNNING',
      progress: 0,
      createdAt: Date.now(),
      cancel,
    };
    this.jobs.set(jobId, entry);
    await this.persist();
    void (async () => {
      try {
        const result = await runner((update) => {
          if (entry.status !== 'RUNNING') return;
          if (typeof update.progress === 'number') {
            entry.progress = Math.max(0, Math.min(100, Math.round(update.progress)));
          }
          if (update.message) entry.message = update.message;
          this.maybePersist();
        });
        if (entry.status === 'RUNNING') {
          entry.status = 'SUCCEEDED';
          entry.progress = 100;
          entry.result = result;
          entry.finishedAt = Date.now();
        }
      } catch (error) {
        if (entry.status === 'RUNNING') {
          entry.status = 'FAILED';
          entry.errorCode = 'job_failed';
          entry.errorMessage = error instanceof Error ? error.message : String(error);
          entry.finishedAt = Date.now();
        }
      } finally {
        await this.persist();
        this.notifyWaiters(entry);
        this.compact();
      }
    })();
    return jobId;
  }

  /** Resolve once the job reaches a terminal state (SUCCEEDED / FAILED / CANCELLED). */
  async wait(jobId: string): Promise<LocalJobView> {
    await this.loadIfNeeded();
    const entry = this.jobs.get(jobId);
    if (!entry) throw new Error(`unknown local job: ${jobId}`);
    if (entry.status !== 'RUNNING') return this.view(entry);
    return new Promise<LocalJobView>((resolve) => {
      const list = this.waiters.get(jobId) ?? [];
      list.push(resolve);
      this.waiters.set(jobId, list);
    });
  }

  private notifyWaiters(entry: JobEntry): void {
    const list = this.waiters.get(entry.jobId);
    if (!list?.length) return;
    this.waiters.delete(entry.jobId);
    const view = this.view(entry);
    for (const resolve of list) resolve(view);
  }

  async get(jobId: string): Promise<LocalJobView | undefined> {
    await this.loadIfNeeded();
    const entry = this.jobs.get(jobId);
    return entry ? this.view(entry) : undefined;
  }

  async cancel(jobId: string): Promise<LocalJobView | undefined> {
    await this.loadIfNeeded();
    const entry = this.jobs.get(jobId);
    if (!entry) return undefined;
    if (entry.status === 'RUNNING') {
      entry.cancel?.();
      entry.status = 'CANCELLED';
      entry.finishedAt = Date.now();
      await this.persist();
      this.notifyWaiters(entry);
    }
    return this.view(entry);
  }

  async cancelByRunId(runId: number): Promise<boolean> {
    await this.loadIfNeeded();
    const cancelledEntries: JobEntry[] = [];
    for (const entry of this.jobs.values()) {
      if (entry.runId === runId && entry.status === 'RUNNING') {
        entry.cancel?.();
        entry.status = 'CANCELLED';
        entry.finishedAt = Date.now();
        cancelledEntries.push(entry);
      }
    }
    if (cancelledEntries.length) {
      await this.persist();
      for (const entry of cancelledEntries) this.notifyWaiters(entry);
    }
    return cancelledEntries.length > 0;
  }

  private view(entry: JobEntry): LocalJobView {
    return {
      jobId: entry.jobId,
      runId: entry.runId,
      kind: entry.kind,
      status: entry.status,
      progress: entry.progress,
      message: entry.message,
      result: entry.result,
      errorCode: entry.errorCode,
      errorMessage: entry.errorMessage,
      createdAt: entry.createdAt,
      finishedAt: entry.finishedAt,
    };
  }

  private compact(): void {
    if (this.jobs.size <= MAX_JOBS) return;
    const done = [...this.jobs.values()]
      .filter((job) => job.status !== 'RUNNING')
      .sort((left, right) => left.createdAt - right.createdAt);
    for (const job of done.slice(0, done.length - KEEP_FINISHED_JOBS)) {
      this.jobs.delete(job.jobId);
    }
    void this.persist();
  }
}
