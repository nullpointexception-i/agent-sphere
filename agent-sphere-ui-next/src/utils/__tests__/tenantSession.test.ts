import { AUTH_STORAGE_KEY } from '@/constants/api';
import { UI_STORAGE_KEYS } from '@/constants/ui';
import {
  clearTenantScopedStorage,
  TENANT_SCOPED_SESSION_KEYS,
} from '@/utils/tenantSession';

describe('tenant session storage cleanup', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it('removes tenant scoped session keys only', () => {
    for (const key of TENANT_SCOPED_SESSION_KEYS) {
      window.sessionStorage.setItem(key, 'value');
    }
    window.sessionStorage.setItem(UI_STORAGE_KEYS.DOCK_WIDTH, '420');
    window.sessionStorage.setItem('unrelated-key', 'keep');
    window.localStorage.setItem(UI_STORAGE_KEYS.DOCK_WIDTH, '420');
    window.localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({ token: 'token-1' }),
    );

    clearTenantScopedStorage();

    for (const key of TENANT_SCOPED_SESSION_KEYS) {
      expect(window.sessionStorage.getItem(key)).toBeNull();
    }
    expect(window.sessionStorage.getItem(UI_STORAGE_KEYS.DOCK_WIDTH)).toBe(
      '420',
    );
    expect(window.sessionStorage.getItem('unrelated-key')).toBe('keep');
    expect(window.localStorage.getItem(UI_STORAGE_KEYS.DOCK_WIDTH)).toBe('420');
    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).toContain('token-1');
  });
});
