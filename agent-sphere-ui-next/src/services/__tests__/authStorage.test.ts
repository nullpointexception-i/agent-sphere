import {
  authStorageKey,
  clearStoredUser,
  getStoredUser,
  setStoredUser,
  type StoredUser,
} from '@/services/auth';

function useOrigin(origin: string): void {
  window.__AS_RUNTIME__ = origin
    ? {
        desktop: true,
        apiOrigin: origin,
        webOrigin: origin,
      }
    : undefined;
}

function user(token: string, username: string): StoredUser {
  return {
    id: 1,
    username,
    displayName: username,
    token,
  };
}

describe('per-environment login storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useOrigin('');
  });

  afterEach(() => {
    window.__AS_RUNTIME__ = undefined;
  });

  it('keeps the legacy key in the web build', () => {
    expect(authStorageKey()).toBe('agent-user');
    setStoredUser(user('web-token', 'dave'));
    expect(window.localStorage.getItem('agent-user')).toContain('web-token');
    expect(getStoredUser()?.token).toBe('web-token');
  });

  it('uses one login key per desktop server origin', () => {
    useOrigin('https://as.example.com');
    expect(authStorageKey()).toBe('agent-user:https://as.example.com');
    setStoredUser(user('online-token', 'alice'));

    useOrigin('http://localhost:8080');
    expect(getStoredUser()).toBeNull();
    setStoredUser(user('local-token', 'bob'));

    useOrigin('https://as.example.com');
    expect(getStoredUser()?.token).toBe('online-token');

    useOrigin('http://localhost:8080');
    expect(getStoredUser()?.token).toBe('local-token');
  });

  it('clears only the current environment on logout', () => {
    useOrigin('https://as.example.com');
    setStoredUser(user('online-token', 'alice'));
    useOrigin('http://localhost:8080');
    setStoredUser(user('local-token', 'bob'));

    clearStoredUser();

    expect(getStoredUser()).toBeNull();
    useOrigin('https://as.example.com');
    expect(getStoredUser()?.token).toBe('online-token');
  });

  it('migrates the legacy single-server session into the current origin', () => {
    window.localStorage.setItem(
      'agent-user',
      JSON.stringify(user('legacy', 'carol')),
    );
    useOrigin('https://as.example.com');

    expect(getStoredUser()?.token).toBe('legacy');
    expect(window.localStorage.getItem('agent-user')).toBeNull();
    expect(
      window.localStorage.getItem('agent-user:https://as.example.com'),
    ).toContain('legacy');
  });

  it('reuses an existing scoped session instead of migrating', () => {
    window.localStorage.setItem(
      'agent-user',
      JSON.stringify(user('legacy', 'carol')),
    );
    window.localStorage.setItem(
      'agent-user:https://as.example.com',
      JSON.stringify(user('scoped', 'dana')),
    );
    useOrigin('https://as.example.com');

    expect(getStoredUser()?.token).toBe('scoped');
    expect(window.localStorage.getItem('agent-user')).toContain('legacy');
  });
});
