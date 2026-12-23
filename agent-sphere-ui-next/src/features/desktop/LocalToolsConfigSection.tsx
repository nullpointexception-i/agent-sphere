import { useIntl } from '@umijs/max';
import { Alert, App as AntApp, Button, Form, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { toErrorMessage } from '@/services/http';
import type {
  DesktopBridge,
  DesktopBridgeSettings,
  DesktopLocalToolSecrets,
} from '@/utils/desktopBridge';
import {
  LocalToolsSettingsForm,
  type LocalToolInstalledApp,
} from './LocalToolsSettingsForm';
import {
  type LocalToolsFormValues,
  toLocalToolsFormValues,
  toLocalToolsPatch,
} from './localToolsSettingsModel';

export interface LocalToolsConfigSectionProps {
  bridge?: DesktopBridge;
  settings: DesktopBridgeSettings | null;
  loading: boolean;
  onSettingsUpdated: (next: DesktopBridgeSettings) => void;
  onOpenWorkspace: () => void | Promise<void>;
}

export function LocalToolsConfigSection({
  bridge,
  settings,
  loading,
  onSettingsUpdated,
  onOpenWorkspace,
}: LocalToolsConfigSectionProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [form] = Form.useForm<LocalToolsFormValues>();
  const [saving, setSaving] = useState(false);
  const [secrets, setSecrets] = useState<DesktopLocalToolSecrets | null>(null);
  const [keyValue, setKeyValue] = useState('');
  const [savingKey, setSavingKey] = useState(false);
  const [installedApps, setInstalledApps] = useState<LocalToolInstalledApp[]>(
    [],
  );
  const [appsLoading, setAppsLoading] = useState(false);

  useEffect(() => {
    if (!bridge) return;
    let active = true;
    void bridge.localTools
      .secrets()
      .then((next) => {
        if (active) setSecrets(next);
      })
      .catch(() => {
        if (active) setSecrets(null);
      });

    const listApplications = bridge.localTools.listApplications;
    if (listApplications) {
      setAppsLoading(true);
      void listApplications()
        .then((rows) => {
          if (active) setInstalledApps(Array.isArray(rows) ? rows : []);
        })
        .catch(() => {
          if (active) setInstalledApps([]);
        })
        .finally(() => {
          if (active) setAppsLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [bridge]);

  useEffect(() => {
    if (!bridge) return;
    form.setFieldsValue(toLocalToolsFormValues(settings));
  }, [bridge, settings, form]);

  if (!bridge) {
    return (
      <Alert
        type="info"
        showIcon
        title={intl.formatMessage({ id: 'desktop.status.noBridge' })}
      />
    );
  }

  const activeBridge = bridge;

  const saveKey = async (value: string | null) => {
    setSavingKey(true);
    try {
      const next = await activeBridge.localTools.setMinimaxApiKey(value);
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
      const next = await activeBridge.settings.update(
        toLocalToolsPatch(values),
      );
      onSettingsUpdated(next);
      message.success(
        intl.formatMessage({ id: 'desktop.localTools.saved' }),
      );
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
    try {
      const picked = await activeBridge.settings.pickDirectory();
      if (picked) form.setFieldValue('workspaceRoot', picked);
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
    <section className="local-devices-section">
      <div className="local-devices-section-head">
        <div>
          <h4 className="local-devices-section-title">
            {intl.formatMessage({ id: 'desktop.localTools.title' })}
          </h4>
          <p className="local-devices-section-desc">
            {intl.formatMessage({
              id: 'desktop.localDevices.tools.description',
            })}
          </p>
        </div>
      </div>

      <div className="local-devices-card">
        <Spin spinning={loading}>
          <Alert
            className="desktop-tools-alert"
            type="info"
            showIcon
            title={intl.formatMessage({
              id: 'desktop.localTools.localOnlyNote',
            })}
          />
          <LocalToolsSettingsForm
            form={form}
            installedApps={installedApps}
            appsLoading={appsLoading}
            secrets={secrets}
            keyValue={keyValue}
            savingKey={savingKey}
            onKeyValueChange={setKeyValue}
            onSaveKey={(value) => void saveKey(value)}
            onBrowseWorkspace={() => void browseWorkspace()}
            onOpenWorkspace={() => void onOpenWorkspace()}
          />
          <div className="local-devices-form-actions">
            <Button type="primary" loading={saving} onClick={() => void save()}>
              {intl.formatMessage({ id: 'desktop.localTools.save' })}
            </Button>
          </div>
        </Spin>
      </div>
    </section>
  );
}
