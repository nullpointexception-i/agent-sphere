import { InfoCircleOutlined, LinkOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  Alert,
  App as AntApp,
  Button,
  Input,
  Popover,
  Radio,
  Select,
  Space,
  Switch,
  Tag,
  Tooltip,
  Typography,
} from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { useDesktopRegistration } from '@/features/desktop/DesktopRegistrationProvider';
import { desktopRegistrationErrorKey } from '@/features/desktop/desktopRegistrationModel';
import { deviceConnectionApi } from '@/services/agentSphere/deviceConnections';
import {
  type SuperAgentRecord,
  superAgentApi,
} from '@/services/agentSphere/im';
import {
  type DesktopAgentProfile,
  type DesktopBridgeDriver,
  type DesktopBridgeModel,
  type DesktopDriverKind,
  getDesktopBridge,
} from '@/utils/desktopBridge';
import { LOCAL_RUNTIME_CONNECT } from '../constants';

const RUNTIME_META: Record<DesktopDriverKind, { label: string }> = {
  OPENCODE: { label: 'opencode' },
  CODEX: { label: 'Codex' },
};

const RUNTIME_KINDS: DesktopDriverKind[] = ['OPENCODE', 'CODEX'];

const DEFAULT_LOCAL_PROFILE: Omit<
  DesktopAgentProfile,
  'agentId' | 'agentName'
