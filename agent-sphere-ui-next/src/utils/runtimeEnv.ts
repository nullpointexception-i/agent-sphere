import type { AppLocale } from '@/constants/locale';

export interface DesktopRuntimeConfig {
  desktop?: boolean;
  apiOrigin?: string;
  webOrigin?: string;
  appVersion?: string;
  platform?: string;
  configured?: boolean;
  /** Main-process resolved desktop locale (explicit setting or system fallback). */
  locale?: AppLocale;
  /** Electron BrowserWindow id for the current renderer window. */
  windowId?: number;
}

declare global {
  interface Window {
    __AS_RUNTIME__?: DesktopRuntimeConfig;
    agentSphereDesktop?: unknown;
  }
}

export function isDesktop(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.__AS_RUNTIME__?.desktop);
}

/** BrowserWindow id supplied by the desktop main process when available. */
export function getDesktopWindowId(): number | null {
  if (typeof window === 'undefined' || !isDesktop()) return null;
  const id = window.__AS_RUNTIME__?.windowId;
  return typeof id === 'number' && Number.isFinite(id) ? id : null;
}

/** Resolved desktop locale supplied by the main process bootstrap. */
export function getDesktopLocale(): AppLocale | null {
  if (typeof window === 'undefined' || !isDesktop()) return null;
  const locale = window.__AS_RUNTIME__?.locale;
  return locale === 'zh-CN' || locale === 'en-US' ? locale : null;
}

export function desktopOverlayClassName(base: string): string {
  return isDesktop() ? `${base} desktop-overlay-drawer` : base;
}

export function getApiOrigin(): string {
  if (typeof window === 'undefined') return '';
  return (window.__AS_RUNTIME__?.apiOrigin ?? '').replace(/\/+$/, '');
}

export function getWebOrigin(): string {
  if (typeof window === 'undefined') return '';
  return (window.__AS_RUNTIME__?.webOrigin || window.location.origin).replace(
    /\/+$/,
    '',
  );
}

/** Dynamic API base: relative on the web, absolute in the desktop runtime. */
export function getApiBase(): string {
  const origin = getApiOrigin();
  return origin ? `${origin}/api/v1` : '/api/v1';
}

/**
 * Resolves a backend-returned path such as `/api/v1/files/abc` against the
 * desktop API origin. Absolute URLs and other schemes are left untouched.
 */
export function resolveApiUrl(url?: string | null): string {
  const value = (url ?? '').trim();
  if (!value) return '';
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) {
    return value;
  }
  if (!value.startsWith('/')) return value;
  const origin = getApiOrigin();
  return origin ? `${origin}${value}` : value;
}

/** Builds an absolute web URL for links opened outside the renderer. */
export function resolveWebUrl(path?: string | null): string {
  const value = (path ?? '').trim();
  if (!value) return getWebOrigin();
  if (/^[a-z][a-z0-9+.-]*:/i.test(value) || value.startsWith('//')) {
    return value;
  }
  const base = getWebOrigin();
  try {
    return new URL(value.startsWith('/') ? value : `/${value}`, base).href;
  } catch {
    return value;
  }
}

/** Desktop client version, empty in the web build. */
export function getAppVersion(): string {
  if (typeof window === 'undefined') return '';
  return window.__AS_RUNTIME__?.appVersion || '';
}
