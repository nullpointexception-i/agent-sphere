import path from 'node:path';

/** Normalize an app name/path for allowlist comparison (Windows-style extension is optional). */
export function normalizeApp(value: string): string {
  const base = path.basename(value.trim()).toLowerCase();
  return base.endsWith('.exe') ? base.slice(0, -4) : base;
}

/** Return the configured allowlist entry matching the requested app, if any. */
export function findAllowedApp(
  allowedApps: string[] | undefined,
  requested: string,
): string | null {
  const key = normalizeApp(requested);
  if (!key) return null;
  return (allowedApps ?? []).find((item) => normalizeApp(item) === key) ?? null;
}

export function appKey(requested: string): string {
  return normalizeApp(requested) || requested.trim().toLowerCase();
}
