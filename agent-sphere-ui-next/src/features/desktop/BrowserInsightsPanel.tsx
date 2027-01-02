import { CloseOutlined, InfoCircleOutlined } from '@ant-design/icons';
import { getIntl } from '@umijs/max';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchRuntimeUserConnections,
  type RuntimeConnectionDevice,
  type RuntimeUserConnections,
  setPreferredRuntimeConnection,
} from '@/services/agentSphere/runtimeConnections';
import { getStoredUser } from '@/services/auth';
import type {
  DesktopBridgeBrowserSettings,
  DesktopBridgeInsightInfo,
} from '@/utils/desktopBridge';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { BrowserInsightsLogsTab } from './BrowserInsightsLogsTab';
import { BrowserInsightsMetricsTab } from './BrowserInsightsMetricsTab';
import {
  BROWSER_INSIGHTS_TABS,
  type BrowserInsightsTab,
  SOURCE_LABEL_KEYS,
} from './browserInsightsModel';

const DEVICE_REFRESH_INTERVAL_MS = 5_000;
const DEFAULT_METRIC_SAMPLE = 5;
const MIN_METRIC_SAMPLE = 1;
const MAX_METRIC_SAMPLE = 100;
const DEFAULT_BROWSER_SETTINGS: DesktopBridgeBrowserSettings = {
  agentCursor: true,
  metricsEnabled: true,
  metricAudit: false,
  metricSample: DEFAULT_METRIC_SAMPLE,
};

const TAB_LABEL_KEYS: Record<BrowserInsightsTab, string> = {
  info: 'desktop.browser.insights.tabInfo',
  devices: 'desktop.browser.insights.tabDevices',
  metrics: 'desktop.browser.insights.tabMetrics',
  settings: 'desktop.browser.insights.tabSettings',
  logs: 'desktop.browser.insights.tabLogs',
};

interface BrowserInsightsPanelProps {
  onClose: () => void;
}

function useIntlText() {
  return useCallback(
    (id: string, values?: Record<string, string | number>) =>
      getIntl().formatMessage({ id }, values),
    [],
  );
}

function errorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : String(error);
}

