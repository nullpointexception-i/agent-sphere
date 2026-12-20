import {
  getStoredUser,
  isSuperAdminUser,
  normalizeStoredUser,
  normalizeSuperAdminFlag,
  setStoredUser,
} from '@/services/auth';

const baseUser = {
  id: 1,
  username: 'tester',
  displayName: 'Tester',
  token: 'token-1',
};

describe('auth helpers', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('normalizes backend superAdmin flag values', () => {
    expect(normalizeSuperAdminFlag(true)).toBe(true);
    expect(normalizeSuperAdminFlag(1)).toBe(true);
    expect(normalizeSuperAdminFlag('YES')).toBe(true);
    expect(normalizeSuperAdminFlag(' yes ')).toBe(true);
    expect(normalizeSuperAdminFlag(false)).toBe(false);
    expect(normalizeSuperAdminFlag(0)).toBe(false);
    expect(normalizeSuperAdminFlag('NO')).toBe(false);
    expect(normalizeSuperAdminFlag(null)).toBe(false);
    expect(normalizeSuperAdminFlag(undefined)).toBe(false);
  });

  it('normalizes stored users and legacy string flags', () => {
    const normalized = normalizeStoredUser({ ...baseUser, superAdmin: 'NO' });
    expect(normalized.superAdmin).toBe(false);
    expect(normalizeStoredUser({ ...baseUser, superAdmin: 'YES' }).superAdmin).toBe(
      true,
    );

    window.localStorage.setItem(
      'agent-user',
      JSON.stringify({ ...baseUser, superAdmin: 'NO' }),
    );
    const stored = getStoredUser();
    expect(stored?.superAdmin).toBe(false);
    expect(isSuperAdminUser(stored)).toBe(false);
  });

  it('persists normalized boolean superAdmin values', () => {
    setStoredUser(
      normalizeStoredUser({ ...baseUser, superAdmin: 'YES' }) as any,
    );
    const raw = JSON.parse(window.localStorage.getItem('agent-user') || '{}');
    expect(raw.superAdmin).toBe(true);
    expect(getStoredUser()?.superAdmin).toBe(true);
    expect(isSuperAdminUser(getStoredUser())).toBe(true);
  });
});