> = {
  driver: 'OPENCODE',
  workspace: '',
  approvalPolicy: 'on-request',
  sandbox: 'workspace-write',
  autoRun: 'mention-only',
  enabled: true,
};

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function LocalAvatarPanel({
  agent,
  onUpdated,
}: {
  agent: SuperAgentRecord;
  onUpdated: (agent: SuperAgentRecord) => void;
}) {
  const intl = useIntl();
  const t = useCallback((id: string) => intl.formatMessage({ id }), [intl]);
  const { message } = AntApp.useApp();
  const bridge = getDesktopBridge();
  const { ensureRegistration } = useDesktopRegistration();
  const [connections, setConnections] = useState<
    Awaited<ReturnType<typeof deviceConnectionApi.list>>
  >([]);
  const [devices, setDevices] = useState<
    Awaited<ReturnType<typeof deviceConnectionApi.summary>>
  >([]);
  const [drivers, setDrivers] = useState<DesktopBridgeDriver[]>([]);
  const [connecting, setConnecting] = useState<DesktopDriverKind>();
  const [connectError, setConnectError] = useState<string>();
  const [profile, setProfile] = useState<DesktopAgentProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [models, setModels] = useState<DesktopBridgeModel[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);

  const boundConnection = useMemo(
    () => connections.find((item) => item.id === agent.deviceConnectionId),
    [connections, agent.deviceConnectionId],
  );
  const boundDevice = useMemo(
    () => devices.find((item) => item.id === boundConnection?.deviceId),
    [devices, boundConnection],
  );

  const reloadConnections = useCallback(async () => {
    try {
      const [nextConnections, nextDevices] = await Promise.all([
        deviceConnectionApi.list().catch(() => []),
        deviceConnectionApi.summary().catch(() => []),
      ]);
      setConnections(nextConnections ?? []);
      setDevices(nextDevices ?? []);
    } catch {
      setConnections([]);
      setDevices([]);
    }
  }, []);

  useEffect(() => {
    void reloadConnections();
  }, [agent.deviceConnectionId, reloadConnections]);

  useEffect(() => {
    if (!bridge) return;
    void bridge.drivers
      .detect()
      .then(setDrivers)
      .catch(() => setDrivers([]));
  }, [bridge]);

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    setProfileLoading(true);
    void bridge.profiles
      .list()
      .then((list) => {
        if (!active) return;
        const found = (list ?? []).find((item) => item.agentId === agent.id);
        setProfile(
          found ?? {
            ...DEFAULT_LOCAL_PROFILE,
            agentId: agent.id,
            agentName: agent.name || '',
          },
        );
      })
      .catch(() => {
        if (active) setProfile(null);
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [agent.id, agent.name, bridge]);

  const effectiveKind = (boundConnection?.connectionKind ??
    connecting ??
    profile?.driver ??
    'OPENCODE') as DesktopDriverKind;

  useEffect(() => {
    if (!bridge || effectiveKind !== 'OPENCODE') {
      setModels([]);
      return;
    }
    let active = true;
    setModelsLoading(true);
    void bridge.drivers
      .models('OPENCODE')
      .then((list) => {
        if (active) setModels(list ?? []);
      })
      .catch(() => {
        if (active) setModels([]);
      })
      .finally(() => {
        if (active) setModelsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bridge, effectiveKind]);

  const driverOf = (kind: DesktopDriverKind) =>
    drivers.find((item) => item.kind === kind);
  const isUsableDriverState = (state?: string) =>
    state === 'READY' || state === 'VERSION_MISMATCH';
  const driverReady = (kind: DesktopDriverKind) =>
    isUsableDriverState(driverOf(kind)?.state);
  const recordOf = (kind: DesktopDriverKind) =>
    boundConnection?.connectionKind === kind
      ? boundConnection
      : connections.find((item) => item.connectionKind === kind);

  const waitUntilOnline = async (): Promise<boolean> => {
    if (!bridge) return false;
    for (
      let attempt = 0;
      attempt < LOCAL_RUNTIME_CONNECT.attempts;
      attempt += 1
    ) {
      const status = await bridge.runtime.status();
      if (status.state === 'ONLINE') return true;
      await wait(LOCAL_RUNTIME_CONNECT.intervalMs);
    }
    return false;
  };

  const createConnection = async (
    kind: DesktopDriverKind,
    deviceKey: string,
  ) => {
    try {
      return await deviceConnectionApi.create({
        name: agent.name || '',
        connectionKind: kind,
        deviceKey,
      });
    } catch (error) {
      const [list, agents] = await Promise.all([
        deviceConnectionApi.list().catch(() => []),
        superAgentApi.list(PAGINATION.SELECTOR_LIMIT).catch(() => []),
      ]);
      const bound = new Set(
        (agents ?? [])
          .map((item) => item.deviceConnectionId)
          .filter((id): id is number => id != null),
      );
      const orphan = (list ?? []).find(
        (item) => !bound.has(item.id) && item.connectionKind === kind,
      );
      if (!orphan) throw error;
      await deviceConnectionApi.delete(orphan.id).catch(() => undefined);
      return deviceConnectionApi.create({
        name: agent.name || '',
        connectionKind: kind,
        deviceKey,
      });
    }
  };

  const connect = async (kind: DesktopDriverKind) => {
    if (!bridge || connecting) return;
    setConnecting(kind);
    setConnectError(undefined);
    try {
      const settings = await bridge.settings.get();
      await ensureRegistration();
      const issued = await createConnection(kind, settings.deviceKey);
      const bound = await superAgentApi.updateDeviceConnection(
        agent.id,
        issued.id,
      );
      onUpdated(bound);
      await bridge.runtime.configure({
        serverUrl: settings.serverUrl,
        connectionId: issued.id,
        connectionToken: issued.token,
      });
      const online = await waitUntilOnline();
      if (!online) {
        throw new Error(t('collab.connectTimeout'));
      }
      const probe = (await bridge.drivers.detect()).find(
        (item) => item.kind === kind,
      );
      if (!isUsableDriverState(probe?.state)) {
        throw new Error(t('collab.probeFailed'));
      }
      const profiles = await bridge.profiles.list();
      const existing = (profiles ?? []).find(
        (item) => item.agentId === agent.id,
      );
      if (existing && existing.driver !== kind) {
        await bridge.profiles.save({ ...existing, driver: kind });
        setProfile({ ...existing, driver: kind });
      }
      await reloadConnections();
      message.success(t('collab.runtimeConnected'));
    } catch (reason) {
      const errorKey = desktopRegistrationErrorKey(reason);
      setConnectError(
        errorKey
          ? t(errorKey)
          : reason instanceof Error
            ? reason.message
            : String(reason),
      );
      await reloadConnections();
    } finally {
      setConnecting(undefined);
    }
  };

  const patchProfile = (values: Partial<DesktopAgentProfile>) => {
    setProfile((previous) =>
      previous ? { ...previous, ...values } : previous,
    );
  };

  const chooseWorkspace = async () => {
    if (!bridge) return;
    const path = await bridge.profiles.pickWorkspace();
    if (path) patchProfile({ workspace: path });
  };

  const saveProfile = async () => {
    if (!bridge || !profile) return;
    if (!profile.workspace.trim()) {
      message.warning(t('collab.workspaceRequired'));
      return;
    }
    setSavingProfile(true);
    try {
      const list = boundConnection
        ? connections
        : await deviceConnectionApi.list().catch(() => connections);
      const bound = list.find((item) => item.id === agent.deviceConnectionId);
      const driver =
        (bound?.connectionKind as DesktopDriverKind | undefined) ??
        (boundConnection?.connectionKind as DesktopDriverKind | undefined) ??
        profile.driver;
      const next = await bridge.profiles.save({
        ...profile,
        agentId: agent.id,
        agentName: agent.name || '',
        driver,
        model: profile.model?.trim() || undefined,
        workspace: profile.workspace.trim(),
      });
      const saved = (next ?? []).find((item) => item.agentId === agent.id);
      setProfile(saved ?? profile);
      message.success(t('collab.localProfileSaved'));
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSavingProfile(false);
    }
  };

  const removeBinding = async () => {
    if (!bridge) return;
    try {
      await bridge.profiles.remove(agent.id);
      setProfile({
        ...DEFAULT_LOCAL_PROFILE,
        agentId: agent.id,
        agentName: agent.name || '',
      });
      message.success(t('collab.bindingRemoved'));
    } catch (reason) {
      message.error(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const selectedKind =
    (boundConnection?.connectionKind as DesktopDriverKind | undefined) ??
    connecting ??
    undefined;

  const autoRunOptions = [
    { value: 'mention-only', label: t('collab.autoRun.mentionOnly') },
    { value: 'confirm', label: t('collab.autoRun.confirm') },
    { value: 'always', label: t('collab.autoRun.always') },
  ];
  const approvalOptions = [
    { value: 'on-request', label: t('collab.approval.onRequest') },
    { value: 'untrusted', label: t('collab.approval.untrusted') },
    { value: 'never', label: t('collab.approval.never') },
  ];
  const sandboxOptions = [
    { value: 'workspace-write', label: t('collab.sandbox.workspaceWrite') },
    { value: 'read-only', label: t('collab.sandbox.readOnly') },
    { value: 'danger-full-access', label: t('collab.sandbox.fullAccess') },
  ];

  return (
    <>
      <div className="collab-detail-section">
        <div className="collab-detail-label">
          {t('collab.deviceConnection')}
        </div>
        {!bridge ? (
          <Alert
            type="info"
            showIcon
            message={t('collab.runtimeDesktopOnly')}
            description={
              boundConnection
                ? `${boundConnection.name} · ${boundConnection.connectionKind} · ${
                    boundConnection.online
                      ? t('collab.runtimeOnline')
                      : t('collab.runtimeOffline')
                  }`
                : undefined
            }
          />
        ) : (
          <>
            <div className="collab-runtime-device-card">
              <div className="collab-runtime-device-head">
                <span className="collab-runtime-device-name">
                  {t('collab.deviceLabel')}: {boundDevice?.name ?? '-'}
                </span>
                <span
                  className={`collab-runtime-status ${
                    boundDevice?.online ? 'is-online' : ''
                  }`.trim()}
                >
                  <span
                    className="collab-runtime-dot"
                    style={{
                      background: boundDevice?.online ? '#2fa35c' : '#d9d9d9',
                    }}
                  />
                  {boundDevice?.online
                    ? t('collab.runtimeOnline')
                    : t('collab.runtimeOffline')}
                </span>
              </div>
              {boundDevice?.lastSeenAt ? (
                <div className="collab-runtime-device-meta">
                  {t('collab.lastHeartbeat')}{' '}
                  {new Date(boundDevice.lastSeenAt).toLocaleString()}
                </div>
              ) : null}
            </div>
            <Radio.Group
              className="collab-runtime-options"
              value={selectedKind}
              disabled={Boolean(connecting)}
              onChange={(event) =>
                void connect(event.target.value as DesktopDriverKind)
              }
            >
              {RUNTIME_KINDS.map((kind) => {
                const driver = driverOf(kind);
                const ready = driverReady(kind);
                const meta = RUNTIME_META[kind];
                const record = recordOf(kind);
                const online = Boolean(record?.online);
                const dotTitle = record
                  ? `${meta.label} · ${
                      online
                        ? t('collab.runtimeOnline')
                        : t('collab.runtimeOffline')
                    }${record.runtimeVersion ? ` · v${record.runtimeVersion}` : ''}`
                  : t('collab.runtimeNotConnected');
                return (
                  <Radio
                    key={kind}
                    value={kind}
                    disabled={!ready}
                    className="collab-runtime-option"
                  >
                    <div className="collab-runtime-option-content">
                      <div className="collab-runtime-option-main">
                        <span className="collab-runtime-option-name">
                          {meta.label}
                        </span>
                        <Tooltip title={dotTitle}>
                          <span
                            className="collab-runtime-dot"
                            style={{
                              background: online ? '#2fa35c' : '#d9d9d9',
                            }}
                          />
                        </Tooltip>
                        {driver?.state === 'VERSION_MISMATCH' ? (
                          <Tooltip title={driver.message}>
                            <Tag color="warning">
                              {t('collab.runtimeVersionMismatch')}
                            </Tag>
                          </Tooltip>
                        ) : !ready ? (
                          <Tag>{t('collab.runtimeMissing')}</Tag>
                        ) : null}
                        {boundConnection?.connectionKind === kind &&
                        !online &&
                        !connecting ? (
                          <Button
                            type="link"
                            size="small"
                            className="collab-runtime-reconnect"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              void connect(kind);
                            }}
                          >
                            {t('collab.reconnect')}
                          </Button>
                        ) : null}
                      </div>
                      <div className="collab-runtime-option-detail">
                        <Popover
                          content={
                            <div className="collab-runtime-popover">
                              <div>
                                {t('collab.runtimeVersion')}:{' '}
                                {driver?.version ?? '-'}
                              </div>
                              <div>
                                {t('collab.runtimePath')}: {driver?.path ?? '-'}
                              </div>
                              <div>
                                {t('collab.runtimeState')}:{' '}
                                {driver?.state === 'VERSION_MISMATCH'
                                  ? t('collab.runtimeVersionMismatch')
                                  : (driver?.state ?? '-')}
                              </div>
                              {driver?.state === 'VERSION_MISMATCH' &&
                              driver.message ? (
                                <div className="collab-runtime-popover-warn">
                                  {driver.message}
                                </div>
                              ) : null}
                            </div>
                          }
                        >
                          <span className="collab-runtime-info">
                            <InfoCircleOutlined />
                            {t('collab.runtimeDetails')}
                          </span>
                        </Popover>
                      </div>
                    </div>
                  </Radio>
                );
              })}
            </Radio.Group>
            {connecting ? (
              <div className="collab-field-hint">
                <Space size={6}>
                  <LinkOutlined />
                  {t('collab.runtimeConnecting')}
                </Space>
              </div>
            ) : !boundConnection ? (
              <div className="collab-field-hint">
                {t('collab.runtimeEmpty')}
              </div>
            ) : null}
            {connectError ? (
              <Alert
                type="error"
                showIcon
                message={connectError}
                action={
                  <Button
                    size="small"
                    onClick={() =>
                      void connect(
                        (boundConnection?.connectionKind as DesktopDriverKind) ??
                          (drivers.find((item) =>
                            isUsableDriverState(item.state),
                          )?.kind as DesktopDriverKind) ??
                          'OPENCODE',
                      )
                    }
                  >
                    {t('collab.manualConnect')}
                  </Button>
                }
              />
            ) : null}
          </>
        )}
      </div>

      <div className="collab-detail-section">
        <div className="collab-detail-label">{t('collab.localConfig')}</div>
        {!bridge ? (
          <Alert
            type="info"
            showIcon
            message={t('collab.localConfigDesktopOnly')}
          />
        ) : !profile ? (
          <div className="collab-field-hint">
            {profileLoading
              ? t('common.loading')
              : t('collab.localConfigMissing')}
          </div>
        ) : (
          <>
            <div className="collab-local-form">
              <span className="collab-local-form-label">
                {t('collab.driver')}
              </span>
              <span className="collab-local-driver-value">
                {boundConnection?.connectionKind ?? profile.driver}
              </span>

              {effectiveKind === 'OPENCODE' ? (
                <>
                  <span className="collab-local-form-label">
                    {t('collab.model')}
                  </span>
                  <Select
                    showSearch
                    allowClear
                    loading={modelsLoading}
                    value={profile.model || undefined}
                    placeholder={t('collab.localModelPlaceholder')}
                    optionFilterProp="label"
                    onChange={(value: string | undefined) =>
                      patchProfile({ model: value ?? '' })
                    }
                    options={models.map((item) => ({
                      value: `${item.providerID}/${item.id}`,
                      label: `${item.name || item.id} · ${item.providerID}`,
                    }))}
                  />
                  <div className="collab-field-hint collab-local-form-full">
                    {t('collab.localModelHint')}
                  </div>
                </>
              ) : null}

              <span className="collab-local-form-label">
                {t('collab.workspace')}
              </span>
              <Space.Compact style={{ width: '100%' }}>
                <Input
                  value={profile.workspace}
                  placeholder={t('collab.workspacePlaceholder')}
                  style={{ flex: 1 }}
                  onChange={(event) =>
                    patchProfile({ workspace: event.target.value })
                  }
                />
                <Button onClick={() => void chooseWorkspace()}>
                  {t('collab.chooseWorkspace')}
                </Button>
              </Space.Compact>

              <span className="collab-local-form-label">
                {t('collab.autoRunLabel')}
              </span>
              <Select
                style={{ width: '100%' }}
                value={profile.autoRun}
                onChange={(value: string) =>
                  patchProfile({
                    autoRun: value as DesktopAgentProfile['autoRun'],
                  })
                }
                options={autoRunOptions}
              />

              <span className="collab-local-form-label">
                {t('collab.approvalPolicy')}
              </span>
              <Select
                style={{ width: '100%' }}
                value={profile.approvalPolicy}
                onChange={(value: string) =>
                  patchProfile({
                    approvalPolicy:
                      value as DesktopAgentProfile['approvalPolicy'],
                  })
                }
                options={approvalOptions}
              />

              <span className="collab-local-form-label">
                {t('collab.sandboxLabel')}
              </span>
              <Select
                style={{ width: '100%' }}
                value={profile.sandbox}
                onChange={(value: string) =>
                  patchProfile({
                    sandbox: value as DesktopAgentProfile['sandbox'],
                  })
                }
                options={sandboxOptions}
              />

              <div className="collab-local-switch-row">
                <div className="collab-local-switch-copy">
                  <span className="collab-local-form-label">
                    {t('collab.localEnabled')}
                  </span>
                  <span className="collab-field-hint">
                    {t('collab.localEnabledHint')}
                  </span>
                </div>
                <Switch
                  checked={profile.enabled}
                  onChange={(checked) => patchProfile({ enabled: checked })}
                />
              </div>
              {!profile.workspace.trim() ? (
                <div className="collab-local-form-full">
                  <Typography.Text type="warning" style={{ fontSize: 12 }}>
                    {t('collab.localConfigUnbound')}
                  </Typography.Text>
                </div>
              ) : null}
            </div>
            <Space style={{ marginTop: 12 }}>
              <Button
                type="primary"
                loading={savingProfile}
                onClick={() => void saveProfile()}
              >
                {t('collab.saveLocal')}
              </Button>
              <Button danger type="text" onClick={() => void removeBinding()}>
                {t('collab.removeBinding')}
              </Button>
            </Space>
          </>
        )}
      </div>
    </>
  );
}
