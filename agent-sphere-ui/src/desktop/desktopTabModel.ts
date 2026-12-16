/** Small pure helpers for the desktop browser tab shell (kept away from React for unit tests). */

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
  return path === '/user' || path.startsWith('/user/');
}
