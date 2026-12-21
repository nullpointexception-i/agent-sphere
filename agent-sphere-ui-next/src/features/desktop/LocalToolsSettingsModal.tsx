import { DesktopOutlined, FolderOpenOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  Alert,
  App as AntApp,
  Button,
  Col,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useState } from 'react';
import { toErrorMessage } from '@/services/http';
import {
  type DesktopLocalToolSecrets,
  getDesktopBridge,
} from '@/utils/desktopBridge';
import { LocalToolRunsTable } from './LocalToolRunsTable';
import {
  LOCAL_TOOLS_LIMITS,
  type LocalToolsFormValues,
  toLocalToolsFormValues,
  toLocalToolsPatch,
} from './localToolsSettingsModel';

export interface LocalToolsSettingsModalProps {
  open: boolean;
  onClose: () => void;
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
  const { message } = AntApp.useApp();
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
        form.setFieldsValue(toLocalToolsFormValues(next));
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
        intl.formatMessage({
          id: next.minimaxApiKey
            ? 'desktop.localTools.keySaved'
            : 'desktop.localTools.keyCleared',
        }),
      );
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'desktop.common.actionFailed' }),
        ),
      );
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
      await bridge.settings.update(toLocalToolsPatch(values));
      message.success(intl.formatMessage({ id: 'desktop.localTools.saved' }));
      onClose();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'desktop.common.actionFailed' }),
        ),
      );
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

  return (
    <Modal
      open={open}
      width={760}
      className="desktop-tools-modal"
      title={
        <span className="desktop-modal-title">
          <DesktopOutlined />
          <span>{intl.formatMessage({ id: 'desktop.localTools.title' })}</span>
        </span>
      }
      okText={intl.formatMessage({ id: 'desktop.localTools.save' })}
      cancelText={intl.formatMessage({ id: 'desktop.localTools.cancel' })}
      okButtonProps={{ loading: saving }}
      onOk={() => void save()}
      onCancel={onClose}
      destroyOnHidden
    >
      <Spin spinning={loading}>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title={intl.formatMessage({ id: 'desktop.localTools.localOnlyNote' })}
        />
        <Form
          form={form}
          layout="vertical"
          size="small"
          className="desktop-tools-form"
        >
          <Form.Item
            name="deviceName"
            label={intl.formatMessage({ id: 'desktop.localTools.deviceName' })}
            extra={intl.formatMessage({
              id: 'desktop.localTools.deviceNameHint',
            })}
          >
            <Input maxLength={LOCAL_TOOLS_LIMITS.deviceNameMaxLength} />
          </Form.Item>
          <Form.Item
            name="enabled"
            label={intl.formatMessage({ id: 'desktop.localTools.enabled' })}
            valuePropName="checked"
          >
            <Switch />
          </Form.Item>
          <Typography.Paragraph className="desktop-tools-hint">
            {intl.formatMessage({ id: 'desktop.localTools.approvalNote' })}
          </Typography.Paragraph>

          <Divider titlePlacement="left" className="desktop-tools-divider">
            {intl.formatMessage({ id: 'desktop.localTools.shell.title' })}
          </Divider>
          <Row gutter={16}>
            <Col span={6}>
              <Form.Item
                name="shellEnabled"
                label={intl.formatMessage({
                  id: 'desktop.localTools.shell.enabled',
                })}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col span={18}>
              <Form.Item
                name="allowedCommands"
                label={intl.formatMessage({
                  id: 'desktop.localTools.shell.allowed',
                })}
              >
                <Select
                  mode="tags"
                  disabled={!shellEnabled}
                  placeholder={intl.formatMessage({
                    id: 'desktop.localTools.shell.allowedPlaceholder',
                  })}
                />
              </Form.Item>
            </Col>
          </Row>

          <Divider titlePlacement="left" className="desktop-tools-divider">
            {intl.formatMessage({ id: 'desktop.localTools.computer.title' })}
          </Divider>
          <Row gutter={16}>
            <Col span={6}>
              <Form.Item
                name="computerEnabled"
                label={intl.formatMessage({
                  id: 'desktop.localTools.computer.enabled',
                })}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col span={18}>
              <Form.Item
                name="allowedApps"
                label={intl.formatMessage({
                  id: 'desktop.localTools.computer.allowedApps',
                })}
                extra={intl.formatMessage({
                  id: 'desktop.localTools.computer.allowedAppsHint',
                })}
              >
                <Select
                  mode="tags"
                  loading={appsLoading}
                  placeholder={intl.formatMessage({
                    id: 'desktop.localTools.computer.allowedAppsPlaceholder',
                  })}
                  options={installedApps.map((app) => ({
                    value: app.path || app.executable,
                    label: app.name,
                  }))}
                />
              </Form.Item>
            </Col>
          </Row>
          <Typography.Paragraph className="desktop-tools-hint">
            {intl.formatMessage({ id: 'desktop.localTools.computer.guard' })}
          </Typography.Paragraph>

          <Divider titlePlacement="left" className="desktop-tools-divider">
            {intl.formatMessage({ id: 'desktop.localTools.media.title' })}
          </Divider>
          <Row gutter={16}>
            <Col span={6}>
              <Form.Item
                name="mediaEnabled"
                label={intl.formatMessage({
                  id: 'desktop.localTools.media.enabled',
                })}
                valuePropName="checked"
              >
                <Switch />
              </Form.Item>
            </Col>
            <Col span={9}>
              <Form.Item
                name="ffmpegPath"
                label={intl.formatMessage({
                  id: 'desktop.localTools.media.ffmpeg',
                })}
              >
                <Input disabled={!mediaEnabled} placeholder="ffmpeg" />
              </Form.Item>
            </Col>
            <Col span={9}>
              <Form.Item
                name="ffprobePath"
                label={intl.formatMessage({
                  id: 'desktop.localTools.media.ffprobe',
                })}
              >
                <Input disabled={!mediaEnabled} placeholder="ffprobe" />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={16}>
            <Col span={12}>
              <Form.Item
                name="minimaxApiBase"
                label={intl.formatMessage({
                  id: 'desktop.localTools.media.apiBase',
                })}
              >
                <Input
                  disabled={!mediaEnabled}
                  placeholder={intl.formatMessage({
                    id: 'desktop.localTools.media.apiBasePlaceholder',
                  })}
                />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="minimaxVideoModel"
                label={intl.formatMessage({
                  id: 'desktop.localTools.media.videoModel',
                })}
              >
                <Input disabled={!mediaEnabled} />
              </Form.Item>
            </Col>
            <Col span={6}>
              <Form.Item
                name="minimaxVoice"
                label={intl.formatMessage({
                  id: 'desktop.localTools.media.voice',
                })}
              >
                <Input disabled={!mediaEnabled} />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            label={intl.formatMessage({
              id: 'desktop.localTools.media.apiKey',
            })}
          >
            <Space.Compact style={{ width: '100%' }}>
              <Input.Password
                value={keyValue}
                disabled={!mediaEnabled}
                placeholder={intl.formatMessage({
                  id: secrets?.minimaxApiKey
                    ? 'desktop.localTools.media.apiKeySet'
                    : 'desktop.localTools.media.apiKeyEmpty',
                })}
                onChange={(event) => setKeyValue(event.target.value)}
              />
              <Button
                loading={savingKey}
                disabled={!mediaEnabled || !keyValue.trim()}
                onClick={() => void saveKey(keyValue)}
              >
                {intl.formatMessage({
                  id: 'desktop.localTools.media.saveKey',
                })}
              </Button>
              <Button
                danger
                loading={savingKey}
                disabled={!secrets?.minimaxApiKey}
                onClick={() => void saveKey(null)}
              >
                {intl.formatMessage({
                  id: 'desktop.localTools.media.clearKey',
                })}
              </Button>
            </Space.Compact>
            <Tag
              style={{ marginTop: 8 }}
              color={secrets?.minimaxApiKey ? 'green' : 'default'}
            >
              {intl.formatMessage({
                id: secrets?.minimaxApiKey
                  ? 'desktop.localTools.media.keyConfigured'
                  : 'desktop.localTools.media.keyMissing',
              })}
            </Tag>
          </Form.Item>

          <Divider titlePlacement="left" className="desktop-tools-divider">
            {intl.formatMessage({ id: 'desktop.localTools.storage.title' })}
          </Divider>
          <Form.Item
            label={intl.formatMessage({
              id: 'desktop.localTools.storage.workspace',
            })}
          >
            <Space.Compact style={{ width: '100%' }}>
              <Form.Item name="workspaceRoot" noStyle>
                <Input
                  placeholder={intl.formatMessage({
                    id: 'desktop.localTools.storage.workspacePlaceholder',
                  })}
                />
              </Form.Item>
              <Button onClick={() => void browseWorkspace()}>
                {intl.formatMessage({
                  id: 'desktop.localTools.storage.browse',
                })}
              </Button>
              <Button
                icon={<FolderOpenOutlined />}
                onClick={() => void openWorkspace()}
              >
                {intl.formatMessage({
                  id: 'desktop.localTools.storage.open',
                })}
              </Button>
            </Space.Compact>
          </Form.Item>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="artifactTtlHours"
                label={intl.formatMessage({
                  id: 'desktop.localTools.storage.ttl',
                })}
              >
                <InputNumber
                  min={LOCAL_TOOLS_LIMITS.ttlMin}
                  max={LOCAL_TOOLS_LIMITS.ttlMax}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="maxArtifacts"
                label={intl.formatMessage({
                  id: 'desktop.localTools.storage.maxEntries',
                })}
              >
                <InputNumber
                  min={LOCAL_TOOLS_LIMITS.maxArtifactsMin}
                  max={LOCAL_TOOLS_LIMITS.maxArtifactsMax}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="maxArtifactMb"
                label={intl.formatMessage({
                  id: 'desktop.localTools.storage.maxSize',
                })}
              >
                <InputNumber
                  min={LOCAL_TOOLS_LIMITS.maxArtifactMbMin}
                  max={LOCAL_TOOLS_LIMITS.maxArtifactMbMax}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
          </Row>

          <Divider titlePlacement="left" className="desktop-tools-divider">
            {intl.formatMessage({ id: 'desktop.localTools.limits.title' })}
          </Divider>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="timeoutSec"
                label={intl.formatMessage({
                  id: 'desktop.localTools.limits.timeout',
                })}
              >
                <InputNumber
                  min={LOCAL_TOOLS_LIMITS.timeoutMin}
                  max={LOCAL_TOOLS_LIMITS.timeoutMax}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="rateLimitPerMinute"
                label={intl.formatMessage({
                  id: 'desktop.localTools.limits.rate',
                })}
              >
                <InputNumber
                  min={LOCAL_TOOLS_LIMITS.rateMin}
                  max={LOCAL_TOOLS_LIMITS.rateMax}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="maxConcurrentJobs"
                label={intl.formatMessage({
                  id: 'desktop.localTools.limits.jobs',
                })}
              >
                <InputNumber
                  min={LOCAL_TOOLS_LIMITS.jobsMin}
                  max={LOCAL_TOOLS_LIMITS.jobsMax}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            </Col>
          </Row>
        </Form>
        <Divider titlePlacement="left" className="desktop-tools-divider">
          {intl.formatMessage({ id: 'desktop.localTools.runs.title' })}
        </Divider>
        <LocalToolRunsTable connectionId={connectionId} />
      </Spin>
    </Modal>
  );
}
