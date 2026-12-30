import { API_BASE } from '@/constants/api';
import type { TimelineImageRef } from '@/models/timeline';
import { resolveApiUrl } from '@/utils/runtimeEnv';

const HTTP_PREFIX = /^https?:\/\//i;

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


