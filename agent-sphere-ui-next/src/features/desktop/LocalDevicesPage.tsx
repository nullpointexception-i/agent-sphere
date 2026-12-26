import {
  CloudServerOutlined,
  DesktopOutlined,
  FolderOpenOutlined,
  ReloadOutlined,
  SyncOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Alert, App as AntApp, Button } from 'antd';
import { useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { toErrorMessage } from '@/services/http';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { isDesktop } from '@/utils/runtimeEnv';
import { useDesktopRegistration } from './DesktopRegistrationProvider';
import { DesktopRuntimeStatusCard } from './DesktopRuntimeStatusCard';
import { DeviceCatalogSection } from './DeviceCatalogSection';
import { desktopRegistrationErrorKey } from './desktopRegistrationModel';
import { LocalDeviceCard } from './LocalDeviceCard';
import { LocalToolRunsTable } from './LocalToolRunsTable';
import { LocalToolsConfigSection } from './LocalToolsConfigSection';
import {
  flattenDeviceConnections,
  resolveBridgeConnectionId,
} from './localDevicesModel';
import { RuntimeConnectionsSection } from './RuntimeConnectionsSection';
import { ServerSettingsModal } from './ServerSettingsModal';
import {
  useDesktopBridgeSettings,
  useDesktopRuntimeStatus,
  useDeviceInventory,
} from './useLocalDevices';

export function LocalDevicesPage() {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const desktop = isDesktop();
  const bridge = getDesktopBridge();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const {
    devices,
    catalog,
    summaryLoading,
    summaryError,
    catalogLoading,
    catalogError,
    isFetching,
    refreshDevices,
    refreshSummary,
  } = useDeviceInventory();
  const {
    settings,
    setSettings,
    loading: settingsLoading,
  } = useDesktopBridgeSettings(desktop ? bridge : undefined);
  const runtime = useDesktopRuntimeStatus(desktop ? bridge : undefined);
  const {
    registering,
    error: registrationError,
    ensureRegistration,
  } = useDesktopRegistration();
  const registrationErrorKey = desktopRegistrationErrorKey(registrationError);
  const registrationErrorText = registrationError
    ? registrationErrorKey
      ? intl.formatMessage({ id: registrationErrorKey })
      : toErrorMessage(
          registrationError,
          intl.formatMessage({ id: 'desktop.registration.failedHint' }),
        )
    : undefined;

  const retryRegistration = async () => {
    try {
      await ensureRegistration();
      await refreshDevices();
    } catch {
      // The provider keeps the failure visible in the registration alert.
    }
  };

  const connections = flattenDeviceConnections(devices);
  const connectionId = resolveBridgeConnectionId(settings);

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

  const reconnect = async () => {
    if (!bridge?.runtime.reconnect) {
      message.info(intl.formatMessage({ id: 'desktop.status.noBridge' }));
      return;
    }
    try {
      await ensureRegistration();
      await bridge.runtime.reconnect();
      setSettings(await bridge.settings.get());
      await refreshDevices();
    } catch (error) {
      const key = desktopRegistrationErrorKey(error);
      message.error(
        key
          ? intl.formatMessage({ id: key })
          : toErrorMessage(
              error,
              intl.formatMessage({ id: 'desktop.common.actionFailed' }),
            ),
      );
    }
  };

  return (
    <div className="page-surface local-devices-page">
      <PageHeader
        title={intl.formatMessage({ id: 'desktop.localDevices.title' })}
        description={intl.formatMessage({
          id: 'desktop.localDevices.description',
        })}
        extra={
          <div className="local-devices-actions">
            <Button
              icon={<ReloadOutlined />}
              loading={isFetching}
              onClick={() => void refreshDevices()}
            >
              {intl.formatMessage({ id: 'common.refresh' })}
            </Button>
            {desktop ? (
              <>
                <Button
                  icon={<FolderOpenOutlined />}
                  onClick={() => void openWorkspace()}
                >
                  {intl.formatMessage({ id: 'desktop.status.openWorkspace' })}
                </Button>
                <Button
                  icon={<CloudServerOutlined />}
                  onClick={() => setSettingsOpen(true)}
                >
                  {intl.formatMessage({ id: 'desktop.status.settings' })}
                </Button>
                <Button
                  icon={<SyncOutlined />}
                  loading={registering}
                  onClick={() => void reconnect()}
                >
                  {intl.formatMessage({ id: 'desktop.status.reconnect' })}
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {!desktop ? (
        <Alert
          className="local-devices-desktop-notice"
          type="info"
          showIcon
          title={intl.formatMessage({
            id: 'desktop.localDevices.desktopOnlyNotice',
          })}
        />
      ) : null}
      {desktop && !bridge ? (
        <Alert
          className="local-devices-desktop-notice"
          type="info"
          showIcon
          title={intl.formatMessage({ id: 'desktop.status.noBridge' })}
        />
      ) : null}

      {desktop && bridge && registrationError ? (
        <Alert
          className="local-devices-desktop-notice"
          type="warning"
          showIcon
          title={intl.formatMessage({ id: 'desktop.registration.failed' })}
          description={
            registering
              ? intl.formatMessage({ id: 'desktop.registration.registering' })
              : registrationErrorText
          }
          action={
            <Button
              size="small"
              loading={registering}
              onClick={() => void retryRegistration()}
            >
              {intl.formatMessage({ id: 'desktop.registration.retry' })}
            </Button>
          }
        />
      ) : null}

      {desktop && bridge && runtime ? (
        <DesktopRuntimeStatusCard runtime={runtime} />
      ) : null}

      <section className="local-devices-section">
        <div className="local-devices-section-head">
          <div>
            <h4 className="local-devices-section-title">
              <DesktopOutlined />
              <span>
                {intl.formatMessage({
                  id: 'desktop.localDevices.devices.title',
                })}
              </span>
              <span className="local-devices-section-count">
                {devices.length}
              </span>
            </h4>
            <p className="local-devices-section-desc">
              {intl.formatMessage({
                id: 'desktop.localDevices.devices.description',
              })}
            </p>
          </div>
        </div>

        {summaryError ? (
          <Alert
            type="error"
            showIcon
            title={intl.formatMessage({
              id: 'desktop.localDevices.devices.loadFailed',
            })}
            description={toErrorMessage(
              summaryError,
              intl.formatMessage({ id: 'desktop.common.actionFailed' }),
            )}
          />
        ) : null}

        {summaryLoading ? (
          <div className="empty-block">
            {intl.formatMessage({ id: 'common.loading' })}
          </div>
        ) : devices.length ? (
          <div className="local-devices-grid">
            {devices.map((device) => (
              <LocalDeviceCard
                key={device.id}
                device={device}
                onAuthorizationUpdated={refreshSummary}
              />
            ))}
          </div>
        ) : !summaryError ? (
          <div className="empty-block">
            {intl.formatMessage({
              id: 'desktop.localDevices.devices.empty',
            })}
          </div>
        ) : null}
      </section>

      <DeviceCatalogSection
        catalog={catalog}
        loading={catalogLoading}
        error={catalogError}
      />

      <RuntimeConnectionsSection
        connections={connections}
        loading={summaryLoading}
        error={summaryError}
        onRefresh={refreshDevices}
      />

      {desktop && bridge ? (
        <>
          <LocalToolsConfigSection
            bridge={bridge}
            settings={settings}
            loading={settingsLoading}
            onSettingsUpdated={setSettings}
            onOpenWorkspace={openWorkspace}
          />
          <section className="local-devices-section">
            <div className="local-devices-section-head">
              <div>
                <h4 className="local-devices-section-title">
                  <UnorderedListOutlined />
                  <span>
                    {intl.formatMessage({
                      id: 'desktop.localTools.runs.title',
                    })}
                  </span>
                </h4>
                <p className="local-devices-section-desc">
                  {intl.formatMessage({
                    id: 'desktop.localTools.runs.hint',
                  })}
                </p>
              </div>
            </div>
            <div className="local-devices-card">
              <LocalToolRunsTable connectionId={connectionId} />
            </div>
          </section>
        </>
      ) : null}

      {desktop ? (
        <ServerSettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
        />
      ) : null}
    </div>
  );
}
