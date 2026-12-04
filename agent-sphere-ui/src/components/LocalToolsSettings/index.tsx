import { DesktopOutlined, FolderOpenOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  Alert,
  Button,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  message,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import {
  type DesktopBridgeLocalTools,
  type DesktopBridgeSettings,
  type DesktopLocalToolSecrets,
  getDesktopBridge,
} from '@/utils/desktopBridge';
import { LocalToolRunsTable } from './RunsTable';

const BYTES_PER_MB = 1024 * 1024;
const DEFAULT_ARTIFACT_TTL_HOURS = 168;
const DEFAULT_MAX_ARTIFACTS = 200;
const DEFAULT_MAX_ARTIFACT_MB = 2048;
const DEFAULT_RATE_LIMIT_PER_MINUTE = 60;
const DEFAULT_MAX_CONCURRENT_JOBS = 2;

interface LocalToolsFormValues {
  deviceName?: string;
  enabled: boolean;
  shellEnabled: boolean;
  computerEnabled: boolean;
  mediaEnabled: boolean;
  workspaceRoot?: string;
  allowedCommands?: string[];
  allowedApps?: string[];
  timeoutSec?: number;
  ffmpegPath?: string;
  ffprobePath?: string;
  minimaxApiBase?: string;
  minimaxVideoModel?: string;
  minimaxVoice?: string;
  artifactTtlHours?: number;
  maxArtifacts?: number;
  maxArtifactMb?: number;
  rateLimitPerMinute?: number;
  maxConcurrentJobs?: number;
}

export interface LocalToolsSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

function t(
  intl: ReturnType<typeof useIntl>,
  id: string,
  defaultMessage: string,
  values?: Record<string, string | number>,
): string {
  return intl.formatMessage(
    { id: `desktop.localTools.${id}`, defaultMessage },
    values,
  );
}

function toFormValues(
  settings: DesktopBridgeSettings | null,
): LocalToolsFormValues {
  const config: DesktopBridgeLocalTools = settings?.localTools ?? {
    enabled: false,
    shellEnabled: false,
  };
  return {
    deviceName: settings?.deviceName ?? '',
    enabled: config.enabled,
    shellEnabled: config.shellEnabled,
    computerEnabled: config.computerEnabled ?? false,
    mediaEnabled: config.mediaEnabled ?? false,
    workspaceRoot: config.workspaceRoot ?? '',
    allowedCommands: config.allowedCommands ?? [],
    allowedApps: config.allowedApps ?? [],
    timeoutSec: config.timeoutSec ?? 60,
    ffmpegPath: config.ffmpegPath ?? '',
    ffprobePath: config.ffprobePath ?? '',
    minimaxApiBase: config.minimaxApiBase ?? '',
    minimaxVideoModel: config.minimaxVideoModel ?? '',
    minimaxVoice: config.minimaxVoice ?? '',
    artifactTtlHours: config.artifactTtlHours ?? DEFAULT_ARTIFACT_TTL_HOURS,
    maxArtifacts: config.maxArtifacts ?? DEFAULT_MAX_ARTIFACTS,
    maxArtifactMb: Math.round(
      (config.maxArtifactBytes ?? DEFAULT_MAX_ARTIFACT_MB * BYTES_PER_MB) /
        BYTES_PER_MB,
    ),
    rateLimitPerMinute:
      config.rateLimitPerMinute ?? DEFAULT_RATE_LIMIT_PER_MINUTE,
    maxConcurrentJobs: config.maxConcurrentJobs ?? DEFAULT_MAX_CONCURRENT_JOBS,
  };
}

/**
 * Desktop-only panel for the tools a cloud instance may run on this machine.
 * Videos and audio stay in the local workspace; the cloud only sees a ref.
 */
export function LocalToolsSettingsModal({
  open,
  onClose,
}: LocalToolsSettingsModalProps) {
  const intl = useIntl();
  const bridge = getDesktopBridge();
  const [form] = Form.useForm<LocalToolsFormValues>();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [secrets, setSecrets] = useState<DesktopLocalToolSecrets | null>(null);
  const [connectionId, setConnectionId] = useState<number | undefined>();
  const [keyValue, setKeyValue] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const shellEnabled = Form.useWatch('shellEnabled', form);
  const mediaEnabled = Form.useWatch('mediaEnabled', form);
  const [installedApps, setInstalledApps] = useState<
    Array<{ id: string; name: string; path: string; executable: string }>
  >([]);
  const [appsLoading, setAppsLoading] = useState(false);

  const loadInstalledApps = async () => {
    const list = bridge?.localTools.listApplications;
    if (!list) return;
    setAppsLoading(true);
    try {
      const rows = await list();
      setInstalledApps(Array.isArray(rows) ? rows : []);
    } catch {
      setInstalledApps([]);
    } finally {
      setAppsLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void loadInstalledApps();
    // The bridge method is optional (older desktop builds do not expose it).
  }, [open, bridge]);

  useEffect(() => {
    if (!open || !bridge) return;
    let active = true;
    setLoading(true);
    setKeyValue('');
    Promise.all([bridge.settings.get(), bridge.localTools.secrets()])
      .then(([next, secretStatus]) => {
        if (!active) return;
        setSecrets(secretStatus);
        setConnectionId(
          next.environments?.[next.serverUrl]?.connectionId ??
            next.connectionId,
        );
        form.setFieldsValue(toFormValues(next));
      })
      .catch(() => {
        if (active) setSecrets(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, bridge, form]);

  if (!bridge) return null;

  const saveKey = async (value: string | null) => {
    setSavingKey(true);
    try {
      const next = await bridge.localTools.setMinimaxApiKey(value);
      setSecrets(next);
      setKeyValue('');
      message.success(
        next.minimaxApiKey
          ? t(intl, 'keySaved', 'API key saved on this computer')
          : t(intl, 'keyCleared', 'API key removed'),
      );
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setSavingKey(false);
    }
  };

  const save = async () => {
    let values: LocalToolsFormValues;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    setSaving(true);
    try {
      const localTools: DesktopBridgeLocalTools = {
        enabled: values.enabled,
        shellEnabled: values.shellEnabled,
        computerEnabled: values.computerEnabled,
        mediaEnabled: values.mediaEnabled,
        workspaceRoot: values.workspaceRoot?.trim() ?? '',
        allowedCommands: values.allowedCommands ?? [],
        allowedApps: values.allowedApps ?? [],
        timeoutSec: values.timeoutSec ?? 60,
        ffmpegPath: values.ffmpegPath?.trim() ?? '',
        ffprobePath: values.ffprobePath?.trim() ?? '',
        minimaxApiBase: values.minimaxApiBase?.trim() ?? '',
        minimaxVideoModel: values.minimaxVideoModel?.trim() ?? '',
        minimaxVoice: values.minimaxVoice?.trim() ?? '',
        artifactTtlHours: values.artifactTtlHours ?? DEFAULT_ARTIFACT_TTL_HOURS,
        maxArtifacts: values.maxArtifacts ?? DEFAULT_MAX_ARTIFACTS,
        maxArtifactBytes: Math.max(
          BYTES_PER_MB,
          Math.round(
            (values.maxArtifactMb ?? DEFAULT_MAX_ARTIFACT_MB) * BYTES_PER_MB,
          ),
        ),
        rateLimitPerMinute:
          values.rateLimitPerMinute ?? DEFAULT_RATE_LIMIT_PER_MINUTE,
        maxConcurrentJobs:
          values.maxConcurrentJobs ?? DEFAULT_MAX_CONCURRENT_JOBS,
      };
      await bridge.settings.update({
        localTools,
        deviceName: values.deviceName?.trim() || undefined,
      });
      message.success(t(intl, 'saved', 'Local tool settings saved'));
      onClose();
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  };

  const browseWorkspace = async () => {
    const picked = await bridge.settings.pickDirectory();
    if (picked) form.setFieldValue('workspaceRoot', picked);
  };

  const openWorkspace = async () => {
    try {
      const root = await bridge.localTools.openWorkspace();
      message.info(root);
    } catch (error) {
      message.error(error instanceof Error ? error.message : String(error));
    }
  };

  return (
    <Modal
      open={open}
      width={760}
      title={
        <Space>
          <DesktopOutlined />
          <span>{t(intl, 'title', 'Local tools')}</span>
        </Space>
      }
      okText={t(intl, 'save', 'Save')}
      cancelText={t(intl, 'cancel', 'Cancel')}
      okButtonProps={{ loading: saving }}
      onOk={save}
      onCancel={onClose}
      destroyOnHidden
    >
      <Spin spinning={loading}>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title={t(
            intl,
            'localOnlyNote',
            'Videos, audio and screenshots stay in this computer’s workspace. The cloud only stores the desktop id and an opaque reference.',
          )}
        />
        <Form form={form} layout="vertical" size="small">
          <Form.Item
            name="deviceName"
            label={t(intl, 'deviceName', 'Device name')}
            extra={t(
              intl,
              'deviceNameHint',
              'Shown in the chat device selector; defaults to this computer name.',
            )}
          >
            <Input maxLength={128} />
          </Form.Item>
          <Form.Item
            name="enabled"
            label={t(
              intl,
              'enabled',
              'Allow cloud instances to run tools here',
            )}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
          <Typography.Paragraph type="secondary">
            {t(
              intl,
              'approvalNote',
              'Every shell, computer and media action still asks for approval on this desktop.',
            )}
          </Typography.Paragraph>

          <Divider titlePlacement="left">
            {t(intl, 'shell.title', 'Shell')}
          </Divider>
          <Row gutter={16}>
            <Col span={6}>
              <Form.Item
                name="shellEnabled"
                label={t(intl, 'shell.enabled', 'Enabled')}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col span={18}>
              <Form.Item
                name="allowedCommands"
                label={t(
                  intl,
                  'shell.allowed',
                  'Allowed executables (empty uses the defaults)',
                )}
              >
                <Select
                  mode="tags"
                  disabled={!shellEnabled}
                  placeholder="python, node, git, ffmpeg"
                />
              </Form.Item>
            </Col>
          </Row>

          <Divider titlePlacement="left">
            {t(intl, 'computer.title', 'Desktop control')}
          </Divider>
          <Row gutter={16}>
            <Col span={6}>
              <Form.Item
                name="computerEnabled"
                label={t(intl, 'computer.enabled', 'Enabled')}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col span={18}>
              <Form.Item
                name="allowedApps"
                label={t(
                  intl,
                  'computer.allowedApps',
                  'Launchable applications',
                )}
              >
                <Select
                  mode="tags"
                  loading={appsLoading}
                  placeholder="notepad.exe"
                  options={installedApps.map((app) => ({
                    value: app.path || app.executable,
                    label: app.name,
                  }))}
                />
              </Form.Item>
              <Typography.Paragraph
                type="secondary"
                style={{ fontSize: 12, marginTop: -8 }}
              >
                {t(
                  intl,
                  'computer.allowedAppsHint',
                  'Pick installed apps above, or type an executable/path. Apps outside the list still ask for approval when launched.',
                )}
              </Typography.Paragraph>
            </Col>
          </Row>
          <Typography.Paragraph type="secondary">
            {t(
              intl,
              'computer.guard',
              'Clicks and typing stop when you are using the computer (within 1.5s), and credential or password windows are refused.',
            )}
          </Typography.Paragraph>

          <Divider titlePlacement="left">
            {t(intl, 'media.title', 'Video & audio')}
          </Divider>
          <Row gutter={16}>
            <Col span={6}>
              <Form.Item
                name="mediaEnabled"
                label={t(intl, 'media.enabled', 'Enabled')}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col span={9}>
              <Form.Item
                name="ffmpegPath"
                label={t(intl, 'media.ffmpeg', 'ffmpeg path')}
              >
                <Input disabled={!mediaEnabled} placeholder="ffmpeg" />
              </Form.Item>
            </Col>
            <Col span={9}>
              <Form.Item
                name="ffprobePath"
                label={t(intl, 'media.ffprobe', 'ffprobe path')}
              >
                <Input disabled={!mediaEnabled} placeholder="ffprobe" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="minimaxApiBase"
                label={t(intl, 'media.apiBase', 'Generation API base')}
              >
                <Input
                  disabled={!mediaEnabled}
                  placeholder="https://api.example.com"
                />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="minimaxVideoModel"
                label={t(intl, 'media.videoModel', 'Video model')}
              >
                <Input disabled={!mediaEnabled} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="minimaxVoice"
                label={t(intl, 'media.voice', 'TTS voice')}
              >
                <Input disabled={!mediaEnabled} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item label={t(intl, 'media.apiKey', 'API key')}>
            <Space.Compact style={{ width: '100%' }}>
              <Input.Password
                value={keyValue}
                disabled={!mediaEnabled}
                placeholder={
                  secrets?.minimaxApiKey
                    ? t(
                        intl,
                        'media.apiKeySet',
                        'Key is stored on this computer',
                      )
                    : t(
                        intl,
                        'media.apiKeyEmpty',
                        'Paste a key to store it locally',
                      )
                }
                onChange={(event) => setKeyValue(event.target.value)}
              />
              <Button
                loading={savingKey}
                disabled={!mediaEnabled || !keyValue.trim()}
                onClick={() => saveKey(keyValue)}
              >
                {t(intl, 'media.saveKey', 'Save key')}
              </Button>
              <Button
                danger
                loading={savingKey}
                disabled={!secrets?.minimaxApiKey}
                onClick={() => saveKey(null)}
              >
                {t(intl, 'media.clearKey', 'Clear')}
              </Button>
            </Space.Compact>
            <Tag
              style={{ marginTop: 8 }}
              color={secrets?.minimaxApiKey ? 'green' : 'default'}
            >
              {secrets?.minimaxApiKey
                ? t(intl, 'media.keyConfigured', 'Configured')
                : t(intl, 'media.keyMissing', 'Not configured')}
            </Tag>
          </Form.Item>

          <Divider titlePlacement="left">
            {t(intl, 'storage.title', 'Local storage')}
          </Divider>
          <Form.Item label={t(intl, 'storage.workspace', 'Workspace folder')}>
            <Space.Compact style={{ width: '100%' }}>
              <Form.Item name="workspaceRoot" noStyle>
                <Input placeholder="%APPDATA%/agent-sphere-desktop/workspace" />
              </Form.Item>
              <Button onClick={browseWorkspace}>
                {t(intl, 'storage.browse', 'Browse')}
              </Button>
              <Button icon={<FolderOpenOutlined />} onClick={openWorkspace}>
                {t(intl, 'storage.open', 'Open')}
              </Button>
            </Space.Compact>
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="artifactTtlHours"
                label={t(intl, 'storage.ttl', 'Keep files (hours)')}
              >
                <InputNumber min={1} max={8760} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="maxArtifacts"
                label={t(intl, 'storage.maxEntries', 'Max files')}
              >
                <InputNumber min={1} max={5000} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="maxArtifactMb"
                label={t(intl, 'storage.maxSize', 'Max total size (MB)')}
              >
                <InputNumber min={1} max={1048576} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>

          <Divider titlePlacement="left">
            {t(intl, 'limits.title', 'Limits')}
          </Divider>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="timeoutSec"
                label={t(intl, 'limits.timeout', 'Command timeout (seconds)')}
              >
                <InputNumber min={1} max={300} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="rateLimitPerMinute"
                label={t(intl, 'limits.rate', 'Calls per minute')}
              >
                <InputNumber min={1} max={600} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="maxConcurrentJobs"
                label={t(intl, 'limits.jobs', 'Concurrent media jobs')}
              >
                <InputNumber min={1} max={8} style={{ width: '100%' }} />
              </Form.Item>
            </Col>
          </Row>
        </Form>
        <Divider titlePlacement="left">
          {t(intl, 'runs.title', 'Recent runs')}
        </Divider>
        <LocalToolRunsTable connectionId={connectionId} />
      </Spin>
    </Modal>
  );
}
