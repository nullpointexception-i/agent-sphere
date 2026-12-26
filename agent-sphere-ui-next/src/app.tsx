import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getIntl, setLocale } from '@umijs/max';
import { App as AntApp, ConfigProvider } from 'antd';
import { type ReactNode, useEffect } from 'react';
import { AuthProvider } from '@/contexts/AuthContext';
import { DesktopRegistrationProvider } from '@/features/desktop/DesktopRegistrationProvider';
import { DesktopTabShell } from '@/features/desktop/DesktopTabShell';
import { resolveInitialDesktopLocale } from '@/features/desktop/desktopLocale';
import './styles/tokens.css';
import './styles/base.css';
import './styles/antd-demo.css';
import './styles/modals.css';
import './features/desktop/desktop.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: false,
    },
  },
});

const APP_THEME = {
  token: {
    fontFamily: 'var(--font-sans)',
    fontFamilyCode: 'var(--font-mono)',
  },
};

function DesktopLocaleBootstrapper() {
  useEffect(() => {
    const initial = resolveInitialDesktopLocale();
    if (initial && initial !== getIntl().locale) {
      setLocale(initial, false);
    }
  }, []);
  return null;
}

export function rootContainer(container: ReactNode) {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={APP_THEME} button={{ autoInsertSpace: false }}>
        <AntApp>
          <DesktopLocaleBootstrapper />
          <AuthProvider>
            <DesktopRegistrationProvider>
              <DesktopTabShell>{container}</DesktopTabShell>
            </DesktopRegistrationProvider>
          </AuthProvider>
        </AntApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
}
