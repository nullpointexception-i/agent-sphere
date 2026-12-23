import { FolderOpenOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  Button,
  Col,
  Divider,
  Form,
  type FormInstance,
  Input,
  InputNumber,
  Row,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
} from 'antd';
import type { DesktopLocalToolSecrets } from '@/utils/desktopBridge';
import {
  LOCAL_TOOLS_LIMITS,
  type LocalToolsFormValues,
} from './localToolsSettingsModel';

export interface LocalToolInstalledApp {
  id: string;
  name: string;
  path: string;
  executable: string;
}

export interface LocalToolsSettingsFormProps {
  form: FormInstance<LocalToolsFormValues>;
  installedApps: LocalToolInstalledApp[];
  appsLoading: boolean;
  secrets: DesktopLocalToolSecrets | null;
  keyValue: string;
  savingKey: boolean;
  onKeyValueChange: (value: string) => void;
  onSaveKey: (value: string | null) => void;
  onBrowseWorkspace: () => void;
  onOpenWorkspace: () => void;
}

export function LocalToolsSettingsForm({
  form,
  installedApps,
  appsLoading,
  secrets,
  keyValue,
  savingKey,
  onKeyValueChange,
  onSaveKey,
  onBrowseWorkspace,
  onOpenWorkspace,
}: LocalToolsSettingsFormProps) {
  const intl = useIntl();
  const shellEnabled = Form.useWatch('shellEnabled', form);
  const mediaEnabled = Form.useWatch('mediaEnabled', form);

  return (
    <Form
      form={form}
      layout="vertical"
      size="small"
      className="desktop-tools-form"
    >
      <Form.Item
        name="deviceName"
        label={intl.formatMessage({ id: 'desktop.localTools.deviceName' })}
        extra={intl.formatMessage({ id: 'desktop.localTools.deviceNameHint' })}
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
        <Col xs={24} sm={6} md={5}>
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
        <Col xs={24} sm={18} md={19}>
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
        <Col xs={24} sm={6} md={5}>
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
        <Col xs={24} sm={18} md={19}>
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
        <Col xs={24} sm={6} md={6}>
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
        <Col xs={24} sm={9} md={9}>
          <Form.Item
            name="ffmpegPath"
            label={intl.formatMessage({
              id: 'desktop.localTools.media.ffmpeg',
            })}
          >
            <Input disabled={!mediaEnabled} placeholder="ffmpeg" />
          </Form.Item>
        </Col>
        <Col xs={24} sm={9} md={9}>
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
        <Col xs={24} sm={12} md={12}>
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
        <Col xs={24} sm={6} md={6}>
          <Form.Item
            name="minimaxVideoModel"
            label={intl.formatMessage({
              id: 'desktop.localTools.media.videoModel',
            })}
          >
            <Input disabled={!mediaEnabled} />
          </Form.Item>
        </Col>
        <Col xs={24} sm={6} md={6}>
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
        <Space.Compact className="desktop-tools-compact">
          <Input.Password
            value={keyValue}
            disabled={!mediaEnabled}
            placeholder={intl.formatMessage({
              id: secrets?.minimaxApiKey
                ? 'desktop.localTools.media.apiKeySet'
                : 'desktop.localTools.media.apiKeyEmpty',
            })}
            onChange={(event) => onKeyValueChange(event.target.value)}
          />
          <Button
            loading={savingKey}
            disabled={!mediaEnabled || !keyValue.trim()}
            onClick={() => onSaveKey(keyValue)}
          >
            {intl.formatMessage({
              id: 'desktop.localTools.media.saveKey',
            })}
          </Button>
          <Button
            danger
            loading={savingKey}
            disabled={!secrets?.minimaxApiKey}
            onClick={() => onSaveKey(null)}
          >
            {intl.formatMessage({
              id: 'desktop.localTools.media.clearKey',
            })}
          </Button>
        </Space.Compact>
        <Tag
          className="desktop-tools-key-status"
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
        <Space.Compact className="desktop-tools-compact">
          <Form.Item name="workspaceRoot" noStyle>
            <Input
              placeholder={intl.formatMessage({
                id: 'desktop.localTools.storage.workspacePlaceholder',
              })}
            />
          </Form.Item>
          <Button onClick={onBrowseWorkspace}>
            {intl.formatMessage({
              id: 'desktop.localTools.storage.browse',
            })}
          </Button>
          <Button icon={<FolderOpenOutlined />} onClick={onOpenWorkspace}>
            {intl.formatMessage({
              id: 'desktop.localTools.storage.open',
            })}
          </Button>
        </Space.Compact>
      </Form.Item>
      <Row gutter={16}>
        <Col xs={24} sm={8}>
          <Form.Item
            name="artifactTtlHours"
            label={intl.formatMessage({
              id: 'desktop.localTools.storage.ttl',
            })}
          >
            <InputNumber
              className="desktop-tools-number"
              min={LOCAL_TOOLS_LIMITS.ttlMin}
              max={LOCAL_TOOLS_LIMITS.ttlMax}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item
            name="maxArtifacts"
            label={intl.formatMessage({
              id: 'desktop.localTools.storage.maxEntries',
            })}
          >
            <InputNumber
              className="desktop-tools-number"
              min={LOCAL_TOOLS_LIMITS.maxArtifactsMin}
              max={LOCAL_TOOLS_LIMITS.maxArtifactsMax}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item
            name="maxArtifactMb"
            label={intl.formatMessage({
              id: 'desktop.localTools.storage.maxSize',
            })}
          >
            <InputNumber
              className="desktop-tools-number"
              min={LOCAL_TOOLS_LIMITS.maxArtifactMbMin}
              max={LOCAL_TOOLS_LIMITS.maxArtifactMbMax}
            />
          </Form.Item>
        </Col>
      </Row>

      <Divider titlePlacement="left" className="desktop-tools-divider">
        {intl.formatMessage({ id: 'desktop.localTools.limits.title' })}
      </Divider>
      <Row gutter={16}>
        <Col xs={24} sm={8}>
          <Form.Item
            name="timeoutSec"
            label={intl.formatMessage({
              id: 'desktop.localTools.limits.timeout',
            })}
          >
            <InputNumber
              className="desktop-tools-number"
              min={LOCAL_TOOLS_LIMITS.timeoutMin}
              max={LOCAL_TOOLS_LIMITS.timeoutMax}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item
            name="rateLimitPerMinute"
            label={intl.formatMessage({
              id: 'desktop.localTools.limits.rate',
            })}
          >
            <InputNumber
              className="desktop-tools-number"
              min={LOCAL_TOOLS_LIMITS.rateMin}
              max={LOCAL_TOOLS_LIMITS.rateMax}
            />
          </Form.Item>
        </Col>
        <Col xs={24} sm={8}>
          <Form.Item
            name="maxConcurrentJobs"
            label={intl.formatMessage({
              id: 'desktop.localTools.limits.jobs',
            })}
          >
            <InputNumber
              className="desktop-tools-number"
              min={LOCAL_TOOLS_LIMITS.jobsMin}
              max={LOCAL_TOOLS_LIMITS.jobsMax}
            />
          </Form.Item>
        </Col>
      </Row>
    </Form>
  );
}
