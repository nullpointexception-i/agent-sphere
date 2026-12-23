import { MonitorOutlined, PlusOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Alert, App as AntApp, Button } from 'antd';
import { useState } from 'react';
import { deviceApi } from '@/services/agentSphere/devices';
import { toErrorMessage } from '@/services/http';
import { DeviceConnectionItem } from './DeviceConnectionItem';
import {
  CreateDeviceConnectionModal,
  type DeviceConnectionFormValues,
  IssuedTokenModal,
} from './DeviceConnectionModals';
import type { DeviceConnectionWithDevice } from './localDevicesModel';

export interface RuntimeConnectionsSectionProps {
  connections: DeviceConnectionWithDevice[];
  loading: boolean;
  error?: unknown;
  onRefresh: () => void | Promise<unknown>;
}

export function RuntimeConnectionsSection({
  connections,
  loading,
  error,
  onRefresh,
}: RuntimeConnectionsSectionProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [issuedToken, setIssuedToken] = useState('');

  const submitConnection = async (
    values: DeviceConnectionFormValues,
  ): Promise<boolean> => {
    setSubmitting(true);
    try {
      const issued = await deviceApi.create(values);
      setCreateOpen(false);
      if (issued?.token) setIssuedToken(issued.token);
      message.success(intl.formatMessage({ id: 'devices.created' }));
      await onRefresh();
      return true;
    } catch (submitError) {
      if (submitError instanceof Error) {
        message.error(
          toErrorMessage(
            submitError,
            intl.formatMessage({ id: 'settings.saveFailed' }),
          ),
        );
      }
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const rotateToken = (connection: DeviceConnectionWithDevice) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'devices.rotateTokenTitle' }),
      content: intl.formatMessage(
        { id: 'devices.rotateTokenDesc' },
        { name: connection.name },
      ),
      onOk: async () => {
        try {
          const issued = await deviceApi.rotateToken(connection.id);
          if (issued?.token) setIssuedToken(issued.token);
          message.success(intl.formatMessage({ id: 'devices.tokenRotated' }));
          await onRefresh();
        } catch (rotateError) {
          message.error(
            toErrorMessage(
              rotateError,
              intl.formatMessage({ id: 'settings.actionFailed' }),
            ),
          );
        }
      },
    });
  };

  const removeConnection = (connection: DeviceConnectionWithDevice) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'devices.removeTitle' }),
      content: intl.formatMessage(
        { id: 'devices.removeDesc' },
        { name: connection.name },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await deviceApi.remove(connection.id);
          message.success(intl.formatMessage({ id: 'settings.deleted' }));
          await onRefresh();
        } catch (removeError) {
          message.error(
            toErrorMessage(
              removeError,
              intl.formatMessage({ id: 'settings.deleteFailed' }),
            ),
          );
        }
      },
    });
  };

  return (
    <section className="local-devices-section">
      <div className="local-devices-section-head">
        <div>
          <h4 className="local-devices-section-title">
            <MonitorOutlined />
            <span>
              {intl.formatMessage({ id: 'devices.runtimeConnections' })}
            </span>
            <span className="local-devices-section-count">
              {connections.length}
            </span>
          </h4>
          <p className="local-devices-section-desc">
            {intl.formatMessage({
              id: 'desktop.localDevices.connections.description',
            })}
          </p>
        </div>
        <Button
          size="small"
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setCreateOpen(true)}
        >
          {intl.formatMessage({ id: 'devices.createConnection' })}
        </Button>
      </div>

      {error ? (
        <Alert
          type="error"
          showIcon
          title={intl.formatMessage({
            id: 'desktop.localDevices.connections.loadFailed',
          })}
          description={toErrorMessage(
            error,
            intl.formatMessage({ id: 'desktop.common.actionFailed' }),
          )}
        />
      ) : null}

      <div className="local-devices-card local-devices-connections-card">
        {loading ? (
          <div className="empty-block">
            {intl.formatMessage({ id: 'common.loading' })}
          </div>
        ) : connections.length ? (
          connections.map((connection) => (
            <DeviceConnectionItem
              key={connection.id}
              connection={connection}
              actions={
                <>
                  <Button
                    size="small"
                    onClick={() => rotateToken(connection)}
                  >
                    {intl.formatMessage({ id: 'devices.rotateToken' })}
                  </Button>
                  <Button
                    size="small"
                    danger
                    onClick={() => removeConnection(connection)}
                  >
                    {intl.formatMessage({ id: 'common.delete' })}
                  </Button>
                </>
              }
            />
          ))
        ) : (
          <div className="empty-block">
            {intl.formatMessage({
              id: 'desktop.localDevices.connections.empty',
            })}
          </div>
        )}
      </div>

      <CreateDeviceConnectionModal
        open={createOpen}
        submitting={submitting}
        onCancel={() => setCreateOpen(false)}
        onSubmit={submitConnection}
      />
      <IssuedTokenModal
        token={issuedToken}
        onClose={() => setIssuedToken('')}
      />
    </section>
  );
}