function InfoTab() {
  const t = useIntlText();
  const [info, setInfo] = useState<DesktopBridgeInsightInfo | null>(null);
  const user = useMemo(() => getStoredUser(), []);

  useEffect(() => {
    let alive = true;
    const api = getDesktopBridge()?.browser?.insightsInfo;
    if (!api) return;
    void api()
      .then((next) => {
        if (alive) setInfo(next);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const rows: Array<{ label: string; value: string }> = [
    {
      label: t('desktop.browser.insights.info.user'),
      value: user?.displayName || user?.username || '-',
    },
    {
      label: t('desktop.browser.insights.info.device'),
      value: info?.deviceName || '-',
    },
    {
      label: t('desktop.browser.insights.info.taskConnection'),
      value: info
        ? t(
            info.connectionOnline
              ? 'desktop.browser.insights.on'
              : 'desktop.browser.insights.off',
          )
        : '-',
    },
    {
      label: t('desktop.browser.insights.info.frontend'),
      value: info?.webOrigin || '-',
    },
    {
      label: t('desktop.browser.insights.info.main'),
      value: info?.serverUrl || '-',
    },
    {
      label: t('desktop.browser.insights.info.backend'),
      value: info?.serverUrl || '-',
    },
    {
      label: t('desktop.browser.insights.info.version'),
      value: info?.appVersion || '-',
    },
  ];

  return (
    <div className="browser-insights-card">
      {rows.map((row) => (
        <div className="browser-insights-info-row" key={row.label}>
          <span className="browser-insights-info-label">{row.label}</span>
          <span className="browser-insights-info-value" title={row.value}>
            {row.value}
          </span>
        </div>
      ))}
    </div>
  );
}

function DevicesTab() {
  const t = useIntlText();
  const bridge = getDesktopBridge();
  const [info, setInfo] = useState<DesktopBridgeInsightInfo | null>(null);
  const [connections, setConnections] = useState<RuntimeUserConnections | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [switchingId, setSwitchingId] = useState<string | undefined>();
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    const load = async () => {
      try {
        const insightInfo = await bridge?.browser?.insightsInfo?.();
        if (!alive) return;
        if (insightInfo) setInfo(insightInfo);
        const body = await fetchRuntimeUserConnections(insightInfo?.deviceId);
        if (!alive) return;
        setConnections(body);
        setError('');
      } catch (caught) {
        if (alive) {
          setError(
            t('desktop.browser.insights.devices.loadFailed', {
              error: errorMessage(caught),
            }),
          );
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    timer = window.setInterval(load, DEVICE_REFRESH_INTERVAL_MS);
    return () => {
      alive = false;
      if (timer) window.clearInterval(timer);
    };
  }, [bridge, refreshTick, t]);

  const devices: RuntimeConnectionDevice[] = Array.isArray(connections?.devices)
    ? connections.devices
    : [];
  const preferredDeviceId = connections?.preferredDeviceId || '';
  const currentName =
    devices.find((device) => device.current)?.deviceName ||
    info?.deviceName ||
    '-';

  const switchDevice = async (device: RuntimeConnectionDevice) => {
    const deviceId = device.deviceId;
    if (!deviceId || switchingId) return;
    setSwitchingId(deviceId);
    try {
      await setPreferredRuntimeConnection(deviceId);
      setRefreshTick((value) => value + 1);
    } catch (caught) {
      setError(
        t('desktop.browser.insights.devices.switchFailed', {
          error: errorMessage(caught),
        }),
      );
    } finally {
      setSwitchingId(undefined);
    }
  };

  const sourceLabel = (source?: string) => {
    if (!source) {
      return t('desktop.browser.insights.devices.unknownSource');
    }
    const key = SOURCE_LABEL_KEYS[source];
    return key ? t(key) : t('desktop.browser.insights.devices.unknownSource');
  };

  const connectedAtText = (device: RuntimeConnectionDevice) => {
    const source = sourceLabel(device.source);
    if (!device.connectedAt) return source;
    return t('desktop.browser.insights.devices.connectedAt', {
      time: new Date(device.connectedAt).toLocaleTimeString(),
      source,
    });
  };

  const hint = preferredDeviceId
    ? t('desktop.browser.insights.devices.hintPreferred')
    : t('desktop.browser.insights.devices.hintChoose');

  return (
    <div className="browser-insights-stack">
      <div className="browser-insights-card">
        <div className="browser-insights-info-row">
          <span className="browser-insights-info-label">
            {t('desktop.browser.insights.devices.current')}
          </span>
          <span className="browser-insights-info-value" title={currentName}>
            {currentName}
          </span>
        </div>
        <div className="browser-insights-info-row">
          <span className="browser-insights-info-label">
            {t('desktop.browser.insights.devices.online')}
          </span>
          <span className="browser-insights-info-value">
            {loading && !connections ? '-' : devices.length}
          </span>
        </div>
      </div>
      {error ? <div className="browser-insights-error">{error}</div> : null}
      <div className="browser-insights-device-list">
        {devices.length ? (
          devices.map((device) => {
            const deviceId = device.deviceId || '';
            const preferred =
              Boolean(deviceId) && deviceId === preferredDeviceId;
            const busy = Boolean(deviceId) && deviceId === switchingId;
            const name =
              device.deviceName ||
              t('desktop.browser.insights.devices.unknownDevice');
            return (
              <div
                className={`browser-insights-device${preferred ? ' is-preferred' : ''}`}
                key={deviceId || `${name}-${device.connectedAt ?? 0}`}
              >
                <div className="browser-insights-device-meta">
                  <div
                    className="browser-insights-device-name"
                    title={deviceId ? `${name}\n${deviceId}` : name}
                  >
                    <span>{name}</span>
                    {preferred ? (
                      <span className="browser-insights-badge is-preferred">
                        {t('desktop.browser.insights.devices.inUse')}
                      </span>
                    ) : null}
                    {device.current ? (
                      <span className="browser-insights-badge is-current">
                        {t('desktop.browser.insights.devices.thisDevice')}
                      </span>
                    ) : null}
                  </div>
                  <div className="browser-insights-device-sub">
                    {connectedAtText(device)}
                  </div>
                </div>
                <button
                  type="button"
                  className="browser-insights-small-btn"
                  disabled={!deviceId || preferred || Boolean(switchingId)}
                  title={
                    !deviceId
                      ? t('desktop.browser.insights.devices.missingDeviceId')
                      : undefined
                  }
                  onClick={() => void switchDevice(device)}
                >
                  {busy
                    ? t('desktop.browser.insights.devices.switching')
                    : preferred
                      ? t('desktop.browser.insights.devices.inUse')
                      : t('desktop.browser.insights.devices.use')}
                </button>
              </div>
            );
          })
        ) : (
          <div className="browser-insights-empty">
            {loading
              ? t('desktop.common.loading')
              : t('desktop.browser.insights.devices.empty')}
          </div>
        )}
      </div>
      <div className="browser-insights-hint">{hint}</div>
      <button
        type="button"
        className="browser-insights-ghost-btn"
        onClick={() => {
          setLoading(true);
          setRefreshTick((value) => value + 1);
        }}
      >
        {t('desktop.browser.insights.refresh')}
      </button>
    </div>
  );
}

function SettingsTab() {
  const t = useIntlText();
  const bridge = getDesktopBridge();
  const [agentCursor, setAgentCursor] = useState(
    DEFAULT_BROWSER_SETTINGS.agentCursor,
  );
  const [metricsEnabled, setMetricsEnabled] = useState(
    DEFAULT_BROWSER_SETTINGS.metricsEnabled,
  );
  const [metricAudit, setMetricAudit] = useState(
    DEFAULT_BROWSER_SETTINGS.metricAudit,
  );
  const [metricSample, setMetricSample] = useState(
    String(DEFAULT_BROWSER_SETTINGS.metricSample),
  );
  const [serverUrl, setServerUrl] = useState('');
  const [webOrigin, setWebOrigin] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const api = bridge?.settings;
    if (!api) {
      setLoading(false);
      return;
    }
    void api
      .get()
      .then((settings) => {
        if (!alive) return;
        const browser = settings.browser || DEFAULT_BROWSER_SETTINGS;
        setAgentCursor(browser.agentCursor !== false);
        setMetricsEnabled(browser.metricsEnabled !== false);
        setMetricAudit(Boolean(browser.metricAudit));
        setMetricSample(String(browser.metricSample ?? DEFAULT_METRIC_SAMPLE));
        setServerUrl(settings.serverUrl || '');
        setWebOrigin(settings.webOrigin || '');
      })
      .catch(() => {
        if (alive) setError(t('desktop.common.actionFailed'));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [bridge, t]);

  const markChanged = () => {
    if (saved) setSaved(false);
    if (error) setError('');
  };

  const save = async () => {
    if (!bridge?.settings || saving) return;
    const parsed = Number.parseInt(metricSample, 10);
    const sample = Number.isFinite(parsed)
      ? Math.min(MAX_METRIC_SAMPLE, Math.max(MIN_METRIC_SAMPLE, parsed))
      : DEFAULT_METRIC_SAMPLE;
    setMetricSample(String(sample));
    setSaving(true);
    setError('');
    try {
      const next = await bridge.settings.update({
        browser: {
          agentCursor,
          metricsEnabled,
          metricAudit,
          metricSample: sample,
        },
      });
      const browser = next.browser || DEFAULT_BROWSER_SETTINGS;
      setAgentCursor(browser.agentCursor !== false);
      setMetricsEnabled(browser.metricsEnabled !== false);
      setMetricAudit(Boolean(browser.metricAudit));
      setMetricSample(String(browser.metricSample ?? sample));
      setSaved(true);
    } catch (caught) {
      setError(
        t('desktop.browser.insights.settings.saveFailed', {
          error: errorMessage(caught),
        }),
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="browser-insights-empty">
        {t('desktop.common.loading')}
      </div>
    );
  }

  const auditDisabled = !metricsEnabled || !metricAudit;

  return (
    <div className="browser-insights-stack">
      <div className="browser-insights-card">
        <label className="browser-insights-switch-row">
          <input
            type="checkbox"
            checked={agentCursor}
            onChange={(event) => {
              setAgentCursor(event.target.checked);
              markChanged();
            }}
          />
          <span>
            <strong>
              {t('desktop.browser.insights.settings.agentCursor')}
            </strong>
            <small>
              {t('desktop.browser.insights.settings.agentCursorHint')}
            </small>
          </span>
        </label>
        <label className="browser-insights-switch-row">
          <input
            type="checkbox"
            checked={metricsEnabled}
            onChange={(event) => {
              setMetricsEnabled(event.target.checked);
              markChanged();
            }}
          />
          <span>
            <strong>
              {t('desktop.browser.insights.settings.collectMetrics')}
            </strong>
            <small>
              {t('desktop.browser.insights.settings.collectMetricsHint')}
            </small>
          </span>
        </label>
        <label
          className={`browser-insights-switch-row${metricsEnabled ? '' : ' is-disabled'}`}
        >
          <input
            type="checkbox"
            checked={metricAudit}
            disabled={!metricsEnabled}
            onChange={(event) => {
              setMetricAudit(event.target.checked);
              markChanged();
            }}
          />
          <span>
            <strong>{t('desktop.browser.insights.settings.audit')}</strong>
            <small>{t('desktop.browser.insights.settings.auditHint')}</small>
          </span>
        </label>
        <label
          className={`browser-insights-number-row${auditDisabled ? ' is-disabled' : ''}`}
        >
          <span>{t('desktop.browser.insights.settings.auditSample')}</span>
          <input
            type="number"
            min={MIN_METRIC_SAMPLE}
            max={MAX_METRIC_SAMPLE}
            step={1}
            disabled={auditDisabled}
            value={metricSample}
            onChange={(event) => {
              setMetricSample(event.target.value);
              markChanged();
            }}
          />
        </label>
      </div>
      <div className="browser-insights-card">
        <div className="browser-insights-info-row">
          <span className="browser-insights-info-label">
            {t('desktop.browser.insights.settings.mainUrl')}
          </span>
          <span
            className="browser-insights-info-value"
            title={webOrigin || serverUrl}
          >
            {webOrigin || serverUrl || '-'}
          </span>
        </div>
        <div className="browser-insights-info-row">
          <span className="browser-insights-info-label">
            {t('desktop.browser.insights.settings.backendUrl')}
          </span>
          <span className="browser-insights-info-value" title={serverUrl}>
            {serverUrl || '-'}
          </span>
        </div>
      </div>
      <div className="browser-insights-hint">
        {t('desktop.browser.insights.settings.metricsPrivacy')}
      </div>
      {error ? <div className="browser-insights-error">{error}</div> : null}
      <button
        type="button"
        className={`browser-insights-primary-btn${saved ? ' is-saved' : ''}`}
        disabled={saving}
        onClick={() => void save()}
      >
        {saved
          ? t('desktop.browser.insights.settings.saved')
          : t('desktop.browser.insights.settings.save')}
      </button>
    </div>
  );
}

export function BrowserInsightsPanel({ onClose }: BrowserInsightsPanelProps) {
  const t = useIntlText();
  const [activeTab, setActiveTab] = useState<BrowserInsightsTab>('info');

  return (
    <aside className="desktop-browser-panel browser-insights-panel">
      <div className="desktop-browser-panel-head">
        <div className="desktop-browser-panel-title">
          <InfoCircleOutlined />
          <span>{t('desktop.browser.insights')}</span>
        </div>
        <button
          type="button"
          className="desktop-browser-panel-close"
          aria-label={t('desktop.common.close')}
          title={t('desktop.common.close')}
          onClick={onClose}
        >
          <CloseOutlined />
        </button>
      </div>
      <div
        className="browser-insights-tabs"
        role="tablist"
        aria-label={t('desktop.browser.insights.tabsLabel')}
      >
        {BROWSER_INSIGHTS_TABS.map((tab) => {
          const active = tab === activeTab;
          const label = t(TAB_LABEL_KEYS[tab]);
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              className={`browser-insights-tab${active ? ' is-active' : ''}`}
              title={label}
              onClick={() => setActiveTab(tab)}
            >
              {label}
            </button>
          );
        })}
      </div>
      <div className="browser-insights-body">
        {activeTab === 'info' ? <InfoTab /> : null}
        {activeTab === 'devices' ? <DevicesTab /> : null}
        {activeTab === 'metrics' ? <BrowserInsightsMetricsTab /> : null}
        {activeTab === 'settings' ? <SettingsTab /> : null}
        {activeTab === 'logs' ? <BrowserInsightsLogsTab /> : null}
      </div>
    </aside>
  );
}
