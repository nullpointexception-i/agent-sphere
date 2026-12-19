import { ArrowLeftOutlined, ExportOutlined } from '@ant-design/icons';
import { getLocale, history } from '@umijs/max';
import { Button, Result, Spin, Typography } from 'antd';
import { loadMicroApp } from 'qiankun';
import { useEffect, useRef, useState } from 'react';
import type { ApplicationVO } from '@/services/agentSphere/application';
import { getStoredUser, getToken } from '@/utils/auth';
import { getApiOrigin, getWebOrigin } from '@/utils/runtimeEnv';
import { tw } from '../i18n';
import { resolveExternalAppUrl } from './externalAppUrl';

interface ExternalAppHostProps {
  app: ApplicationVO;
  onBack: () => void;
}

function t(id: string, defaultMessage: string) {
  return tw(id, defaultMessage);
}

function resolvePublicPath(app: ApplicationVO) {
  if (app.activeRule) {
    return app.activeRule.endsWith('/') ? app.activeRule : `${app.activeRule}/`;
  }
  if (app.entryUrl) {
    try {
      const path = new URL(resolveExternalAppUrl(app.entryUrl)).pathname;
      if (path.endsWith('/')) return path;
      const last = path.split('/').pop() ?? '';
      // Treat `.../index.html` as a file; a trailing segment without a dot is
      // the mount directory itself.
      return last.includes('.')
        ? path.slice(0, path.length - last.length)
        : `${path}/`;
    } catch {
      // Fall through to the appKey convention.
    }
  }
  return `/apps/${app.appKey}/`;
}

function parseAppConfig(config?: string): Record<string, unknown> {
  if (!config) return {};
  try {
    const parsed = JSON.parse(config);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function shellProps(app: ApplicationVO) {
  const user = getStoredUser();
  const permissions = new Set(user?.permissions ?? []);
  // The host origin is not the app origin inside the desktop client, so apps
  // that call back to AgentSphere need an absolute base instead of `/api/v1`.
  const appConfig = parseAppConfig(app.config);
  const asBase = getApiOrigin() || getWebOrigin();
  if (asBase && !appConfig.asBaseUrl) {
    appConfig.asBaseUrl = asBase;
  }
  return {
    basename: app.activeRule || `/apps/${app.appKey}`,
    publicPath: resolvePublicPath(app),
    appName: app.name || app.appKey,
    appConfig,
    getToken: () => getToken() ?? '',
    getUser: () => ({
      id: user?.id ?? 0,
      name: user?.displayName || user?.username || '',
      tenantId: user?.currentTenantId ?? 0,
    }),
    getLocale: () => getLocale() as 'zh-CN' | 'en-US',
    navigate: (path: string) => history.push(path),
    hasPermission: (code: string) => permissions.has(code),
    onContextChange: () => {
      // The embedded app may push its current object here in a later iteration.
    },
    theme: {},
  };
}

export function ExternalAppHost({ app, onBack }: ExternalAppHostProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const microRef = useRef<ReturnType<typeof loadMicroApp> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  // External apps own their internal scrolling. Suppress the drawer body scrollbar so
  // the embedded shell can pin its sider/header/composer without a second scrollbar.
  useEffect(() => {
    if (app.entryMode === 'IFRAME' || app.entryMode === 'NEW_TAB') return;
    let node = containerRef.current?.parentElement ?? null;
    while (node && node !== document.body) {
      const overflowY = getComputedStyle(node).overflowY;
      if (overflowY === 'auto' || overflowY === 'scroll') {
        const target = node;
        const previous = target.style.overflowY;
        target.style.overflowY = 'hidden';
        return () => {
          target.style.overflowY = previous;
        };
      }
      node = node.parentElement;
    }
    return undefined;
  }, [app.id, app.entryMode]);

  useEffect(() => {
    if (app.entryMode === 'IFRAME' || app.entryMode === 'NEW_TAB') {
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
    try {
      const micro = loadMicroApp({
        name: app.appKey,
        entry: resolveExternalAppUrl(app.entryUrl),
        container,
        props: shellProps(app),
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
        // The host is already gone; nothing else to clean up.
      });
      microRef.current = null;
    };
  }, [app]);

  const header = (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '12px 16px',
        borderBottom: '1px solid #f0f0f0',
      }}
    >
      <Button icon={<ArrowLeftOutlined />} onClick={onBack} />
      <Typography.Text strong>{app.name || app.appKey}</Typography.Text>
      {app.appVersion ? (
        <Typography.Text type="secondary">{app.appVersion}</Typography.Text>
      ) : null}
      <span style={{ flex: 1 }} />
      {app.entryUrl ? (
        <Button
          type="link"
          icon={<ExportOutlined />}
          onClick={() =>
            window.open(
              resolveExternalAppUrl(app.entryUrl),
              '_blank',
              'noopener',
            )
          }
        >
          {t('apps.external.openNewWindow', 'Open in new window')}
        </Button>
      ) : null}
    </div>
  );

  if (app.entryMode === 'NEW_TAB') {
    return (
      <div>
        {header}
        <Result
          status="info"
          title={app.name || app.appKey}
          subTitle={t(
            'apps.external.openHint',
            'This application opens in a separate window.',
          )}
          extra={
            app.entryUrl ? (
              <Button
                type="primary"
                onClick={() =>
                  window.open(
                    resolveExternalAppUrl(app.entryUrl),
                    '_blank',
                    'noopener',
                  )
                }
              >
                {t('apps.external.open', 'Open')}
              </Button>
            ) : null
          }
        />
      </div>
    );
  }

  return (
    <div>
      {header}
      {error ? (
        <Result
          status="warning"
          title={t(
            'apps.external.loadFailed',
            'Unable to load this application',
          )}
          subTitle={t(
            'apps.external.loadFailedDesc',
            'The embedded app did not start. Open it in a new window or try again later.',
          )}
          extra={
            app.entryUrl ? (
              <Button
                type="primary"
                onClick={() =>
                  window.open(
                    resolveExternalAppUrl(app.entryUrl),
                    '_blank',
                    'noopener',
                  )
                }
              >
                {t('apps.external.openNewWindow', 'Open in new window')}
              </Button>
            ) : null
          }
        />
      ) : null}
      {app.entryMode === 'IFRAME' ? (
        app.entryUrl ? (
          <iframe
            title={app.name || app.appKey}
            src={resolveExternalAppUrl(app.entryUrl)}
            style={{ width: '100%', height: 'calc(100vh - 200px)', border: 0 }}
            sandbox="allow-scripts allow-forms allow-popups allow-downloads allow-same-origin"
          />
        ) : null
      ) : (
        <Spin spinning={loading}>
          {/* Marks the embedded micro-app region so host telemetry never captures its business text. */}
          <div
            ref={containerRef}
            data-microapp-host=""
            style={{ height: 'calc(100vh - 200px)' }}
          />
        </Spin>
      )}
    </div>
  );
}
