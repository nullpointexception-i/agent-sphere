import { AUTH_STORAGE_KEY } from '@/constants/api';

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

const storageKey = () => AUTH_STORAGE_KEY;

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
    const raw = localStorage.getItem(storageKey());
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
  localStorage.setItem(storageKey(), JSON.stringify(normalizeStoredUser(user)));
}

export function clearStoredUser(): void {
  localStorage.removeItem(storageKey());
}
