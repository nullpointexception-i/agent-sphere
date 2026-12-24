import { API_BASE } from '@/constants/api';
import { TIMELINE_KIND } from '@/constants/timeline';
import {
  rowImages,
  rowKind,
  type TimelineImageRef,
  type TimelineRow,
} from '@/models/timeline';
import { resolveApiUrl } from '@/utils/runtimeEnv';

const HTTP_PREFIX = /^https?:\/\//i;
const MARKDOWN_IMAGE_PATTERN =
  /!\[[^\]]*\]\(\s*([^)\s]+)(?:\s+["'][^"']*["'])?\s*\)/g;

export function isExternalImageUrl(value?: string | null): boolean {
  const src = (value ?? '').trim();
  return Boolean(src) && HTTP_PREFIX.test(src);
}

/** Resolves an internal `/api/v1/files/{fileKey}` URL (relative or absolute) to its fileKey. */
export function resolveFileKeyFromUrl(value?: string | null): string | null {
  const src = (value ?? '').trim();
  if (!src || (!src.startsWith('/') && !HTTP_PREFIX.test(src))) {
    return null;
  }
  try {
    const resolved = resolveApiUrl(src);
    const url = new URL(resolved, 'http://local.invalid');
    const basePath = new URL(API_BASE, 'http://local.invalid').pathname.replace(
      /\/+$/,
      '',
    );
    const prefix = `${basePath}/files/`;
    if (!url.pathname.startsWith(prefix)) return null;
    const rest = url.pathname.slice(prefix.length);
    if (!rest || rest.includes('/')) return null;
    return decodeURIComponent(rest);
  } catch {
    return null;
  }
}

export function timelineImageKey(image: TimelineImageRef): string {
  if (image.fileKey) return `file:${image.fileKey}`;
  if (image.url) return `url:${image.url}`;
  return '';
}

export function dedupeTimelineImages(
  images: TimelineImageRef[],
): TimelineImageRef[] {
  const seen = new Set<string>();
  const result: TimelineImageRef[] = [];
  for (const image of images) {
    const key = timelineImageKey(image);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(image);
  }
  return result;
}

/**
 * Collects each run's tool-produced images and attaches them to the final assistant row of that run.
 * Tool rows still render their own images; the assistant bubble shows the run-level gallery as well.
 */
export function assistantRunImageGallery(
  rows: TimelineRow[],
): Map<number, TimelineImageRef[]> {
  const imagesByRun = new Map<string, TimelineImageRef[]>();
  const lastAssistantSeqByRun = new Map<string, number>();
  for (const row of rows ?? []) {
    if (row?.runId === null || row?.runId === undefined) continue;
    const runKey = String(row.runId);
    const kind = rowKind(row);
    if (kind === TIMELINE_KIND.ASSISTANT) {
      const seq = Number(row.seq);
      if (Number.isFinite(seq)) lastAssistantSeqByRun.set(runKey, seq);
      continue;
    }
    if (kind === TIMELINE_KIND.TOOL || kind === TIMELINE_KIND.BACKGROUND_JOB) {
      const images = rowImages(row);
      if (!images.length) continue;
      const existing = imagesByRun.get(runKey) ?? [];
      imagesByRun.set(runKey, dedupeTimelineImages([...existing, ...images]));
    }
  }
  const gallery = new Map<number, TimelineImageRef[]>();
  for (const [runKey, images] of imagesByRun) {
    const seq = lastAssistantSeqByRun.get(runKey);
    if (seq != null && images.length) {
      gallery.set(seq, images);
    }
  }
  return gallery;
}

export function extractMarkdownImageSources(text: string): string[] {
  if (!text) return [];
  const pattern = new RegExp(
    MARKDOWN_IMAGE_PATTERN.source,
    MARKDOWN_IMAGE_PATTERN.flags,
  );
  const sources: string[] = [];
  let match = pattern.exec(text);
  while (match !== null) {
    if (match[1]) sources.push(match[1].trim());
    match = pattern.exec(text);
  }
  return sources;
}

/** Whether the reply already embeds the image via Markdown, avoiding a duplicate gallery entry. */
export function replyReferencesImage(
  reply: string,
  image: TimelineImageRef,
): boolean {
  for (const src of extractMarkdownImageSources(reply ?? '')) {
    if (image.fileKey && resolveFileKeyFromUrl(src) === image.fileKey) {
      return true;
    }
    if (
      image.url &&
      (src === image.url || resolveApiUrl(src) === resolveApiUrl(image.url))
    ) {
      return true;
    }
  }
  return false;
}
