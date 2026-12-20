import { getWebOrigin } from '@/utils/runtimeEnv';

export function resolveExternalAppUrl(entryUrl?: string): string {
  if (!entryUrl) return '';
  if (/^https?:\/\//i.test(entryUrl)) return entryUrl;
  const base = getWebOrigin() || window.location.origin;
  try {
    return new URL(entryUrl, base).href;
  } catch {
    return entryUrl;
  }
}
