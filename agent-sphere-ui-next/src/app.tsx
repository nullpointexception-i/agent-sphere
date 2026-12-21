import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, ConfigProvider } from 'antd';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/contexts/AuthContext';
import { DesktopTabShell } from '@/features/desktop/DesktopTabShell';
import './styles/tokens.css';
import './styles/base.css';
import './styles/antd-demo.css';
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

export function rootContainer(container: ReactNode) {
  return (
    <QueryClientProvider client={queryClient}>
      <ConfigProvider theme={APP_THEME} button={{ autoInsertSpace: false }}>
        <AntApp>
          <AuthProvider>
            <DesktopTabShell>{container}</DesktopTabShell>
          </AuthProvider>
        </AntApp>
      </ConfigProvider>
    </QueryClientProvider>
  );
}
