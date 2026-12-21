import {
  MonitorOutlined,
  PlusOutlined,
  ReloadOutlined,
  ToolOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Form,
  Input,
  Modal,
  Select,
  Switch,
} from 'antd';
import { useState } from 'react';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import {
  COMMON_STATUS,
  DEVICE_CONNECTION_KIND,
  DEVICE_CONNECTION_KIND_OPTIONS,
  DEVICE_CONNECTION_STATUS,
  DEVICE_DRIVER_STATE_LABEL_KEYS,
  TOOL_AUTHORIZATION,
  TOOL_RISK,
} from '@/constants/status';
import { LocalToolsSettingsModal } from '@/features/desktop/LocalToolsSettingsModal';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { useTenantId } from '@/hooks/useTenantId';
import { deviceApi } from '@/services/agentSphere/devices';
import { toErrorMessage } from '@/services/http';
import { isDesktop } from '@/utils/runtimeEnv';

function riskTone(value?: string): TagTone {
  if (value === TOOL_RISK.CRITICAL) return 'red';
  if (value === TOOL_RISK.WRITE) return 'amber';
  return 'green';
}

export function DevicesSettings() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const [createOpen, setCreateOpen] = useState(false);
  const [localToolsOpen, setLocalToolsOpen] = useState(false);
  const [issuedToken, setIssuedToken] = useState('');
  const [form] = Form.useForm();
  const desktop = isDesktop();

  const summaryQuery = useQuery({
    queryKey: settingsQueryKeys.devicesSummary(tenantId),
    queryFn: ({ signal }) => deviceApi.summary({ signal }),
  });
  const catalogQuery = useQuery({
    queryKey: settingsQueryKeys.deviceCatalog(tenantId),
    queryFn: ({ signal }) => deviceApi.catalog({ signal }),
  });

  const devices = summaryQuery.data || [];
  const catalog = catalogQuery.data || [];
  const primaryDevice = devices[0];

  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.devicesSummary(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: settingsQueryKeys.deviceCatalog(tenantId),
    });
  };

  const toggleAuthorization = async (device: any) => {
    const next =
      device.toolAuthorization === TOOL_AUTHORIZATION.ALLOW_ALL
        ? TOOL_AUTHORIZATION.PROMPT
        : TOOL_AUTHORIZATION.ALLOW_ALL;
    try {
      await deviceApi.setToolAuthorization(device.id, next);
      message.success(intl.formatMessage({ id: 'settings.saved' }));
      refresh();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.saveFailed' }),
        ),
      );
    }
  };

  const submitConnection = async () => {
    try {
      const values = await form.validateFields();
      const issued = await deviceApi.create({
        name: values.name,
        connectionKind: values.connectionKind,
        deviceKey: values.deviceKey || undefined,
      });
      setCreateOpen(false);
      form.resetFields();
      if (issued?.token) setIssuedToken(issued.token);
      message.success(intl.formatMessage({ id: 'devices.created' }));
      refresh();
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'settings.saveFailed' }),
          ),
        );
      }
    }
  };

  const rotateToken = (connection: any) => {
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
          refresh();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'settings.actionFailed' }),
            ),
          );
        }
      },
    });
  };

  const removeConnection = (connection: any) => {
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
          refresh();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'settings.deleteFailed' }),
            ),
          );
        }
      },
    });
  };

  const connections = devices.flatMap((device: any) =>
    (device.connections || []).map((connection: any) => ({
      ...connection,
      deviceName: device.name,
    })),
  );
  const toolAuthorizationAllow =
    primaryDevice?.toolAuthorization === TOOL_AUTHORIZATION.ALLOW_ALL;

  return (
    <>
      <div className="settings-sticky-head">
        <h3>{intl.formatMessage({ id: 'settings.devices' })}</h3>
        <p>{intl.formatMessage({ id: 'settings.devicesDesc' })}</p>
      </div>

      {desktop ? (
        <div className="desktop-tools-entry-card">
          <div className="desktop-tools-entry-copy">
            <strong>
              {intl.formatMessage({ id: 'desktop.localTools.entryTitle' })}
            </strong>
            <span>
              {intl.formatMessage({ id: 'desktop.localTools.entryDesc' })}
            </span>
          </div>
          <Button
            size="small"
            icon={<ToolOutlined />}
            onClick={() => setLocalToolsOpen(true)}
          >
            {intl.formatMessage({ id: 'desktop.localTools.entryOpen' })}
          </Button>
        </div>
      ) : null}

      {primaryDevice ? (
        <div className="device-card">
          <div className="device-icon">
            <MonitorOutlined />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <strong>
              {primaryDevice.name}
              <TagPill tone={primaryDevice.online ? 'green' : 'amber'}>
                {intl.formatMessage({
                  id: primaryDevice.online
                    ? 'devices.online'
                    : 'devices.offline',
                })}
              </TagPill>
            </strong>
            <span>
              {[primaryDevice.os, primaryDevice.arch]
                .filter(Boolean)
                .join(' · ') || '-'}
              {primaryDevice.lastSeenAt ? ` · ${primaryDevice.lastSeenAt}` : ''}
            </span>
          </div>
          <Button size="small" icon={<ReloadOutlined />} onClick={refresh}>
            {intl.formatMessage({ id: 'common.refresh' })}
          </Button>
        </div>
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'devices.connectionsEmpty' })}
        </div>
      )}

      <div className="section-row">
        <h4 className="section-title">
          {intl.formatMessage({ id: 'devices.tools' })}
          <span className="muted">{catalog.length}</span>
        </h4>
      </div>
      <div className="color-card soft" style={{ marginBottom: 16 }}>
        {primaryDevice ? (
          <div className="switch-row">
            <div className="switch-copy">
              <strong>
                {intl.formatMessage({ id: 'devices.toolAuthorization' })}
              </strong>
              <span>
                {intl.formatMessage({
                  id: toolAuthorizationAllow
                    ? 'devices.allowAll'
                    : 'devices.prompt',
                })}
              </span>
            </div>
            <Switch
              size="small"
              checked={toolAuthorizationAllow}
              onChange={() => void toggleAuthorization(primaryDevice)}
            />
          </div>
        ) : null}
        {catalogQuery.isLoading ? (
          <div className="loading-block">
            <span className="faint">
              {intl.formatMessage({ id: 'common.loading' })}
            </span>
          </div>
        ) : catalog.length ? (
          catalog.map((tool: any) => (
            <div className="switch-row" key={String(tool.id ?? tool.name)}>
              <span className="obs-item-icon">
                <ToolOutlined />
              </span>
              <div className="switch-copy">
                <strong>
                  {tool.displayName || tool.name}
                  <span className="inline-actions" style={{ marginLeft: 6 }}>
                    <TagPill tone={riskTone(tool.risk)}>
                      {intl.formatMessage({
                        id: `devices.riskValue.${tool.risk || TOOL_RISK.READ}`,
                      })}
                    </TagPill>
                    {tool.version ? (
                      <span className="faint">{tool.version}</span>
                    ) : null}
                  </span>
                </strong>
                <span>{tool.description || '-'}</span>
              </div>
              <TagPill tone={tool.enabled === false ? 'default' : 'green'}>
                {intl.formatMessage({
                  id:
                    tool.enabled === false
                      ? 'capabilities.disable'
                      : 'capabilities.enable',
                })}
              </TagPill>
            </div>
          ))
        ) : (
          <div className="empty-block">
            {intl.formatMessage({ id: 'devices.toolsEmpty' })}
          </div>
        )}
      </div>

      <div className="section-row">
        <h4 className="section-title">
          {intl.formatMessage({ id: 'devices.runtimeConnections' })}
          <span className="muted">{connections.length}</span>
        </h4>
        <Button
          size="small"
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setCreateOpen(true)}
        >
          {intl.formatMessage({ id: 'devices.createConnection' })}
        </Button>
      </div>
      <div className="color-card soft" style={{ marginBottom: 16 }}>
        {summaryQuery.isLoading ? (
          <div className="loading-block">
            <span className="faint">
              {intl.formatMessage({ id: 'common.loading' })}
            </span>
          </div>
        ) : connections.length ? (
          connections.map((connection: any) => (
            <div className="cap-list-item" key={connection.id}>
              <span className="obs-item-icon">
                <MonitorOutlined />
              </span>
              <div className="cap-main">
                <div className="cap-title-line">
                  <strong>{connection.name}</strong>
                  <TagPill
                    tone={
                      connection.status === DEVICE_CONNECTION_STATUS.ACTIVE
                        ? 'blue'
                        : 'default'
                    }
                  >
                    {intl.formatMessage({
                      id: `status.value.${connection.status || COMMON_STATUS.UNKNOWN}`,
                    })}
                  </TagPill>
                  <TagPill tone={connection.online ? 'green' : 'amber'}>
                    {intl.formatMessage({
                      id: connection.online
                        ? 'devices.online'
                        : 'devices.offline',
                    })}
                  </TagPill>
                </div>
                <div className="cap-detail">
                  {connection.connectionKind} ·{' '}
                  {connection.driverState
                    ? intl.formatMessage({
                        id:
                          DEVICE_DRIVER_STATE_LABEL_KEYS[
                            connection.driverState
                          ] || 'devices.driverState.unknown',
                      })
                    : '-'}
                  {connection.driverVersion
                    ? ` · ${connection.driverVersion}`
                    : ''}
                </div>
              </div>
              <div className="cap-actions">
                <Button size="small" onClick={() => rotateToken(connection)}>
                  {intl.formatMessage({ id: 'devices.rotateToken' })}
                </Button>
                <Button
                  size="small"
                  danger
                  onClick={() => removeConnection(connection)}
                >
                  {intl.formatMessage({ id: 'common.delete' })}
                </Button>
              </div>
            </div>
          ))
        ) : (
          <div className="empty-block">
            {intl.formatMessage({ id: 'devices.connectionsEmpty' })}
          </div>
        )}
      </div>

      <Modal
        open={createOpen}
        title={intl.formatMessage({ id: 'devices.createConnection' })}
        onCancel={() => setCreateOpen(false)}
        onOk={() => void submitConnection()}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{ connectionKind: DEVICE_CONNECTION_KIND.OPENCODE }}
        >
          <Form.Item
            name="name"
            label={intl.formatMessage({ id: 'common.name' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
            ]}
          >
            <Input maxLength={128} />
          </Form.Item>
          <Form.Item
            name="connectionKind"
            label={intl.formatMessage({ id: 'devices.connectionKind' })}
            rules={[
              {
                required: true,
                message: intl.formatMessage({ id: 'settings.fieldRequired' }),
              },
            ]}
          >
            <Select
              options={DEVICE_CONNECTION_KIND_OPTIONS.map((item) => ({
                value: item,
                label: item,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="deviceKey"
            label={intl.formatMessage({ id: 'devices.deviceKey' })}
          >
            <Input maxLength={64} />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(issuedToken)}
        title={intl.formatMessage({ id: 'devices.tokenTitle' })}
        onCancel={() => setIssuedToken('')}
        footer={
          <Button type="primary" onClick={() => setIssuedToken('')}>
            {intl.formatMessage({ id: 'common.close' })}
          </Button>
        }
      >
        <p className="muted">
          {intl.formatMessage({ id: 'devices.tokenHint' })}
        </p>
        <pre className="code-output">{issuedToken}</pre>
      </Modal>

      {desktop ? (
        <LocalToolsSettingsModal
          open={localToolsOpen}
          onClose={() => setLocalToolsOpen(false)}
        />
      ) : null}
    </>
  );
}
