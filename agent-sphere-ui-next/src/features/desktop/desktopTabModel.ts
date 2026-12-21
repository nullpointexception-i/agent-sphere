/** Small pure helpers for the desktop browser tab shell (kept away from React for unit tests). */

export const DESKTOP_AUTH_ROUTE_PREFIX = '/user';

/**
 * Normalizes a URL for equality checks (bookmark matching): `https://example.com` and
 * `https://example.com/` compare equal. Falls back to the trimmed raw string if parsing fails.
 */
export function comparableUrl(raw?: string | null): string {
  const value = (raw || '').trim();
  if (!value) return '';
  try {
    return new URL(value).toString();
  } catch {
    return value;
  }
}

/** Routes that render the login/registration flow; the desktop tab shell stays hidden there. */
export function isAuthRoute(pathname?: string | null): boolean {
  const path = (pathname || '').trim();
  return (
    path === DESKTOP_AUTH_ROUTE_PREFIX ||
    path.startsWith(`${DESKTOP_AUTH_ROUTE_PREFIX}/`)
  );
}
