import { DesktopOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { TagPill } from '@/components/ui/TagPill';
import type { DeviceSummary } from '@/services/agentSphere/deviceConnections';
import { DeviceConnectionItem } from './DeviceConnectionItem';
import { DeviceToolAuthorizationPanel } from './DeviceToolAuthorizationPanel';
import { formatDeviceDateTime } from './localDevicesModel';

export interface LocalDeviceCardProps {
  device: DeviceSummary;
  onAuthorizationUpdated?: () => void | Promise<unknown>;
}

export function LocalDeviceCard({
  device,
  onAuthorizationUpdated,
}: LocalDeviceCardProps) {
  const intl = useIntl();
  const connections = device.connections || [];

  return (
    <section className="local-devices-card local-devices-device-card">
      <div className="local-devices-device-head">
        <span className="local-devices-device-name">
          <DesktopOutlined />
          <span>{device.name}</span>
        </span>
        <TagPill tone={device.online ? 'green' : 'amber'}>
          {intl.formatMessage({
            id: device.online
              ? 'desktop.status.deviceOnline'
              : 'desktop.status.deviceOffline',
          })}
        </TagPill>
      </div>

      <div className="local-devices-fields">
        <div>
          <span className="local-devices-field-label">
            {intl.formatMessage({ id: 'desktop.status.os' })}
          </span>
          <span className="local-devices-field-value">
            {[device.os, device.arch].filter(Boolean).join(' / ') || '-'}
          </span>
        </div>
        <div>
          <span className="local-devices-field-label">
            {intl.formatMessage({ id: 'desktop.status.lastHeartbeat' })}
          </span>
          <span className="local-devices-field-value">
            {formatDeviceDateTime(device.lastSeenAt)}
          </span>
        </div>
      </div>

      <DeviceToolAuthorizationPanel
        device={device}
        onUpdated={onAuthorizationUpdated}
      />

      <div className="local-devices-connections">
        <span className="local-devices-connections-title">
          {intl.formatMessage({
            id: 'desktop.localDevices.device.connections',
          })}
        </span>
        {connections.length ? (
          connections.map((connection) => (
            <DeviceConnectionItem
              key={connection.id}
              connection={connection}
            />
          ))
        ) : (
          <span className="local-devices-connection-empty">
            {intl.formatMessage({ id: 'desktop.status.noConnections' })}
          </span>
        )}
      </div>
    </section>
  );
}
