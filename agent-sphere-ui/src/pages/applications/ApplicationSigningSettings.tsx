import { useIntl } from '@umijs/max';
import { Alert, App, Button, Form, Input, Modal, Spin, Switch } from 'antd';
import { useEffect, useState } from 'react';
import {
  type ApplicationSigning,
  type ApplicationSigningInput,
  signingApi,
} from '@/services/agentSphere/application';

import { localizeApiError } from '@/utils/errorMessage';

import { SigningCredentialInput } from './SigningCredentialInput';

const SIGNING_CREDENTIAL_BYTES = 32;

function randomSigningCredential() {
  const bytes = globalThis.crypto.getRandomValues(
    new Uint8Array(SIGNING_CREDENTIAL_BYTES),
  );
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

export function ApplicationSigningSettings({ appId }: { appId: number }) {
  const intl = useIntl();
  const { message } = App.useApp();
  const [form] = Form.useForm<ApplicationSigningInput>();
  const [open, setOpen] = useState(false);
  const [configuration, setConfiguration] = useState<ApplicationSigning>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const t = (key: string) =>
    intl.formatMessage({ id: `applications.signing.${key}` });

  useEffect(() => {
    if (!open) return;
    let current = true;
    signingApi.get(appId).then(
      (value) => {
        if (!current) return;
        form.setFieldsValue({ enabled: value.enabled });
        setConfiguration(value);
      },
      () => {
        if (current) setLoadFailed(true);
      },
    );
    return () => {
      current = false;
    };
  }, [appId, form, open]);

  const reset = () => {
    setConfiguration(undefined);
    setLoadFailed(false);
    form.resetFields();
  };
  const close = () => {
    if (saving) return;
    setOpen(false);
    reset();
  };

  const generateCredentials = () => {
    form.setFieldsValue({
      hmacSecret: randomSigningCredential(),
    });
  };

  const submit = async () => {
    if (!configuration) return;
    const values = await form.validateFields().catch(() => undefined);
    if (!values) return;
    const { enabled, hmacSecret } = values;
    setSaving(true);
    try {
      const saved = await signingApi.save(appId, {
        revision: configuration.revision,
        enabled,
        hmacSecret: hmacSecret || undefined,
      });
      setConfiguration(saved);
      form.setFieldsValue({ hmacSecret: '' });
      message.success(t('saved'));
    } catch (error) {
      const response = (
        error as { response?: { status?: number; data?: unknown } }
      )?.response;
      message.error(
        response?.status === 503
          ? t('saveUnavailable')
          : localizeApiError(response?.data, t('saveFailed')),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button onClick={() => setOpen(true)}>{t('title')}</Button>
      <Modal
        open={open}
        title={t('title')}
        width={620}
        onCancel={close}
        onOk={() => void submit()}
        okText={t('save')}
        cancelText={t('close')}
        confirmLoading={saving}
        okButtonProps={{ disabled: !configuration }}
      >
        <p>{t('description')}</p>
        <div style={{ marginTop: 16 }}>
          {loadFailed ? (
            <Alert type="error" showIcon message={t('loadFailed')} />
          ) : null}
          {!loadFailed && !configuration && open ? <Spin /> : null}
          <Form
            form={form}
            layout="vertical"
            hidden={!configuration}
            disabled={saving}
          >
            {configuration ? (
              <>
                <Form.Item label={t('serviceName')}>
                  <Input readOnly value={configuration.serviceName} />
                </Form.Item>
                {!configuration.encryptionAvailable ? (
                  <Alert
                    type="warning"
                    showIcon
                    message={t('encryptionUnavailable')}
                  />
                ) : null}
                <Form.Item
                  name="enabled"
                  label={t('enabled')}
                  valuePropName="checked"
                >
                  <Switch />
                </Form.Item>
                <Form.Item extra={t('generateCredentialsHint')}>
                  <Button
                    htmlType="button"
                    onClick={generateCredentials}
                    disabled={!configuration.encryptionAvailable}
                  >
                    {t('generateCredentials')}
                  </Button>
                </Form.Item>
                <Form.Item
                  name="hmacSecret"
                  label={t('hmacSecret')}
                  extra={t(
                    configuration.credentialsConfigured
                      ? 'configured'
                      : 'credentialsMissing',
                  )}
                >
                  <SigningCredentialInput
                    key={configuration.revision}
                    maxLength={512}
                    stored={configuration.credentialsConfigured}
                    canReveal={configuration.encryptionAvailable}
                    showLabel={t('showCredential')}
                    hideLabel={t('hideCredential')}
                    onReveal={async () => {
                      const { value } = await signingApi.reveal(
                        appId,
                        'HMAC',
                        configuration.revision,
                      );
                      return value;
                    }}
                    onError={() => message.error(t('revealFailed'))}
                  />
                </Form.Item>
              </>
            ) : null}
          </Form>
        </div>
      </Modal>
    </>
  );
}
