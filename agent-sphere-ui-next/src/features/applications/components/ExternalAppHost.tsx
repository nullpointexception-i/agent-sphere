import { ArrowLeftOutlined, ExportOutlined } from '@ant-design/icons';
import { getLocale, history, useIntl } from '@umijs/max';
import { Button, Result, Spin, Typography } from 'antd';
import { loadMicroApp } from 'qiankun';
import { useEffect, useRef, useState } from 'react';
import { APPLICATION_ENTRY_MODE } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import type { ApplicationVO } from '@/features/applications/types';
import { getApiOrigin, getWebOrigin } from '@/utils/runtimeEnv';
import { resolveExternalAppUrl } from '../externalAppUrl';

function parseAppConfig(config?: string): Record<string, unknown> {
  if (!config) return {};
  try {
    const parsed = JSON.parse(config);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function resolvePublicPath(app: ApplicationVO): string {
  if (app.activeRule) {
    return app.activeRule.endsWith('/') ? app.activeRule : `${app.activeRule}/`;
  }
  if (app.entryUrl) {
    try {
      const path = new URL(resolveExternalAppUrl(app.entryUrl)).pathname;
      if (path.endsWith('/')) return path;
      const last = path.split('/').pop() ?? '';
      return last.includes('.')
        ? path.slice(0, path.length - last.length)
        : `${path}/`;
    } catch {
      // Fall through to the app key convention.
    }
  }
  return `/apps/${app.appKey}/`;
}

export function ExternalAppHost({ app }: { app: ApplicationVO }) {
  const intl = useIntl();
  const { user } = useAuth();
  const containerRef = useRef<HTMLDivElement>(null);
  const microRef = useRef<ReturnType<typeof loadMicroApp> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const entryUrl = resolveExternalAppUrl(app.entryUrl);

  useEffect(() => {
    if (
      app.entryMode === APPLICATION_ENTRY_MODE.IFRAME ||
      app.entryMode === APPLICATION_ENTRY_MODE.NEW_TAB
    ) {
      setLoading(false);
      return;
    }
    const container = containerRef.current;
    if (!container || !app.entryUrl) {
      setError(true);
      setLoading(false);
      return;
    }
    let disposed = false;
    setLoading(true);
    setError(false);
    try {
      const appConfig = parseAppConfig(app.config);
      const asBase = getApiOrigin() || getWebOrigin();
      if (asBase && !appConfig.asBaseUrl) {
        appConfig.asBaseUrl = asBase;
      }
      const permissions = new Set(user?.permissions ?? []);
      const micro = loadMicroApp({
        name: app.appKey,
        entry: entryUrl,
        container,
        props: {
          basename: app.activeRule || `/apps/${app.appKey}`,
          publicPath: resolvePublicPath(app),
          appName: app.name || app.appKey,
          appConfig,
          getToken: () => user?.token ?? '',
          getUser: () => ({
            id: user?.id ?? 0,
            name: user?.displayName || user?.username || '',
            tenantId: user?.currentTenantId ?? 0,
          }),
          getLocale: () => getLocale() as 'zh-CN' | 'en-US',
          navigate: (path: string) => history.push(path),
          hasPermission: (code: string) => permissions.has(code),
          onContextChange: () => {},
          theme: {},
        },
      });
      microRef.current = micro;
      micro.mountPromise
        .then(() => {
          if (!disposed) setLoading(false);
        })
        .catch(() => {
          if (!disposed) {
            setError(true);
            setLoading(false);
          }
        });
    } catch {
      setError(true);
      setLoading(false);
    }
    return () => {
      disposed = true;
      microRef.current?.unmount().catch(() => {
        // The host is already gone.
      });
      microRef.current = null;
    };
  }, [app, entryUrl, user]);

  const openExternal = () => {
    if (entryUrl) window.open(entryUrl, '_blank', 'noopener');
  };

  const header = (
    <div className="app-host-head">
      <Button
        icon={<ArrowLeftOutlined />}
        onClick={() => history.push('/apps')}
      >
        {intl.formatMessage({ id: 'apps.backToApps' })}
      </Button>
      <Typography.Text strong>
        {app.name || app.nameKey || app.appKey}
      </Typography.Text>
      {app.appVersion ? (
        <Typography.Text type="secondary">{app.appVersion}</Typography.Text>
      ) : null}
      <span className="app-host-spacer" />
      {entryUrl ? (
        <Button type="link" icon={<ExportOutlined />} onClick={openExternal}>
          {intl.formatMessage({ id: 'apps.external.openNewWindow' })}
        </Button>
      ) : null}
    </div>
  );

  if (app.entryMode === APPLICATION_ENTRY_MODE.NEW_TAB) {
    return (
      <div className="app-host">
        {header}
        <Result
          className="app-host-result"
          status="info"
          title={app.name || app.nameKey || app.appKey}
          subTitle={intl.formatMessage({ id: 'apps.external.openHint' })}
          extra={
            entryUrl ? (
              <Button type="primary" onClick={openExternal}>
                {intl.formatMessage({ id: 'apps.external.open' })}
              </Button>
            ) : null
          }
        />
      </div>
    );
  }

  return (
    <div className="app-host">
      {header}
      {error ? (
        <Result
          className="app-host-result"
          status="warning"
          title={intl.formatMessage({ id: 'apps.external.loadFailed' })}
          subTitle={intl.formatMessage({ id: 'apps.external.loadFailedDesc' })}
          extra={
            entryUrl ? (
              <Button type="primary" onClick={openExternal}>
                {intl.formatMessage({ id: 'apps.external.openNewWindow' })}
              </Button>
            ) : null
          }
        />
      ) : null}
      {app.entryMode === APPLICATION_ENTRY_MODE.IFRAME ? (
        entryUrl ? (
          <iframe
            className="app-host-frame"
            title={app.name || app.appKey}
            src={entryUrl}
            sandbox="allow-scripts allow-forms allow-popups allow-downloads allow-same-origin"
          />
        ) : null
      ) : (
        <Spin spinning={loading}>
          <div className="app-host-micro" ref={containerRef} />
        </Spin>
      )}
    </div>
  );
}
