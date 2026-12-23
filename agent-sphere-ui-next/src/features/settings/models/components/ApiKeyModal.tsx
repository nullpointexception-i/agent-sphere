import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Form, Input, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { COMMON_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';
import { API_KEY_FORM_LIMITS, MODAL_WIDTH } from '../models.constants';
import {
  apiKeysQueryKey,
  type ModelApiKeyRecord,
  type ModelProviderRecord,
  resolveModelPermissions,
} from '../modelsModel';

export interface ApiKeyModalProps {
  open: boolean;
  provider?: ModelProviderRecord | null;
  scope: string;
  readOnly?: boolean;
  onClose: () => void;
  onMutated: () => void;
}

export function ApiKeyModal({
  open,
  provider,
  scope,
  readOnly = false,
  onClose,
  onMutated,
}: ApiKeyModalProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [form] = Form.useForm();
  const [activeKeyId, setActiveKeyId] = useState<number | null>(
    provider?.apiKeyId ?? null,
  );
  const perms = resolveModelPermissions(permissions, scope, readOnly);

  useEffect(() => {
    if (!open) return;
    setActiveKeyId(provider?.apiKeyId ?? null);
    form.resetFields();
  }, [form, open, provider?.apiKeyId, provider?.id]);

  const keysQuery = useQuery({
    queryKey: apiKeysQueryKey(tenantId, scope, provider?.id),
    queryFn: ({ signal }) =>
      modelApi.apiKeys(provider?.id as number, undefined, { signal }),
    enabled: open && Boolean(provider?.id),
  });

  const keys = (keysQuery.data || []) as ModelApiKeyRecord[];

  const invalidateKeys = () => {
    if (provider?.id) {
      void queryClient.invalidateQueries({
        queryKey: apiKeysQueryKey(tenantId, scope, provider.id),
      });
    }
    onMutated();
  };

  const submitApiKey = async () => {
    if (!provider || readOnly) return;
    try {
      const values = await form.validateFields();
      await modelApi.createApiKey({
        providerId: provider.id,
        alias: values.alias || undefined,
        keyValue: values.keyValue,
      });
      form.resetFields();
      message.success(intl.formatMessage({ id: 'settings.apiKeyCreated' }));
      invalidateKeys();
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

  const toggleActiveKey = async (record: ModelApiKeyRecord) => {
    if (!provider) return;
    try {
      const nextKeyId = activeKeyId === record.id ? null : record.id;
      await modelApi.setActiveKey(provider.id, nextKeyId);
      message.success(intl.formatMessage({ id: 'settings.saved' }));
      setActiveKeyId(nextKeyId);
      invalidateKeys();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.saveFailed' }),
        ),
      );
    }
  };

  const removeApiKey = async (record: ModelApiKeyRecord) => {
    try {
      await modelApi.deleteApiKey(record.id);
      message.success(intl.formatMessage({ id: 'settings.deleted' }));
      if (activeKeyId === record.id) setActiveKeyId(null);
      invalidateKeys();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'settings.deleteFailed' }),
        ),
      );
    }
  };

  const columns = [
    {
      title: intl.formatMessage({ id: 'settings.apiKeyAlias' }),
      dataIndex: 'alias',
      render: (value: string) => value || '-',
    },
    {
      title: intl.formatMessage({ id: 'common.status' }),
      dataIndex: 'status',
      width: 130,
      render: (value: string, record: ModelApiKeyRecord) => (
        <div className="inline-actions">
          <TagPill tone={value === COMMON_STATUS.ACTIVE ? 'green' : 'default'}>
            {intl.formatMessage({
              id: `status.value.${value || COMMON_STATUS.UNKNOWN}`,
            })}
          </TagPill>
          {activeKeyId === record.id ? (
            <TagPill tone="blue">
              {intl.formatMessage({ id: 'settings.activeKey' })}
            </TagPill>
          ) : null}
        </div>
      ),
    },
    ...(perms.canSetActiveApiKey || perms.canDeleteApiKey
      ? [
          {
            title: intl.formatMessage({ id: 'common.actions' }),
            width: 210,
            render: (_: unknown, record: ModelApiKeyRecord) => (
              <div className="table-actions">
                {perms.canSetActiveApiKey ? (
                  <Button
                    size="small"
                    onClick={() => void toggleActiveKey(record)}
                  >
                    {intl.formatMessage({
                      id:
                        activeKeyId === record.id
                          ? 'settings.clearActiveKey'
                          : 'settings.useKey',
                    })}
                  </Button>
                ) : null}
                {perms.canDeleteApiKey ? (
                  <Button
                    size="small"
                    danger
                    onClick={() => void removeApiKey(record)}
                  >
                    {intl.formatMessage({ id: 'common.delete' })}
                  </Button>
                ) : null}
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <Modal
      className="c-end-form-modal api-key-modal"
      open={open}
      title={`${provider?.name || ''} · ${intl.formatMessage({ id: 'settings.apiKeys' })}`}
      onCancel={onClose}
      footer={null}
      width={MODAL_WIDTH.API_KEY}
      destroyOnHidden
    >
      {!readOnly && perms.canCreateApiKey ? (
        <>
          <Form
            form={form}
            layout="vertical"
            onFinish={() => void submitApiKey()}
          >
            <div className="form-grid two">
              <Form.Item
                name="alias"
                label={intl.formatMessage({ id: 'settings.apiKeyAlias' })}
              >
                <Input maxLength={API_KEY_FORM_LIMITS.ALIAS_MAX} />
              </Form.Item>
              <Form.Item
                name="keyValue"
                label={intl.formatMessage({ id: 'settings.apiKeyValue' })}
                rules={[
                  {
                    required: true,
                    message: intl.formatMessage({
                      id: 'settings.fieldRequired',
                    }),
                  },
                ]}
              >
                <Input.Password maxLength={API_KEY_FORM_LIMITS.KEY_VALUE_MAX} />
              </Form.Item>
            </div>
            <Button type="primary" htmlType="submit" size="small">
              {intl.formatMessage({ id: 'settings.addApiKey' })}
            </Button>
          </Form>
          <div className="models-modal-hint" />
        </>
      ) : null}
      <DataTable
        rowKey="id"
        size="small"
        loading={keysQuery.isLoading}
        dataSource={keys}
        locale={{
          emptyText: intl.formatMessage({ id: 'settings.apiKeysEmpty' }),
        }}
        columns={columns}
      />
    </Modal>
  );
}
