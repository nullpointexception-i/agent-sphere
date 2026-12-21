import { AUTH_STORAGE_KEY } from '@/constants/api';
import { getApiOrigin } from '@/utils/runtimeEnv';

export interface StoredUser {
  id: number;
  username: string;
  displayName: string;
  englishName?: string;
  email?: string;
  avatar?: string;
  token: string;
  status?: string;
  demo?: boolean;
  superAdmin?: boolean;
  roles?: string[];
  permissions?: string[];
  currentTenantId?: number;
  currentTenantName?: string;
  ssoProviderCode?: string;
  ssoSubject?: string;
}

/**
 * Desktop clients can switch between online and local backends; each origin
 * keeps its own session instead of overwriting the other. The web build has no
 * API origin and keeps the legacy single key.
 */
export function authStorageKey(): string {
  const origin = getApiOrigin();
  return origin ? `${AUTH_STORAGE_KEY}:${origin}` : AUTH_STORAGE_KEY;
}

const SUPER_ADMIN_FLAG_TRUE = 'YES';

export function normalizeSuperAdminFlag(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value === 1;
  if (typeof value !== 'string') return false;
  return value.trim().toUpperCase() === SUPER_ADMIN_FLAG_TRUE;
}

export function isSuperAdminUser(user: unknown): boolean {
  return normalizeSuperAdminFlag((user as { superAdmin?: unknown } | null)?.superAdmin);
}

export function normalizeStoredUser(raw: any): StoredUser {
  return {
    ...(raw as StoredUser),
    superAdmin: normalizeSuperAdminFlag(raw?.superAdmin),
  };
}

export function getStoredUser(): StoredUser | null {
  try {
    const key = authStorageKey();
    let raw = localStorage.getItem(key);
    if (!raw && key !== AUTH_STORAGE_KEY) {
      // First desktop launch after the upgrade: adopt the legacy single-server
      // session for the active environment and remove the old key.
      raw = localStorage.getItem(AUTH_STORAGE_KEY);
      if (raw) {
        localStorage.setItem(key, raw);
        localStorage.removeItem(AUTH_STORAGE_KEY);
      }
    }
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const value = parsed?.data && typeof parsed.data === 'object' && !parsed.username ? parsed.data : parsed;
    return value?.token ? normalizeStoredUser(value) : null;
  } catch {
    return null;
  }
}

export function getToken(): string | null {
  return getStoredUser()?.token ?? null;
}

export function setStoredUser(user: StoredUser): void {
  localStorage.setItem(authStorageKey(), JSON.stringify(normalizeStoredUser(user)));
}

export function clearStoredUser(): void {
  localStorage.removeItem(authStorageKey());
}
