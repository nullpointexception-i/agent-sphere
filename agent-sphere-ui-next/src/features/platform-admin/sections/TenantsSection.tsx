import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
} from 'antd';
import { useEffect, useState } from 'react';
import { DataTable } from '@/components/ui/DataTable';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { TENANT_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { adminApi } from '@/services/agentSphere/admin';
import { toErrorMessage } from '@/services/http';
import { EntityNameCell } from '../components/EntityNameCell';
import { StatusTag } from '../components/StatusTag';
import {
  DEFAULT_SORT_ORDER,
  MODAL_WIDTH_COMPACT,
  PLATFORM_ADMIN_QUERY_KEYS,
  PLATFORM_ADMIN_QUERY_ROOT,
} from '../constants';
import type { Tenant } from '../types';
import { formatText } from '../utils';

const TENANT_STATUS_OPTIONS = [TENANT_STATUS.ACTIVE, TENANT_STATUS.DISABLED];

export function TenantsSection() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Tenant | null>(null);
  const [form] = Form.useForm();

  const canCreate = hasPermission(permissions, PERMISSIONS.ADMIN_TENANT_CREATE);
  const canUpdate = hasPermission(permissions, PERMISSIONS.ADMIN_TENANT_UPDATE);
  const canDelete = hasPermission(permissions, PERMISSIONS.ADMIN_TENANT_DELETE);

  const tenantsQuery = useQuery({
    queryKey: [PLATFORM_ADMIN_QUERY_ROOT, PLATFORM_ADMIN_QUERY_KEYS.TENANTS],
    queryFn: () => adminApi.tenantsList(),
  });
  const tenants = (tenantsQuery.data || []) as Tenant[];

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: [PLATFORM_ADMIN_QUERY_ROOT, PLATFORM_ADMIN_QUERY_KEYS.TENANTS],
    });
  };

  useEffect(() => {
    if (!editorOpen) return;
    form.resetFields();
    if (editing) {
      form.setFieldsValue({
        code: editing.code,
        name: editing.name,
        pid: editing.pid ?? undefined,
        sortOrder: editing.sortOrder ?? DEFAULT_SORT_ORDER,
        status: editing.status || TENANT_STATUS.ACTIVE,
        remark: editing.remark,
      });
    } else {
      form.setFieldsValue({
        sortOrder: DEFAULT_SORT_ORDER,
        status: TENANT_STATUS.ACTIVE,
      });
    }
  }, [editing, editorOpen, form]);

  const submit = async () => {
    try {
      const values = await form.validateFields();
      const payload = {
        code: values.code.trim(),
        name: values.name.trim(),
        pid: values.pid ?? null,
        sortOrder: values.sortOrder ?? DEFAULT_SORT_ORDER,
        status: values.status || TENANT_STATUS.ACTIVE,
        remark: values.remark?.trim() || null,
      };
      if (editing) await adminApi.updateTenant(editing.id, payload);
      else await adminApi.createTenant(payload);
      message.success(
        intl.formatMessage({
          id: editing ? 'platformAdmin.updated' : 'platformAdmin.created',
        }),
      );
      setEditorOpen(false);
      invalidate();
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

  const toggleStatus = async (record: Tenant) => {
    try {
      const next =
        record.status === TENANT_STATUS.ACTIVE
          ? TENANT_STATUS.DISABLED
          : TENANT_STATUS.ACTIVE;
      await adminApi.setTenantStatus(record.id, next);
      message.success(intl.formatMessage({ id: 'platformAdmin.saved' }));
      invalidate();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'platformAdmin.actionFailed' }),
        ),
      );
    }
  };

  const removeTenant = (record: Tenant) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'platformAdmin.tenant.deleteTitle' }),
      content: intl.formatMessage(
        { id: 'platformAdmin.tenant.deleteDesc' },
        { name: record.name },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await adminApi.deleteTenant(record.id);
          message.success(intl.formatMessage({ id: 'platformAdmin.deleted' }));
          invalidate();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'platformAdmin.deleteFailed' }),
            ),
          );
        }
      },
    });
  };

  const parentOptions = tenants
    .filter((tenant) => !editing || tenant.id !== editing.id)
    .map((tenant) => ({
      value: tenant.id,
      label: `${tenant.name} (${tenant.code})`,
      disabled: tenant.status === TENANT_STATUS.DISABLED,
    }));

  return (
    <>
      <div className="platform-admin-toolbar">
        <div className="faint">
          {intl.formatMessage(
            { id: 'common.total' },
            { total: tenants.length },
          )}
        </div>
        <div className="inline-actions">
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={tenantsQuery.isFetching}
            onClick={() => void tenantsQuery.refetch()}
          >
            {intl.formatMessage({ id: 'common.refresh' })}
          </Button>
          {canCreate ? (
            <Button
              size="small"
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditing(null);
                setEditorOpen(true);
              }}
            >
              {intl.formatMessage({ id: 'common.create' })}
            </Button>
          ) : null}
        </div>
      </div>

      {canUpdate || canDelete ? (
        <div className="hint-banner">
          {intl.formatMessage({ id: 'platformAdmin.tenant.restrictionHint' })}
        </div>
      ) : null}

      <div className="color-card">
        <DataTable
          rowKey="id"
          loading={tenantsQuery.isLoading}
          dataSource={tenants}
          locale={{ emptyText: intl.formatMessage({ id: 'common.empty' }) }}
          columns={[
            {
              title: intl.formatMessage({ id: 'common.name' }),
              dataIndex: 'name',
              render: (value: string, record: Tenant) => (
                <EntityNameCell title={value} subtitle={record.code} />
              ),
            },
            {
              title: intl.formatMessage({ id: 'platformAdmin.tenant.parent' }),
              dataIndex: 'parentName',
              width: 180,
              render: (value?: string | null) => formatText(value),
            },
            {
              title: intl.formatMessage({ id: 'platformAdmin.sortOrder' }),
              dataIndex: 'sortOrder',
              width: 90,
              render: (value?: number | null) => formatText(value),
            },
            {
              title: intl.formatMessage({ id: 'common.status' }),
              dataIndex: 'status',
              width: 110,
              render: (value?: string | null) => <StatusTag status={value} />,
            },
            {
              title: intl.formatMessage({ id: 'platformAdmin.remark' }),
              dataIndex: 'remark',
              render: (value?: string | null) => value || '-',
            },
            ...(canUpdate || canDelete
              ? [
                  {
                    title: intl.formatMessage({ id: 'common.actions' }),
                    width: 230,
                    render: (_: unknown, record: Tenant) => (
                      <div className="table-actions">
                        {canUpdate ? (
                          <>
                            <Button
                              size="small"
                              onClick={() => {
                                setEditing(record);
                                setEditorOpen(true);
                              }}
                            >
                              {intl.formatMessage({ id: 'common.edit' })}
                            </Button>
                            <Button
                              size="small"
                              onClick={() => void toggleStatus(record)}
                            >
                              {intl.formatMessage({
                                id:
                                  record.status === TENANT_STATUS.ACTIVE
                                    ? 'platformAdmin.disable'
                                    : 'platformAdmin.enable',
                              })}
                            </Button>
                          </>
                        ) : null}
                        {canDelete ? (
                          <Button
                            size="small"
                            danger
                            onClick={() => removeTenant(record)}
                          >
                            {intl.formatMessage({ id: 'common.delete' })}
                          </Button>
                        ) : null}
                      </div>
                    ),
                  },
                ]
              : []),
          ]}
        />
      </div>

      <Modal
        open={editorOpen}
        title={intl.formatMessage({
          id: editing
            ? 'platformAdmin.tenant.editTitle'
            : 'platformAdmin.tenant.createTitle',
        })}
        onCancel={() => setEditorOpen(false)}
        onOk={() => void submit()}
        width={MODAL_WIDTH_COMPACT}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <div className="form-grid two">
            <Form.Item
              name="code"
              label={intl.formatMessage({ id: 'platformAdmin.code' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'platformAdmin.fieldRequired',
                  }),
                },
              ]}
            >
              <Input maxLength={64} />
            </Form.Item>
            <Form.Item
              name="name"
              label={intl.formatMessage({ id: 'common.name' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'platformAdmin.fieldRequired',
                  }),
                },
              ]}
            >
              <Input maxLength={128} />
            </Form.Item>
          </div>
          <div className="form-grid two">
            <Form.Item
              name="pid"
              label={intl.formatMessage({ id: 'platformAdmin.tenant.parent' })}
              rules={
                editing
                  ? []
                  : [
                      {
                        required: true,
                        message: intl.formatMessage({
                          id: 'platformAdmin.fieldRequired',
                        }),
                      },
                    ]
              }
            >
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder={intl.formatMessage({
                  id: 'platformAdmin.tenant.parentPlaceholder',
                })}
                options={parentOptions}
              />
            </Form.Item>
            <Form.Item
              name="sortOrder"
              label={intl.formatMessage({ id: 'platformAdmin.sortOrder' })}
            >
              <InputNumber min={0} style={{ width: '100%' }} />
            </Form.Item>
          </div>
          <div className="form-grid two">
            <Form.Item
              name="status"
              label={intl.formatMessage({ id: 'common.status' })}
            >
              <Select
                options={TENANT_STATUS_OPTIONS.map((item) => ({
                  value: item,
                  label: intl.formatMessage({
                    id:
                      item === TENANT_STATUS.ACTIVE
                        ? 'platformAdmin.status.active'
                        : 'platformAdmin.status.disabled',
                  }),
                }))}
              />
            </Form.Item>
            <Form.Item
              name="remark"
              label={intl.formatMessage({ id: 'platformAdmin.remark' })}
            >
              <Input maxLength={500} />
            </Form.Item>
          </div>
        </Form>
      </Modal>
    </>
  );
}
