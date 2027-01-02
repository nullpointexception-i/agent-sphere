import { history, Outlet, useLocation } from '@umijs/max';
import { Spin } from 'antd';
import { useEffect } from 'react';
import { PUBLIC_PATHS, ROUTES } from '@/constants/routes';
import { TENANT_ID_UNKNOWN } from '@/constants/ui';
import { useAuth } from '@/contexts/AuthContext';
import { AppShell } from '@/shell/AppShell';

function isPublicPath(pathname: string): boolean {
  return PUBLIC_PATHS.some((path) => pathname.startsWith(path));
}

function isMinimalSurfacePath(pathname: string): boolean {
  return (
    pathname === ROUTES.CHAT_LITE ||
    pathname.startsWith(`${ROUTES.CHAT_LITE}/`) ||
    pathname === '/popout' ||
    pathname.startsWith('/popout/')
  );
}

export default function AppWrapper() {
  const { pathname, search } = useLocation();
  const { loading, user, tenantEpoch } = useAuth();
  const isPublic = isPublicPath(pathname);
  const minimalSurface = isMinimalSurfacePath(pathname);

  useEffect(() => {
    if (!isPublic && !loading && !user) {
      history.replace(
        `${ROUTES.LOGIN}?redirect=${encodeURIComponent(pathname + search)}`,
      );
    }
  }, [isPublic, loading, pathname, search, user]);

  if (isPublic) return <Outlet />;
  if (loading || !user) {
    return (
      <div className="loading-block" style={{ height: '100vh' }}>
        <Spin />
      </div>
    );
  }
  if (minimalSurface) return <Outlet />;
  return (
    <AppShell
      key={`${user.currentTenantId ?? TENANT_ID_UNKNOWN}:${tenantEpoch}`}
    >
      <Outlet />
    </AppShell>
  );
}
