import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AUTH_STORAGE_KEY } from '@/constants/api';
import { ROUTES } from '@/constants/routes';
import { UI_STORAGE_KEYS } from '@/constants/ui';
import { getStoredUser } from '@/services/auth';
import { TENANT_SCOPED_SESSION_KEYS } from '@/utils/tenantSession';

const mockAuthApi = {
  me: jest.fn(),
};
const mockTenantApi = {
  switchTenant: jest.fn(),
};
const mockHistory: {
  location: { pathname: string; search: string };
  replace: jest.Mock;
  push: jest.Mock;
} = {
  location: { pathname: ROUTES.CHAT, search: '' },
  replace: jest.fn(),
  push: jest.fn(),
};

jest.mock('@umijs/max', () => ({ history: mockHistory }));
jest.mock('@/services/agentSphere/api', () => ({
  authApi: mockAuthApi,
  tenantApi: mockTenantApi,
}));

const initialUser = {
  id: 1,
  username: 'tester',
  displayName: 'Tester',
  token: 'token-1',
  currentTenantId: 1,
  currentTenantName: 'Tenant A',
  permissions: ['chat:read'],
};

function storedUser() {
  return getStoredUser();
}

function makeResponse(user: any) {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    token: user.token,
    currentTenantId: user.currentTenantId,
    currentTenantName: user.currentTenantName,
    permissions: user.permissions,
  };
}

let authModule: typeof import('@/contexts/AuthContext');
let authRef: ReturnType<
  typeof import('@/contexts/AuthContext').useAuth
> | null = null;

function AuthProbe() {
  const auth = authModule.useAuth();
  authRef = auth;
  return (
    <div data-testid="auth-state">
      {`${auth.user?.currentTenantId ?? 'none'}:${auth.tenantEpoch}:${auth.switchingTenant ? '1' : '0'}:${auth.loading ? '1' : '0'}`}
    </div>
  );
}

function renderAuth(queryClient: QueryClient) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <authModule.AuthProvider>{children}</authModule.AuthProvider>
    </QueryClientProvider>
  );
  return render(<AuthProbe />, { wrapper });
}

async function flushInitialRefresh() {
  await waitFor(() => {
    expect(screen.getByTestId('auth-state').textContent).toMatch(/:0:0$/);
  });
}

describe('AuthContext tenant switching', () => {
  beforeAll(() => {
    authModule = require('@/contexts/AuthContext');
  });

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(initialUser));
    mockAuthApi.me.mockReset();
    mockAuthApi.me.mockImplementation(async () =>
      makeResponse(storedUser() || initialUser),
    );
    mockTenantApi.switchTenant.mockReset();
    mockHistory.replace.mockClear();
    mockHistory.location.pathname = ROUTES.CHAT;
    authRef = null;
  });

  it('switches tenant in a single transaction and resets tenant state', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const cancelSpy = jest.spyOn(queryClient, 'cancelQueries');
    const clearSpy = jest.spyOn(queryClient, 'clear');
    queryClient.setQueryData(['tenant', 1, 'session-usage', 9], {
      totalTokens: 1,
    });
    for (const key of TENANT_SCOPED_SESSION_KEYS) {
      window.sessionStorage.setItem(key, 'old');
    }
    window.sessionStorage.setItem(UI_STORAGE_KEYS.DOCK_WIDTH, '420');
    window.localStorage.setItem(UI_STORAGE_KEYS.DOCK_WIDTH, '420');
    mockHistory.location.pathname = ROUTES.CHAT_DETAIL(123);
    mockTenantApi.switchTenant.mockResolvedValue({
      currentTenantId: 2,
      currentTenantName: 'Tenant B',
    });

    renderAuth(queryClient);
    await flushInitialRefresh();

    await act(async () => {
      await authRef?.switchTenant(2);
    });

    expect(mockTenantApi.switchTenant).toHaveBeenCalledWith(2);
    expect(storedUser()).toMatchObject({
      token: 'token-1',
      currentTenantId: 2,
      currentTenantName: 'Tenant B',
    });
    expect(authRef?.user).toMatchObject({
      currentTenantId: 2,
      currentTenantName: 'Tenant B',
    });
    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(
      queryClient.getQueryData(['tenant', 1, 'session-usage', 9]),
    ).toBeUndefined();
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    for (const key of TENANT_SCOPED_SESSION_KEYS) {
      expect(window.sessionStorage.getItem(key)).toBeNull();
    }
    expect(window.sessionStorage.getItem(UI_STORAGE_KEYS.DOCK_WIDTH)).toBe(
      '420',
    );
    expect(window.localStorage.getItem(UI_STORAGE_KEYS.DOCK_WIDTH)).toBe('420');
    expect(window.localStorage.getItem(AUTH_STORAGE_KEY)).toContain('token-1');
    expect(mockHistory.replace).toHaveBeenCalledWith(ROUTES.CHAT);
    expect(authRef?.tenantEpoch).toBe(1);
    expect(authRef?.switchingTenant).toBe(false);
    expect(authRef?.user?.permissions).toEqual(['chat:read']);
  });

  it('uses the provided token when the switch response includes one', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    mockTenantApi.switchTenant.mockResolvedValue({
      currentTenantId: 2,
      currentTenantName: 'Tenant B',
      token: 'token-2',
    });

    renderAuth(queryClient);
    await flushInitialRefresh();
    await act(async () => {
      await authRef?.switchTenant(2);
    });

    expect(storedUser()?.token).toBe('token-2');
    expect(mockHistory.replace).not.toHaveBeenCalled();
    expect(authRef?.tenantEpoch).toBe(1);
  });

  it('keeps the previous tenant and caches when switching fails', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const cancelSpy = jest.spyOn(queryClient, 'cancelQueries');
    const clearSpy = jest.spyOn(queryClient, 'clear');
    queryClient.setQueryData(['tenant', 1, 'session-search'], { items: [1] });
    const sessionKey = TENANT_SCOPED_SESSION_KEYS[0];
    window.sessionStorage.setItem(sessionKey, 'old');
    mockHistory.location.pathname = ROUTES.CHAT_DETAIL(123);
    mockTenantApi.switchTenant.mockRejectedValue(new Error('switch failed'));

    renderAuth(queryClient);
    await flushInitialRefresh();

    let caught: unknown;
    await act(async () => {
      try {
        await authRef?.switchTenant(2);
      } catch (error) {
        caught = error;
      }
    });

    expect(caught).toBeInstanceOf(Error);
    expect(storedUser()).toMatchObject({
      currentTenantId: 1,
      currentTenantName: 'Tenant A',
    });
    expect(authRef?.user).toMatchObject({
      currentTenantId: 1,
      currentTenantName: 'Tenant A',
    });
    expect(cancelSpy).not.toHaveBeenCalled();
    expect(clearSpy).not.toHaveBeenCalled();
    expect(queryClient.getQueryData(['tenant', 1, 'session-search'])).toEqual({
      items: [1],
    });
    expect(window.sessionStorage.getItem(sessionKey)).toBe('old');
    expect(mockHistory.replace).not.toHaveBeenCalled();
    expect(authRef?.tenantEpoch).toBe(0);
    expect(authRef?.switchingTenant).toBe(false);
  });

  it('ignores switching to the current tenant', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderAuth(queryClient);
    await flushInitialRefresh();

    await act(async () => {
      await authRef?.switchTenant(1);
    });

    expect(mockTenantApi.switchTenant).not.toHaveBeenCalled();
    expect(authRef?.tenantEpoch).toBe(0);
  });
});
