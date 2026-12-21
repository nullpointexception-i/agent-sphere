import { ReloadOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Form, Input, Modal, Tooltip } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { QueryFeedback } from '@/features/tenant-admin/components/QueryFeedback';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { toErrorMessage } from '@/services/http';
import {
  MODAL_WIDTH_COMPACT,
  PLATFORM_ADMIN_QUERY_KEYS,
  platformAdminQueryKey,
  SETTINGS_CONFIG_ACTION_WIDTH,
  SETTINGS_CONFIG_DESCRIPTION_WIDTH,
  SETTINGS_CONFIG_GROUP_WIDTH,
  SETTINGS_CONFIG_KEY_WIDTH,
  SETTINGS_CONFIG_SECRET_WIDTH,
  SETTINGS_CONFIG_VALUE_WIDTH,
  SETTINGS_TABLE_SCROLL_X,
  TEXT_AREA_ROWS,
} from '../constants';
import {
  findPlatformTemplateConfig,
  isPlatformTemplateKey,
} from '../model';
import type { SystemConfigItem } from '../types';

export function SettingsSection() {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [editing, setEditing] = useState<SystemConfigItem | null>(null);
  const [form] = Form.useForm();

  const canUpdate = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_SETTINGS_UPDATE,
  );

  const configsQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.SYSTEM_CONFIGS,
    ),
    queryFn: () => adminApi.systemConfigs(),
  });
  const configs = (configsQuery.data || []) as SystemConfigItem[];
  const templateConfig = useMemo(
    () => findPlatformTemplateConfig(configs),
    [configs],
  );

  useEffect(() => {
    if (!editing) return;
    form.resetFields();
    form.setFieldsValue({
      value: editing.secret ? '' : (editing.configValue ?? ''),
    });
  }, [editing, form]);

  const submit = async () => {
    if (!editing) return;
    try {
      const values = await form.validateFields();
      await adminApi.updateSystemConfig(editing.configKey, values.value);
      message.success(intl.formatMessage({ id: 'platformAdmin.saved' }));
      setEditing(null);
      void queryClient.invalidateQueries({
        queryKey: platformAdminQueryKey(
          tenantId,
          PLATFORM_ADMIN_QUERY_KEYS.SYSTEM_CONFIGS,
        ),
      });
    } catch (error) {
      if (error instanceof Error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'platformAdmin.saveFailed' }),
          ),
        );
      }
    }
  };

  return (
    <>
      <div className="color-card platform-template-card">
        <div className="section-title">
          <span>
            {intl.formatMessage({ id: 'platformAdmin.template.title' })}
          </span>
          {templateConfig && canUpdate ? (
            <Button
              size="small"
              type="primary"
              onClick={() => setEditing(templateConfig)}
            >
              {intl.formatMessage({ id: 'platformAdmin.template.editAction' })}
            </Button>
          ) : null}
        </div>
        <p className="platform-admin-section-desc">
          {intl.formatMessage({ id: 'platformAdmin.template.desc' })}
        </p>
        <div className="faint">
          {intl.formatMessage({ id: 'platformAdmin.template.scopeNote' })}
        </div>
        {templateConfig ? (
          <div className="platform-admin-table-code platform-template-key">
            {templateConfig.configKey}
          </div>
        ) : (
          <div className="faint">
            {intl.formatMessage({ id: 'platformAdmin.template.notConfigured' })}
          </div>
        )}
      </div>

      <div className="platform-admin-toolbar">
        <div className="faint">
          {intl.formatMessage(
            { id: 'common.total' },
            { total: configs.length },
          )}
        </div>
        <Button
          size="small"
          icon={<ReloadOutlined />}
          loading={configsQuery.isFetching}
          onClick={() => void configsQuery.refetch()}
        >
          {intl.formatMessage({ id: 'common.refresh' })}
        </Button>
      </div>

      <QueryFeedback
        error={configsQuery.error}
        onRetry={() => void configsQuery.refetch()}
      >
        <div className="color-card settings-card">
          <DataTable
            className="settings-table"
            rowKey="configKey"
            loading={configsQuery.isLoading}
            dataSource={configs}
            tableLayout="fixed"
            scroll={{ x: SETTINGS_TABLE_SCROLL_X }}
            locale={{ emptyText: intl.formatMessage({ id: 'common.empty' }) }}
            columns={[
              {
                title: intl.formatMessage({ id: 'platformAdmin.config.group' }),
                dataIndex: 'configGroup',
                width: SETTINGS_CONFIG_GROUP_WIDTH,
                render: (value?: string | null) => (
                  <TagPill tone="purple">{value || '-'}</TagPill>
                ),
              },
              {
                title: intl.formatMessage({ id: 'platformAdmin.config.key' }),
                dataIndex: 'configKey',
                width: SETTINGS_CONFIG_KEY_WIDTH,
                render: (value: string) => (
                  <Tooltip title={value}>
                    <span className="inline-actions">
                      <span className="platform-admin-table-code">
                        {value}
                      </span>
                      {isPlatformTemplateKey(value) ? (
                        <TagPill tone="purple">
                          {intl.formatMessage({
                            id: 'platformAdmin.template.badge',
                          })}
                        </TagPill>
                      ) : null}
                    </span>
                  </Tooltip>
                ),
              },
              {
                title: intl.formatMessage({ id: 'platformAdmin.config.value' }),
                dataIndex: 'configValue',
                width: SETTINGS_CONFIG_VALUE_WIDTH,
                render: (value: string | null | undefined) => {
                  const text = value || '-';
                  return (
                    <Tooltip title={text}>
                      <span className="platform-admin-table-code">{text}</span>
                    </Tooltip>
                  );
                },
              },
              {
                title: intl.formatMessage({
                  id: 'platformAdmin.config.secret',
                }),
                dataIndex: 'secret',
                width: SETTINGS_CONFIG_SECRET_WIDTH,
                render: (value?: boolean) => (
                  <TagPill tone={value ? 'purple' : 'default'}>
                    {intl.formatMessage({
                      id: value ? 'common.yes' : 'common.no',
                    })}
                  </TagPill>
                ),
              },
              {
                title: intl.formatMessage({ id: 'common.description' }),
                dataIndex: 'description',
                width: SETTINGS_CONFIG_DESCRIPTION_WIDTH,
                ellipsis: true,
                render: (value?: string | null) => value || '-',
              },
              ...(canUpdate
                ? [
                    {
                      title: intl.formatMessage({ id: 'common.actions' }),
                      width: SETTINGS_CONFIG_ACTION_WIDTH,
                      render: (_: unknown, record: SystemConfigItem) => (
                        <div className="table-actions">
                          <Button
                            size="small"
                            onClick={() => setEditing(record)}
                          >
                            {intl.formatMessage({ id: 'common.edit' })}
                          </Button>
                        </div>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </div>
      </QueryFeedback>

      <Modal
        open={Boolean(editing)}
        title={intl.formatMessage({ id: 'platformAdmin.config.editTitle' })}
        onCancel={() => setEditing(null)}
        onOk={() => void submit()}
        width={MODAL_WIDTH_COMPACT}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <Form.Item
            label={intl.formatMessage({ id: 'platformAdmin.config.key' })}
          >
            <span className="platform-admin-code">{editing?.configKey}</span>
          </Form.Item>
          <Form.Item
            name="value"
            label={intl.formatMessage({ id: 'platformAdmin.config.value' })}
            extra={
              editing?.secret
                ? intl.formatMessage({
                    id: 'platformAdmin.config.secretEditHint',
                  })
                : undefined
            }
            rules={[
              {
                required: true,
                message: intl.formatMessage({
                  id: 'platformAdmin.fieldRequired',
                }),
              },
            ]}
          >
            <Input.TextArea
              rows={TEXT_AREA_ROWS}
              className="platform-admin-mono"
              placeholder={intl.formatMessage({
                id: 'platformAdmin.config.valuePlaceholder',
              })}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
}
