import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { paths } from '../config/paths';

export interface LocalArtifact {
  ref: string;
  path: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  createdAt: number;
}

type ArtifactMetadata = Omit<LocalArtifact, 'ref' | 'path' | 'fileName' | 'sizeBytes' | 'createdAt'> & {
  fileName?: string;
};

export interface ArtifactLimits {
  ttlHours: number;
  maxEntries: number;
  maxBytes: number;
}

/**
 * Video/audio files stay on the desktop. The cloud only receives an opaque
 * `ref`; the backend never stores the bytes or the path.
 */
export class LocalArtifactRegistry {
  private readonly entries = new Map<string, LocalArtifact>();
  private loaded = false;

  constructor(
    private readonly workspaceRoot: () => string,
    private readonly limits?: () => ArtifactLimits,
  ) {}

  private registryFile(): string {
    return path.join(paths.userData(), 'local-artifacts.json');
  }

  private artifactsDir(): string {
    return path.join(this.workspaceRoot(), 'artifacts');
  }

  private async loadIfNeeded(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = JSON.parse(await readFile(this.registryFile(), 'utf8')) as LocalArtifact[];
      for (const entry of raw) {
        if (entry?.ref && entry?.path) this.entries.set(entry.ref, entry);
      }
    } catch {
      // no registry yet
    }
  }

  private async persist(): Promise<void> {
    const file = this.registryFile();
    await mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify([...this.entries.values()], null, 2));
    await rename(tmp, file);
  }

  async artifactPath(fileName: string): Promise<string> {
    await mkdir(this.artifactsDir(), { recursive: true });
    const safe = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
    return path.join(this.artifactsDir(), `${randomUUID()}-${safe}`);
  }

  async register(filePath: string, metadata: ArtifactMetadata): Promise<LocalArtifact> {
    await this.loadIfNeeded();
    const info = await stat(filePath);
    const ref = randomUUID();
    const artifact: LocalArtifact = {
      ref,
      path: filePath,
      fileName: metadata.fileName ?? path.basename(filePath),
      contentType: metadata.contentType,
      sizeBytes: info.size,
      durationSec: metadata.durationSec,
      width: metadata.width,
      height: metadata.height,
      createdAt: Date.now(),
    };
    this.entries.set(ref, artifact);
    await this.persist();
    void this.cleanup();
    return artifact;
  }

  async resolve(ref: string): Promise<LocalArtifact | undefined> {
    await this.loadIfNeeded();
    const entry = this.entries.get(ref);
    if (!entry) return undefined;
    try {
      const info = await stat(entry.path);
      if (!info.isFile() || info.size === 0) return undefined;
      return entry;
    } catch {
      return undefined;
    }
  }

  async remove(ref: string): Promise<void> {
    await this.loadIfNeeded();
    this.entries.delete(ref);
    await this.persist();
  }

  async list(): Promise<LocalArtifact[]> {
    await this.loadIfNeeded();
    return [...this.entries.values()];
  }

  async cleanup(): Promise<void> {
    await this.loadIfNeeded();
    const limits = this.limits?.() ?? {
      ttlHours: 168,
      maxEntries: 200,
      maxBytes: 2 * 1024 * 1024 * 1024,
    };
    const ttlMs = Math.max(0, limits.ttlHours) * 60 * 60 * 1000;
    const now = Date.now();
    const sorted = [...this.entries.values()].sort((left, right) => left.createdAt - right.createdAt);
    let total = sorted.reduce((sum, entry) => sum + entry.sizeBytes, 0);
    let changed = false;
    for (const entry of sorted) {
      if (this.entries.size <= 1) break;
      const expired = ttlMs > 0 && now - entry.createdAt > ttlMs;
      const overCount = this.entries.size > limits.maxEntries;
      const overBytes = total > limits.maxBytes;
      if (!expired && !overCount && !overBytes) continue;
      try {
        await unlink(entry.path);
      } catch {
        // already removed
      }
      this.entries.delete(entry.ref);
      total -= entry.sizeBytes;
      changed = true;
    }
    if (changed) {
      await this.persist();
    }
  }
}
