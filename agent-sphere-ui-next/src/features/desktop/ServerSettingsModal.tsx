import { CloudServerOutlined, LinkOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  Alert,
  App as AntApp,
  Button,
  Input,
  Modal,
  Tag,
  Typography,
} from 'antd';
import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import {
  type DesktopBridgeSettings,
  getDesktopBridge,
} from '@/utils/desktopBridge';
import { isDesktop } from '@/utils/runtimeEnv';
import {
  boundConnectionIdOf,
  mergeRecentServers,
  normalizeServerUrl,
  presetIdOf,
  SERVER_PRESET_LABEL_KEYS,
  SERVER_PRESET_TONES,
  SERVER_PRESETS,
  safeOrigin,
} from './serverSettingsModel';

export interface ServerSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

interface TestResult {
  ok: boolean;
  text: string;
}

/**
 * In-app backend switcher. Each server keeps its own login session and desktop
 * connection binding, so switching does not force a re-login on the other side.
 */
export function ServerSettingsModal({
  open,
  onClose,
}: ServerSettingsModalProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const bridge = getDesktopBridge();
  const [settings, setSettings] = useState<DesktopBridgeSettings | null>(null);
  const [serverUrl, setServerUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  useEffect(() => {
    if (!open || !bridge) return;
    let active = true;
    setLoading(true);
    setTestResult(null);
    bridge.settings
      .get()
      .then((next) => {
        if (!active) return;
        setSettings(next);
        setServerUrl(next.serverUrl);
      })
      .catch(() => {
        if (active) setSettings(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, bridge]);

  if (!bridge) return null;

  const currentOrigin = safeOrigin(settings?.serverUrl);
  const recent = mergeRecentServers(
    currentOrigin,
    settings?.recentServers ?? [],
  );
  const preset = presetIdOf(safeOrigin(serverUrl));
  const boundConnectionId = boundConnectionIdOf(settings);

  const test = async () => {
    let origin: string;
    try {
      origin = normalizeServerUrl(serverUrl);
    } catch {
      message.error(intl.formatMessage({ id: 'desktop.server.invalid' }));
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const result = await bridge.settings.test(origin);
      setTestResult({
        ok: result.ok,
        text: result.ok
          ? intl.formatMessage({ id: 'desktop.server.testOk' })
          : intl.formatMessage(
              { id: 'desktop.server.testFailed' },
              {
                error: result.message || `HTTP ${result.status ?? '?'}`,
              },
            ),
      });
    } catch (error) {
      setTestResult({
        ok: false,
        text: intl.formatMessage(
          { id: 'desktop.server.testFailed' },
          {
            error:
              error instanceof Error
                ? error.message
                : intl.formatMessage({ id: 'desktop.common.unknownError' }),
          },
        ),
      });
    } finally {
      setTesting(false);
    }
  };

  const save = () => {
    let origin: string;
    try {
      origin = normalizeServerUrl(serverUrl);
    } catch {
      message.error(intl.formatMessage({ id: 'desktop.server.invalid' }));
      return;
    }
    if (origin === currentOrigin) {
      message.info(intl.formatMessage({ id: 'desktop.server.same' }));
      return;
    }
    modal.confirm({
      title: intl.formatMessage(
        { id: 'desktop.server.confirmTitle' },
        { origin },
      ),
      content: intl.formatMessage({ id: 'desktop.server.confirmContent' }),
      okText: intl.formatMessage({ id: 'desktop.server.save' }),
      cancelText: intl.formatMessage({ id: 'desktop.server.cancel' }),
      onOk: async () => {
        try {
          await bridge.settings.update({
            serverUrl: origin,
            webOrigin: origin,
          });
          message.success(
            intl.formatMessage({ id: 'desktop.server.switched' }),
          );
        } catch (error) {
          message.error(
            error instanceof Error
              ? error.message
              : intl.formatMessage({ id: 'desktop.server.saveFailed' }),
          );
        }
      },
    });
  };

  return (
    <Modal
      open={open}
      title={
        <span className="desktop-modal-title">
          <CloudServerOutlined />
          <span>{intl.formatMessage({ id: 'desktop.server.title' })}</span>
        </span>
      }
      okText={intl.formatMessage({ id: 'desktop.server.save' })}
      cancelText={intl.formatMessage({ id: 'desktop.server.cancel' })}
      okButtonProps={{ loading }}
      onOk={save}
      onCancel={onClose}
      destroyOnHidden
      width={520}
    >
      <Typography.Paragraph
        className="desktop-server-description"
        type="secondary"
      >
        {intl.formatMessage({ id: 'desktop.server.description' })}
      </Typography.Paragraph>

      <div>
        <span className="desktop-server-current-label">
          {intl.formatMessage({ id: 'desktop.server.current' })}
        </span>
        <div className="desktop-server-origin">
          <TagPill tone={SERVER_PRESET_TONES[presetIdOf(currentOrigin)]}>
            {intl.formatMessage({
              id: SERVER_PRESET_LABEL_KEYS[presetIdOf(currentOrigin)],
            })}
          </TagPill>
          <Typography.Text code>{currentOrigin || '-'}</Typography.Text>
          <Typography.Text type="secondary">
            {typeof boundConnectionId === 'number'
              ? intl.formatMessage(
                  { id: 'desktop.server.runtimeBound' },
                  { id: boundConnectionId },
                )
              : intl.formatMessage({ id: 'desktop.server.runtimeUnbound' })}
          </Typography.Text>
        </div>
      </div>

      <div className="desktop-server-presets">
        {SERVER_PRESETS.map((item) => (
          <Button
            key={item.id}
            size="small"
            type={preset === item.id ? 'primary' : 'default'}
            shape="round"
            onClick={() => {
              setServerUrl(item.url);
              setTestResult(null);
            }}
          >
            {intl.formatMessage({ id: SERVER_PRESET_LABEL_KEYS[item.id] })}
          </Button>
        ))}
      </div>

      <Input
        value={serverUrl}
        onChange={(event) => {
          setServerUrl(event.target.value);
          setTestResult(null);
        }}
        placeholder={intl.formatMessage({
          id: 'desktop.server.urlPlaceholder',
        })}
        prefix={<LinkOutlined />}
        onPressEnter={() => void test()}
      />

      <div className="desktop-server-test-row">
        <Button loading={testing} onClick={() => void test()}>
          {intl.formatMessage({ id: 'desktop.server.test' })}
        </Button>
        {testResult ? (
          <Typography.Text type={testResult.ok ? 'success' : 'danger'}>
            {testResult.text}
          </Typography.Text>
        ) : null}
      </div>

      {recent.length > 1 ? (
        <div className="desktop-server-recent">
          <Typography.Text type="secondary">
            {intl.formatMessage({ id: 'desktop.server.recent' })}
          </Typography.Text>
          <div className="desktop-server-recent-tags">
            {recent.map((item) => (
              <Tag
                key={item}
                className="desktop-server-recent-tag"
                color={item === currentOrigin ? 'green' : undefined}
                onClick={() => {
                  setServerUrl(item);
                  setTestResult(null);
                }}
              >
                {intl.formatMessage({
                  id: SERVER_PRESET_LABEL_KEYS[presetIdOf(item)],
                })}
                {presetIdOf(item) === 'custom' ? ` · ${item}` : ''}
              </Tag>
            ))}
          </div>
        </div>
      ) : null}

      {!loading && !currentOrigin ? (
        <Alert
          className="desktop-server-alert"
          type="warning"
          showIcon
          title={intl.formatMessage({ id: 'desktop.server.invalid' })}
        />
      ) : null}
    </Modal>
  );
}

export interface ServerSettingsEntryProps {
  className?: string;
  style?: CSSProperties;
}

/** Small entry point used by the login/register pages. */
export function ServerSettingsEntry({
  className,
  style,
}: ServerSettingsEntryProps) {
  const intl = useIntl();
  const [open, setOpen] = useState(false);
  if (!isDesktop() || !getDesktopBridge()) return null;
  return (
    <span className={className} style={style}>
      <Button type="link" size="small" onClick={() => setOpen(true)}>
        <CloudServerOutlined />
        {intl.formatMessage({ id: 'desktop.server.open' })}
      </Button>
      <ServerSettingsModal open={open} onClose={() => setOpen(false)} />
    </span>
  );
}
