import type { DesktopSettings } from '../../shared/types';

export const DEFAULT_CONSOLE_PATH = '/chat';

function parseOrigin(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return undefined;
    }
    return parsed.origin;
  } catch {
    return undefined;
  }
}

export function resolveWebOrigin(
  settings: Pick<DesktopSettings, 'serverUrl' | 'webOrigin'>,
): string {
  return (
    parseOrigin(settings.webOrigin) ??
    parseOrigin(settings.serverUrl) ??
    ''
  );
}

export function resolveRemoteEntryUrl(
  settings: Pick<DesktopSettings, 'serverUrl' | 'webOrigin'>,
  path: string = DEFAULT_CONSOLE_PATH,
  devUrl?: string,
): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const devOrigin = parseOrigin(devUrl);
  const origin = devOrigin ?? resolveWebOrigin(settings);
  return origin ? `${origin}${normalizedPath}` : '';
}

export function getTrustedWebOrigins(
  settings: Pick<DesktopSettings, 'serverUrl' | 'webOrigin'>,
  devUrl?: string,
): Set<string> {
  const origins = new Set<string>();
  const devOrigin = parseOrigin(devUrl);
  if (devOrigin) origins.add(devOrigin);
  const entryOrigin = resolveWebOrigin(settings);
  if (entryOrigin) origins.add(entryOrigin);
  return origins;
}

export function isUrlFromOrigins(
  url: string | undefined | null,
  origins: Set<string>,
): boolean {
  if (!url) return false;
  try {
    return origins.has(new URL(url).origin);
  } catch {
    return false;
  }
}

export function isFallbackUrl(
  url: string | undefined | null,
  fallbackOrigin: string = 'app://fallback',
): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    const fallback = new URL(fallbackOrigin);
    return (
      parsed.protocol === fallback.protocol &&
      parsed.hostname === fallback.hostname
    );
  } catch {
    return false;
  }
}
