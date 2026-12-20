import { execFile, spawn } from 'node:child_process';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { paths } from '../config/paths';

export interface ProcessSnapshotEntry {
  pid: number;
  ppid: number;
  pgid?: number;
  name?: string;
  sessionId?: number;
  createdAt?: number;
}

interface StoredProcessEntry {
  commandId: string;
  runId: number;
  pids: number[];
}

const IS_WINDOWS = process.platform === 'win32';
const KILL_WAIT_MS = 2_000;
const ACTIVE_PROCESS_FILE = 'local-active-processes.json';

export function isProcessAlive(pid: number): boolean {
  if (!Number.isFinite(pid) || pid <= 0 || pid === process.pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

export function snapshotProcesses(): Promise<ProcessSnapshotEntry[]> {
  if (IS_WINDOWS) {
    const script =
      'Get-CimInstance Win32_Process | ForEach-Object { $c = [DateTimeOffset]$_.CreationDate; ' +
      '"{0}|{1}|{2}|{3}|{4}" -f $_.ProcessId, $_.ParentProcessId, $_.SessionId, ' +
      '$_.Name, $c.ToUnixTimeMilliseconds() }';
    return new Promise((resolve) => {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', script],
        { windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
        (error, stdout) => {
          if (error) {
            resolve([]);
            return;
          }
          const entries: ProcessSnapshotEntry[] = [];
          for (const line of String(stdout).split(/\r?\n/)) {
            const [pidText, ppidText, sessionText, name, createdText] = line.trim().split('|');
            const pid = Number(pidText);
            const ppid = Number(ppidText);
            if (Number.isFinite(pid) && pid > 0 && Number.isFinite(ppid)) {
              const sessionId = Number(sessionText);
              const createdAt = Number(createdText);
              entries.push({
                pid,
                ppid,
                name,
                sessionId: Number.isFinite(sessionId) ? sessionId : undefined,
                createdAt: Number.isFinite(createdAt) ? createdAt : undefined,
              });
            }
          }
          resolve(entries);
        },
      );
    });
  }
  return new Promise((resolve) => {
    execFile(
      'ps',
      ['-A', '-o', 'pid=,ppid=,pgid='],
      { maxBuffer: 4 * 1024 * 1024 },
      (error, stdout) => {
        if (error) {
          resolve([]);
          return;
        }
        const entries: ProcessSnapshotEntry[] = [];
        for (const line of String(stdout).split(/\r?\n/)) {
          const parts = line.trim().split(/\s+/).map(Number);
          if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
            entries.push({ pid: parts[0], ppid: parts[1], pgid: parts[2] });
          }
        }
        resolve(entries);
      },
    );
  });
}

/** Collect every descendant pid of the given roots from one snapshot. */
export function collectDescendants(
  snapshot: ProcessSnapshotEntry[],
  roots: Iterable<number>,
): Set<number> {
  const children = new Map<number, number[]>();
  for (const entry of snapshot) {
    const list = children.get(entry.ppid);
    if (list) list.push(entry.pid);
    else children.set(entry.ppid, [entry.pid]);
  }
  const result = new Set<number>();
  const stack = [...roots];
  while (stack.length) {
    const parent = stack.pop() as number;
    if (result.has(parent)) continue;
    result.add(parent);
    for (const child of children.get(parent) ?? []) {
      if (!result.has(child)) stack.push(child);
    }
  }
  return result;
}

/** Collect every process in the same Unix process group as one of the roots. */
export function collectProcessGroup(
  snapshot: ProcessSnapshotEntry[],
  pgid: number,
): Set<number> {
  const result = new Set<number>();
  if (!Number.isFinite(pgid) || pgid <= 0) return result;
  for (const entry of snapshot) {
    if (entry.pgid === pgid) result.add(entry.pid);
  }
  return result;
}

const WMI_HOST_PROCESS_NAME = 'wmiprvse.exe';

/**
 * Collect processes launched via the WMI Win32_Process.Create host after `sinceMs`.
 * WMI reparents those processes under WmiPrvSE.exe, so they are not reachable from the
 * shell process through ParentProcessId traversal even though the command started them.
 */
export function collectWmiSpawned(
  snapshot: ProcessSnapshotEntry[],
  sinceMs: number,
  sessionId?: number,
): Set<number> {
  const result = new Set<number>();
  if (!Number.isFinite(sinceMs)) return result;
  const byPid = new Map<number, ProcessSnapshotEntry>();
  for (const entry of snapshot) byPid.set(entry.pid, entry);
  for (const entry of snapshot) {
    if (!entry.createdAt || entry.createdAt < sinceMs) continue;
    if (sessionId !== undefined && entry.sessionId !== undefined && entry.sessionId !== sessionId) {
      continue;
    }
    const parent = byPid.get(entry.ppid);
    if (parent?.name?.toLowerCase() === WMI_HOST_PROCESS_NAME) {
      result.add(entry.pid);
    }
  }
  return result;
}

export function killProcessTree(pid: number, includeProcessGroup = false): void {
  if (!Number.isFinite(pid) || pid <= 0 || pid === process.pid) return;
  if (IS_WINDOWS) {
    try {
      spawn('taskkill', ['/PID', String(pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      });
    } catch {
      // process already gone
    }
    return;
  }
  if (includeProcessGroup) {
    try {
      process.kill(-pid, 'SIGKILL');
      return;
    } catch {
      // fall through to direct pid kill
    }
  }
  try {
    process.kill(pid, 'SIGKILL');
  } catch {
    // already gone
  }
}

/** Best-effort durable list of managed processes so a desktop restart can clean up leftovers. */
export class ActiveProcessStore {
  private entries = new Map<string, StoredProcessEntry>();
  private loaded: Promise<void> | null = null;
  private writeChain: Promise<void> = Promise.resolve();

  private file(): string {
    return path.join(paths.userData(), ACTIVE_PROCESS_FILE);
  }

  private load(): Promise<void> {
    if (!this.loaded) {
      this.loaded = (async () => {
        try {
          const raw = JSON.parse(await readFile(this.file(), 'utf8')) as StoredProcessEntry[];
          for (const entry of raw) {
            if (entry?.commandId) this.entries.set(entry.commandId, entry);
          }
        } catch {
          // no registry yet
        }
      })();
    }
    return this.loaded;
  }

  private persist(): Promise<void> {
    this.writeChain = this.writeChain.then(async () => {
      try {
        const file = this.file();
        await mkdir(path.dirname(file), { recursive: true });
        const tmp = `${file}.${process.pid}.tmp`;
        await writeFile(tmp, JSON.stringify([...this.entries.values()], null, 2));
        await rename(tmp, file);
      } catch {
        // persistence is best effort
      }
    });
    return this.writeChain;
  }

  async record(commandId: string, runId: number, pids: number[]): Promise<void> {
    await this.load();
    this.entries.set(commandId, { commandId, runId, pids: [...new Set(pids)] });
    await this.persist();
  }

  async remove(commandId: string): Promise<void> {
    await this.load();
    if (!this.entries.delete(commandId)) return;
    await this.persist();
  }

  async cleanupStale(): Promise<Array<{ commandId: string; runId: number }>> {
    await this.load();
    if (!this.entries.size) return [];
    const stale: Array<{ commandId: string; runId: number }> = [];
    for (const entry of this.entries.values()) {
      for (const pid of entry.pids) {
        if (isProcessAlive(pid)) killProcessTree(pid);
      }
      stale.push({ commandId: entry.commandId, runId: entry.runId });
    }
    this.entries.clear();
    await this.persist();
    return stale;
  }
}

export async function waitForProcessExit(pid: number, timeoutMs = KILL_WAIT_MS): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (!isProcessAlive(pid)) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
