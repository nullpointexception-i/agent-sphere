import { UI_STORAGE_KEYS } from '@/constants/ui';

export const TENANT_SCOPED_SESSION_KEYS = [
  UI_STORAGE_KEYS.SELECTED_INSTANCE,
  UI_STORAGE_KEYS.OPEN_SESSION_TABS,
  UI_STORAGE_KEYS.ACTIVE_SESSION_BY_INSTANCE,
  UI_STORAGE_KEYS.SESSION_LIST_OPEN,
] as const;

export function clearTenantScopedStorage(): void {
  if (typeof window === 'undefined') return;
  for (const key of TENANT_SCOPED_SESSION_KEYS) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore unavailable storage.
    }
  }
}
