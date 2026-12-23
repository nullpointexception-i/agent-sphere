import { useIntl } from '@umijs/max';
import { App as AntApp, Form, Input, Modal } from 'antd';
import { useEffect } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';
import {
  MODELS_VIEW,
  type ModelsView,
  PROVIDER_FORM_LIMITS,
} from '../models.constants';
import {
  buildProviderPayload,
  type ModelProviderRecord,
  type ProviderFormValues,
} from '../modelsModel';

export interface ProviderFormModalProps {
  open: boolean;
  provider?: ModelProviderRecord | null;
  mode: ModelsView;
  scope: string;
  readOnly?: boolean;
  onCancel: () => void;
  onSuccess: () => void;
}

export function ProviderFormModal({
  open,
  provider,
  mode,
  scope,
  readOnly = false,
  onCancel,
  onSuccess,
}: ProviderFormModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [form] = Form.useForm();

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    form.setFieldsValue(
      provider
        ? {
            name: provider.name,
            baseUrl: provider.baseUrl,
            config: provider.config,
          }
        : {},
    );
  }, [form, open, provider]);

  const submit = async () => {
    if (readOnly) return;
    try {
      const values = (await form.validateFields()) as ProviderFormValues;
      if (provider) {
        await modelApi.updateProvider(
          provider.id,
          buildProviderPayload(values),
        );
        message.success(intl.formatMessage({ id: 'settings.updated' }));
      } else {
        await modelApi.createProvider(
          buildProviderPayload(values, scope),
          scope,
        );
        message.success(intl.formatMessage({ id: 'settings.created' }));
      }
      onSuccess();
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

  const scopeHintKey =
    mode === MODELS_VIEW.SHARED
      ? 'settingsModels.providerScopeHint.shared'
      : 'settingsModels.providerScopeHint.personal';

  return (
    <Modal
      className="c-end-form-modal provider-form-modal"
      open={open}
      title={intl.formatMessage({
        id: provider ? 'settings.editProvider' : 'settings.createProvider',
      })}
      onCancel={onCancel}
      onOk={() => void submit()}
      okButtonProps={{ disabled: readOnly }}
      destroyOnHidden
    >
      <div className="inline-actions models-modal-hint">
        <ResourceScopeBadge scope={scope} />
        <span className="faint">
          {intl.formatMessage({ id: scopeHintKey })}
        </span>
      </div>
      <Form form={form} layout="vertical" disabled={readOnly}>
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
          <Input maxLength={PROVIDER_FORM_LIMITS.NAME_MAX} />
        </Form.Item>
        <Form.Item
          name="baseUrl"
          label={intl.formatMessage({ id: 'settings.baseUrl' })}
          rules={[
            {
              required: true,
              message: intl.formatMessage({ id: 'settings.fieldRequired' }),
            },
          ]}
        >
          <Input
            maxLength={PROVIDER_FORM_LIMITS.BASE_URL_MAX}
            placeholder="https://api.example.com/v1"
          />
        </Form.Item>
        <Form.Item
          name="config"
          label={intl.formatMessage({ id: 'settings.config' })}
        >
          <Input.TextArea
            rows={3}
            maxLength={PROVIDER_FORM_LIMITS.CONFIG_MAX}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
