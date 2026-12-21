import {
  DesktopOutlined,
  FolderOpenOutlined,
  ReloadOutlined,
  SettingOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Space,
  Spin,
  Switch,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { TagPill } from '@/components/ui/TagPill';
import { TOOL_AUTHORIZATION } from '@/constants/status';
import { TIMING } from '@/constants/timing';
import type { DeviceSummary } from '@/services/agentSphere/deviceConnections';
import { deviceApi } from '@/services/agentSphere/devices';
import { toErrorMessage } from '@/services/http';
import {
  type DesktopBridgeStatus,
  getDesktopBridge,
} from '@/utils/desktopBridge';
import {
  DESKTOP_RUNTIME_STATE_LABEL_KEYS,
  DESKTOP_RUNTIME_TONE,
} from './desktopConstants';
import { LocalToolsSettingsModal } from './LocalToolsSettingsModal';
import { ServerSettingsModal } from './ServerSettingsModal';

function formatDateTime(value?: string): string {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function DesktopStatusPage() {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const bridge = getDesktopBridge();
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [runtime, setRuntime] = useState<DesktopBridgeStatus>();
  const [loading, setLoading] = useState(false);
  const [savingDevice, setSavingDevice] = useState<number>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [localToolsOpen, setLocalToolsOpen] = useState(false);

  const loadDevices = async () => {
    setLoading(true);
    try {
      setDevices(((await deviceApi.summary()) as DeviceSummary[]) ?? []);
    } catch {
      setDevices([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDevices();
    const timer = window.setInterval(
      () => void loadDevices(),
      TIMING.DEVICE_REFRESH_MS,
    );
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    void bridge.runtime
      .status()
      .then((next) => {
        if (active) setRuntime(next);
      })
      .catch(() => undefined);
    const off = bridge.events.onRuntime((next) => setRuntime(next));
    return () => {
      active = false;
      off();
    };
  }, [bridge]);

  const updateAuthorization = async (
    device: DeviceSummary,
    checked: boolean,
  ) => {
    const next = checked
      ? TOOL_AUTHORIZATION.ALLOW_ALL
      : TOOL_AUTHORIZATION.PROMPT;
    setSavingDevice(device.id);
    setDevices((current) =>
      current.map((item) =>
        item.id === device.id ? { ...item, toolAuthorization: next } : item,
      ),
    );
    try {
      await deviceApi.setToolAuthorization(device.id, next);
      message.success(
        intl.formatMessage({ id: 'desktop.status.toolAuthorizationSaved' }),
      );
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'desktop.common.actionFailed' }),
        ),
      );
      await loadDevices();
    } finally {
      setSavingDevice(undefined);
    }
  };

  const reconnect = async () => {
    if (!bridge?.runtime.reconnect) {
      message.info(intl.formatMessage({ id: 'desktop.status.noBridge' }));
      return;
    }
    await bridge.runtime.reconnect();
  };

  const openWorkspace = async () => {
    if (!bridge) {
      message.info(intl.formatMessage({ id: 'desktop.status.noBridge' }));
      return;
    }
    try {
      const root = await bridge.localTools.openWorkspace();
      message.success(
        intl.formatMessage(
          { id: 'desktop.localTools.workspaceOpened' },
          { path: root },
        ),
      );
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'desktop.common.actionFailed' }),
        ),
      );
    }
  };

  const runtimeStateKey =
    DESKTOP_RUNTIME_STATE_LABEL_KEYS[runtime?.state || ''];

  return (
    <div className="page-surface desktop-status-page">
      <PageHeader
        title={intl.formatMessage({ id: 'desktop.status.title' })}
        description={intl.formatMessage({
          id: 'desktop.status.description',
        })}
        extra={
          <div className="desktop-status-actions">
            <Button icon={<ReloadOutlined />} onClick={() => void reconnect()}>
              {intl.formatMessage({ id: 'desktop.status.reconnect' })}
            </Button>
            <Button
              icon={<SettingOutlined />}
              onClick={() => setSettingsOpen(true)}
            >
              {intl.formatMessage({ id: 'desktop.status.settings' })}
            </Button>
            <Button
              icon={<ToolOutlined />}
              onClick={() => setLocalToolsOpen(true)}
            >
              {intl.formatMessage({ id: 'desktop.status.localTools' })}
            </Button>
            <Button
              icon={<FolderOpenOutlined />}
              onClick={() => void openWorkspace()}
            >
              {intl.formatMessage({ id: 'desktop.status.openWorkspace' })}
            </Button>
          </div>
        }
      />

      {!bridge ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title={intl.formatMessage({ id: 'desktop.status.noBridge' })}
        />
      ) : null}

      {runtime ? (
        <Card
          size="small"
          className="desktop-status-runtime-card"
          title={intl.formatMessage({ id: 'desktop.status.localRuntime' })}
        >
          <div className="desktop-status-runtime-tags">
            <TagPill tone={DESKTOP_RUNTIME_TONE[runtime.state] || 'default'}>
              {runtimeStateKey
                ? intl.formatMessage({ id: runtimeStateKey })
                : runtime.state}
            </TagPill>
            <TagPill tone={runtime.deviceOnline ? 'green' : 'red'}>
              {intl.formatMessage({
                id: runtime.deviceOnline
                  ? 'desktop.status.deviceOnline'
                  : 'desktop.status.deviceOffline',
              })}
            </TagPill>
            <TagPill tone={runtime.connectionOnline ? 'green' : 'default'}>
              {runtime.connectionName ?? '-'} ·{' '}
              {intl.formatMessage({
                id: runtime.connectionOnline
                  ? 'desktop.status.connectionOnline'
                  : 'desktop.status.connectionOffline',
              })}
            </TagPill>
            {runtime.lastHeartbeatError ? (
              <Typography.Text type="danger">
                {runtime.lastHeartbeatError}
              </Typography.Text>
            ) : null}
          </div>
        </Card>
      ) : null}

      <Spin spinning={loading}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {devices.length === 0 && !loading ? (
            <div className="empty-block">
              {intl.formatMessage({ id: 'desktop.status.none' })}
            </div>
          ) : null}
          {devices.map((device) => {
            const allowAll =
              device.toolAuthorization === TOOL_AUTHORIZATION.ALLOW_ALL;
            return (
              <Card
                key={device.id}
                size="small"
                className="desktop-status-device-card"
              >
                <div className="desktop-status-device-head">
                  <span className="desktop-status-device-name">
                    <DesktopOutlined />
                    <span>{device.name}</span>
                  </span>
                  <TagPill tone={device.online ? 'green' : 'red'}>
                    {intl.formatMessage({
                      id: device.online
                        ? 'desktop.status.deviceOnline'
                        : 'desktop.status.deviceOffline',
                    })}
                  </TagPill>
                </div>

                <div className="desktop-status-grid">
                  <div>
                    <span className="desktop-status-field-label">
                      {intl.formatMessage({ id: 'desktop.status.os' })}
                    </span>
                    <span className="desktop-status-field-value">
                      {device.os ?? '-'} / {device.arch ?? '-'}
                    </span>
                  </div>
                  <div>
                    <span className="desktop-status-field-label">
                      {intl.formatMessage({
                        id: 'desktop.status.lastHeartbeat',
                      })}
                    </span>
                    <span className="desktop-status-field-value">
                      {formatDateTime(device.lastSeenAt)}
                    </span>
                  </div>
                </div>

                <div className="desktop-status-auth">
                  <Typography.Text strong>
                    {intl.formatMessage({
                      id: 'desktop.status.toolAuthorization',
                    })}
                  </Typography.Text>
                  <Switch
                    checked={allowAll}
                    loading={savingDevice === device.id}
                    onChange={(checked) =>
                      void updateAuthorization(device, checked)
                    }
                    checkedChildren={intl.formatMessage({
                      id: 'desktop.status.toolAuthorizationAll',
                    })}
                    unCheckedChildren={intl.formatMessage({
                      id: 'desktop.status.toolAuthorizationPrompt',
                    })}
                  />
                  <Typography.Text type="secondary">
                    {intl.formatMessage({
                      id: 'desktop.status.toolAuthorizationDescription',
                    })}
                  </Typography.Text>
                </div>

                <div className="desktop-status-connections">
                  {device.connections.length === 0 ? (
                    <Typography.Text type="secondary">
                      {intl.formatMessage({
                        id: 'desktop.status.noConnections',
                      })}
                    </Typography.Text>
                  ) : null}
                  {device.connections.map((connection) => (
                    <div
                      key={connection.id}
                      className="desktop-status-connection"
                    >
                      <Typography.Text strong>
                        {connection.connectionKind}
                      </Typography.Text>
                      <TagPill tone={connection.online ? 'green' : 'default'}>
                        {intl.formatMessage({
                          id: connection.online
                            ? 'desktop.status.connectionOnline'
                            : 'desktop.status.connectionOffline',
                        })}
                      </TagPill>
                      <TagPill>{connection.status}</TagPill>
                      <Typography.Text type="secondary">
                        {intl.formatMessage({ id: 'desktop.status.driver' })}:{' '}
                        {connection.driverState ?? '-'}
                        {connection.driverVersion
                          ? ` v${connection.driverVersion}`
                          : ''}
                      </Typography.Text>
                      {connection.driverMessage ? (
                        <Typography.Text type="warning">
                          {connection.driverMessage}
                        </Typography.Text>
                      ) : null}
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </Space>
      </Spin>

      <ServerSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
      <LocalToolsSettingsModal
        open={localToolsOpen}
        onClose={() => setLocalToolsOpen(false)}
      />
    </div>
  );
}
