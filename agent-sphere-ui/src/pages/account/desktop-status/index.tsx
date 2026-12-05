import { DesktopOutlined, ReloadOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { history, useIntl } from '@umijs/max';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Space,
  Spin,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import { ServerSettingsModal } from '@/components/ServerSettings';
import { TIMING } from '@/constants/timing';
import {
  DEVICE_TOOL_AUTHORIZATION,
  type DeviceSummary,
  type DeviceToolAuthorization,
  deviceConnectionApi,
} from '@/services/agentSphere/deviceConnection';
import {
  type DesktopBridgeStatus,
  getDesktopBridge,
} from '@/utils/desktopBridge';

export default function DesktopStatusPage() {
  const intl = useIntl();
  const { message } = App.useApp();
  const bridge = getDesktopBridge();
  const [devices, setDevices] = useState<DeviceSummary[]>([]);
  const [runtime, setRuntime] = useState<DesktopBridgeStatus>();
  const [loading, setLoading] = useState(false);
  const [savingDevice, setSavingDevice] = useState<number>();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const t = (id: string, defaultMessage: string) =>
    intl.formatMessage({ id, defaultMessage });

  const loadDevices = async () => {
    setLoading(true);
    try {
      setDevices((await deviceConnectionApi.summary()) ?? []);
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
      .then((next) => active && setRuntime(next))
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
    const next: DeviceToolAuthorization = checked
      ? DEVICE_TOOL_AUTHORIZATION.ALLOW_ALL
      : DEVICE_TOOL_AUTHORIZATION.PROMPT;
    setSavingDevice(device.id);
    setDevices((current) =>
      current.map((item) =>
        item.id === device.id ? { ...item, toolAuthorization: next } : item,
      ),
    );
    try {
      await deviceConnectionApi.updateToolAuthorization(device.id, next);
      message.success(
        t(
          'desktop.status.toolAuthorizationSaved',
          'Tool authorization updated',
        ),
      );
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
      await loadDevices();
    } finally {
      setSavingDevice(undefined);
    }
  };

  const reconnect = async () => {
    if (!bridge?.runtime.reconnect) {
      message.info(
        t('desktop.status.noBridge', 'Open AgentSphere Desktop to reconnect'),
      );
      return;
    }
    await bridge.runtime.reconnect();
  };

  return (
    <PageContainer
      title={t('desktop.status.title', 'Device connection')}
      extra={
        <Space>
          <Button icon={<ReloadOutlined />} onClick={() => void reconnect()}>
            {t('desktop.status.reconnect', 'Reconnect')}
          </Button>
          <Button onClick={() => setSettingsOpen(true)}>
            {t('desktop.status.settings', 'Connection settings')}
          </Button>
          <Button onClick={() => history.push('/workspace')}>
            {t('desktop.status.openWorkspace', 'Open workspace')}
          </Button>
        </Space>
      }
    >
      {!bridge ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={t(
            'desktop.status.noBridge',
            'Open AgentSphere Desktop to reconnect this device.',
          )}
        />
      ) : null}

      {runtime ? (
        <Card
          size="small"
          style={{ marginBottom: 16 }}
          title={t('desktop.status.localRuntime', 'Desktop runtime')}
        >
          <Space wrap size="large">
            <Tag color={runtime.deviceOnline ? 'green' : 'red'}>
              {runtime.deviceOnline
                ? t('desktop.status.deviceOnline', 'Device online')
                : t('desktop.status.deviceOffline', 'Device offline')}
            </Tag>
            <Tag color={runtime.connectionOnline ? 'green' : 'default'}>
              {runtime.connectionName ?? '-'} ·{' '}
              {runtime.connectionOnline
                ? t('desktop.status.connectionOnline', 'Connection online')
                : t('desktop.status.connectionOffline', 'Connection offline')}
            </Tag>
            {runtime.lastHeartbeatError ? (
              <Typography.Text type="danger">
                {runtime.lastHeartbeatError}
              </Typography.Text>
            ) : null}
          </Space>
        </Card>
      ) : null}

      <Spin spinning={loading}>
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {devices.length === 0 && !loading ? (
            <Card>{t('desktop.status.none', 'No device registered yet')}</Card>
          ) : null}
          {devices.map((device) => (
            <Card
              key={device.id}
              title={
                <Space>
                  <DesktopOutlined />
                  <span>{device.name}</span>
                  <Tag color={device.online ? 'green' : 'red'}>
                    {device.online
                      ? t('desktop.status.deviceOnline', 'Device online')
                      : t('desktop.status.deviceOffline', 'Device offline')}
                  </Tag>
                </Space>
              }
            >
              <Descriptions
                size="small"
                column={2}
                style={{ marginBottom: 16 }}
              >
                <Descriptions.Item label={t('desktop.status.os', 'OS')}>
                  {device.os ?? '-'} / {device.arch ?? '-'}
                </Descriptions.Item>
                <Descriptions.Item
                  label={t('desktop.status.lastHeartbeat', 'Last heartbeat')}
                >
                  {device.lastSeenAt
                    ? new Date(device.lastSeenAt).toLocaleString()
                    : '-'}
                </Descriptions.Item>
                <Descriptions.Item
                  label={t(
                    'desktop.status.toolAuthorization',
                    'Tool authorization',
                  )}
                  span={2}
                >
                  <Space direction="vertical" size={4}>
                    <Switch
                      checked={
                        device.toolAuthorization ===
                        DEVICE_TOOL_AUTHORIZATION.ALLOW_ALL
                      }
                      loading={savingDevice === device.id}
                      onChange={(checked) =>
                        void updateAuthorization(device, checked)
                      }
                      checkedChildren={t(
                        'desktop.status.toolAuthorizationAll',
                        'Allow all',
                      )}
                      unCheckedChildren={t(
                        'desktop.status.toolAuthorizationPrompt',
                        'Prompt each time',
                      )}
                    />
                    <Typography.Text type="secondary">
                      {t(
                        'desktop.status.toolAuthorizationDescription',
                        'When enabled, all local tools on this device run without per-call approval, including shell and desktop control.',
                      )}
                    </Typography.Text>
                  </Space>
                </Descriptions.Item>
              </Descriptions>

              <Space
                direction="vertical"
                size="small"
                style={{ width: '100%' }}
              >
                {device.connections.length === 0 ? (
                  <Typography.Text type="secondary">
                    {t('desktop.status.noConnections', 'No connections')}
                  </Typography.Text>
                ) : null}
                {device.connections.map((connection) => (
                  <Card key={connection.id} size="small">
                    <Space wrap>
                      <Typography.Text strong>
                        {connection.connectionKind}
                      </Typography.Text>
                      <Tag color={connection.online ? 'green' : 'default'}>
                        {connection.online
                          ? t(
                              'desktop.status.connectionOnline',
                              'Connection online',
                            )
                          : t(
                              'desktop.status.connectionOffline',
                              'Connection offline',
                            )}
                      </Tag>
                      <Tag>{connection.status}</Tag>
                      <Typography.Text type="secondary">
                        {t('desktop.status.driver', 'Driver')}:{' '}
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
                    </Space>
                  </Card>
                ))}
              </Space>
            </Card>
          ))}
        </Space>
      </Spin>

      <ServerSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </PageContainer>
  );
}
