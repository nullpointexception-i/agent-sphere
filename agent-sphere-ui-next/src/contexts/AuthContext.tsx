import { history } from '@umijs/max';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { ROUTES } from '@/constants/routes';
import { authApi, tenantApi } from '@/services/agentSphere/api';
import {
  clearStoredUser,
  getStoredUser,
  normalizeStoredUser,
  type StoredUser,
  setStoredUser,
} from '@/services/auth';
import { onUnauthorized } from '@/services/http';

interface AuthContextValue {
  user: StoredUser | null;
  permissions: string[];
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (
    username: string,
    password: string,
    repeatPassword: string,
  ) => Promise<void>;
  ssoExchange: (otc: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  switchTenant: (tenantId: number) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<StoredUser | null>(() => getStoredUser());
  const [loading, setLoading] = useState(true);

  const redirectToLogin = useCallback(() => {
    const current = history.location;
    if (current.pathname !== ROUTES.LOGIN) {
      history.replace(
        `${ROUTES.LOGIN}?redirect=${encodeURIComponent(current.pathname + current.search)}`,
      );
    }
  }, []);

  const refreshUser = useCallback(async () => {
    const stored = getStoredUser();
    if (!stored?.token) {
      setUser(null);
      return;
    }
    const profile = await authApi.me();
    const merged = normalizeStoredUser({
      ...stored,
      ...profile,
      token: profile?.token || stored.token,
    });
    setStoredUser(merged);
    setUser(merged);
  }, []);

  useEffect(() => {
    const off = onUnauthorized(() => {
      clearStoredUser();
      setUser(null);
      redirectToLogin();
    });
    void (async () => {
      try {
        await refreshUser();
      } catch {
        clearStoredUser();
        setUser(null);
      } finally {
        setLoading(false);
      }
    })();
    return off;
  }, [redirectToLogin, refreshUser]);

  const login = useCallback(
    async (username: string, password: string) => {
      const result = await authApi.login(username, password);
      const authUser = result?.user || result;
      if (!authUser?.token) throw new Error('Missing token in login response');
      const nextUser = normalizeStoredUser(authUser);
      setStoredUser(nextUser);
      setUser(nextUser);
      await refreshUser();
    },
    [refreshUser],
  );

  const register = useCallback(
    async (username: string, password: string, repeatPassword: string) => {
      const result = await authApi.register(username, password, repeatPassword);
      const authUser = result?.user || result;
      if (authUser?.token) {
        const nextUser = normalizeStoredUser(authUser);
        setStoredUser(nextUser);
        setUser(nextUser);
        await refreshUser();
      } else {
        await login(username, password);
      }
    },
    [login, refreshUser],
  );

  const ssoExchange = useCallback(
    async (otc: string) => {
      const result = await authApi.ssoExchange(otc);
      const authUser = result?.user || result;
      if (!authUser?.token)
        throw new Error('Missing token in SSO exchange response');
      const nextUser = normalizeStoredUser(authUser);
      setStoredUser(nextUser);
      setUser(nextUser);
      await refreshUser();
    },
    [refreshUser],
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Clear local state even if server logout fails.
    }
    clearStoredUser();
    setUser(null);
    history.replace(ROUTES.LOGIN);
  }, []);

  const switchTenant = useCallback(
    async (tenantId: number) => {
      const result = await tenantApi.switchTenant(tenantId);
      if (result?.token && user) {
        const next = normalizeStoredUser({ ...user, token: result.token });
        setStoredUser(next);
        setUser(next);
      }
      await refreshUser();
    },
    [refreshUser, user],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      permissions: user?.permissions || [],
      loading,
      login,
      register,
      ssoExchange,
      logout,
      refreshUser,
      switchTenant,
    }),
    [
      loading,
      login,
      logout,
      refreshUser,
      register,
      ssoExchange,
      switchTenant,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
