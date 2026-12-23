import { useIntl } from '@umijs/max';
import type { ReactNode } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { DEVICE_CONNECTION_STATUS } from '@/constants/status';
import type { DeviceConnection } from '@/services/agentSphere/deviceConnections';
import {
  connectionStatusLabelKey,
  driverStateLabelKey,
} from './localDevicesModel';
import { DEVICE_CONNECTION_KIND_LABEL_KEYS } from './desktopConstants';

export interface DeviceConnectionItemProps {
  connection: DeviceConnection;
  actions?: ReactNode;
}

export function DeviceConnectionItem({
  connection,
  actions,
}: DeviceConnectionItemProps) {
  const intl = useIntl();
  const kindKey = DEVICE_CONNECTION_KIND_LABEL_KEYS[connection.connectionKind];
  const kindLabel = kindKey
    ? intl.formatMessage({ id: kindKey })
    : connection.connectionKind;
  const driverLabel = intl.formatMessage({
    id: driverStateLabelKey(connection.driverState),
  });
  const driverText = connection.driverState
    ? `${driverLabel}${connection.driverVersion ? ` ${connection.driverVersion}` : ''}`
    : '-';

  return (
    <div className="local-devices-connection">
      <span className="local-devices-connection-main">
        <span className="local-devices-connection-name">
          {connection.name || kindLabel}
          {connection.deviceName ? (
            <span className="local-devices-connection-device">
              {' '}
              · {connection.deviceName}
            </span>
          ) : null}
        </span>
        <span className="local-devices-connection-meta">
          {kindLabel} · {intl.formatMessage({ id: 'desktop.status.driver' })}:{' '}
          {driverText}
        </span>
        {connection.driverMessage ? (
          <span className="local-devices-connection-message">
            {connection.driverMessage}
          </span>
        ) : null}
      </span>
      <span className="local-devices-connection-tags">
        <TagPill
          tone={
            connection.status === DEVICE_CONNECTION_STATUS.ACTIVE
              ? 'blue'
              : 'default'
          }
        >
          {intl.formatMessage({
            id: connectionStatusLabelKey(connection.status),
          })}
        </TagPill>
        <TagPill tone={connection.online ? 'green' : 'amber'}>
          {intl.formatMessage({
            id: connection.online
              ? 'desktop.status.connectionOnline'
              : 'desktop.status.connectionOffline',
          })}
        </TagPill>
      </span>
      {actions ? (
        <span className="local-devices-connection-actions">{actions}</span>
      ) : null}
    </div>
  );
}
