import { getWebOrigin } from '@/utils/runtimeEnv';

/**
 * External application entry URLs may be absolute or mounted under the AS web
 * origin (for example `/apps/insight/`). The desktop client runs the UI from a
 * custom scheme, so relative entries must be resolved against the configured
 * web origin instead of the renderer origin.
 */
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
