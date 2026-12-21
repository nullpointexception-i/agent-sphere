import { PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Form, Input, Modal, Select } from 'antd';
import { useEffect, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { QueryFeedback } from '@/features/tenant-admin/components/QueryFeedback';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { toErrorMessage } from '@/services/http';
import { EntityNameCell } from '../components/EntityNameCell';
import {
  ENTERPRISE_FILTER_WIDTH,
  MODAL_WIDTH_COMPACT,
  PLATFORM_ADMIN_QUERY_KEYS,
  PLATFORM_PAGE_SIZE,
  platformAdminQueryKey,
} from '../constants';
import type { Role, Tenant } from '../types';
import { formatDateTime } from '../utils';
import { RolePermissionsModal } from './RolePermissionsModal';

export function RolesSection() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [tenantFilter, setTenantFilter] = useState<number | undefined>(
    undefined,
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<Role | null>(null);
  const [permissionsTarget, setPermissionsTarget] = useState<Role | null>(null);
  const [form] = Form.useForm();

  const canCreate = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_CREATE);
  const canUpdate = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_UPDATE);
  const canDelete = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_DELETE);
  const canReadTenants = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_TENANT_READ,
  );

  const rolesQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.ROLES,
      page,
      tenantFilter,
    ),
    queryFn: () =>
      adminApi.rolesPage({
        page,
        size: PLATFORM_PAGE_SIZE,
        tenantId: tenantFilter,
      }),
  });
  const tenantsQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.TENANTS,
      'role-filter',
    ),
    queryFn: () => adminApi.tenantsList(),
    enabled: canReadTenants,
  });
  const roles = (rolesQuery.data?.records || []) as Role[];
  const total = rolesQuery.data?.total || 0;

  const invalidate = () => {
    void queryClient.invalidateQueries({
      queryKey: platformAdminQueryKey(tenantId),
    });
  };

  useEffect(() => {
    if (!editorOpen) return;
    form.resetFields();
    form.setFieldsValue(
      editing
        ? {
            name: editing.name,
            code: editing.code,
            tenantId: editing.tenantId ?? undefined,
            description: editing.description,
          }
        : {
            tenantId: undefined,
          },
    );
  }, [editing, editorOpen, form]);

  const submit = async () => {
    try {
      const values = await form.validateFields();
      if (editing) {
        await adminApi.updateRole(editing.id, {
          name: values.name.trim(),
          description: values.description?.trim() || '',
        });
        message.success(intl.formatMessage({ id: 'platformAdmin.updated' }));
      } else {
        await adminApi.createRole({
          name: values.name.trim(),
          code: values.code.trim(),
          tenantId: values.tenantId ?? null,
          description: values.description?.trim() || undefined,
        });
        message.success(intl.formatMessage({ id: 'platformAdmin.created' }));
      }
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

  const removeRole = (record: Role) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'platformAdmin.role.deleteTitle' }),
      content: intl.formatMessage(
        { id: 'platformAdmin.role.deleteDesc' },
        { name: record.name || record.code },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await adminApi.deleteRole(record.id);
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

  const tenantOptions = ((tenantsQuery.data || []) as Tenant[]).map(
    (tenant) => ({
      value: tenant.id,
      label: `${tenant.name} (${tenant.code})`,
    }),
  );

  return (
    <>
      <div className="platform-admin-toolbar">
        <div className="platform-admin-filters">
          {canReadTenants ? (
            <Select
              size="small"
              allowClear
              showSearch
              optionFilterProp="label"
              style={{ width: ENTERPRISE_FILTER_WIDTH }}
              value={tenantFilter}
              loading={tenantsQuery.isLoading}
              placeholder={intl.formatMessage({
                id: 'platformAdmin.role.tenantFilter',
              })}
              options={tenantOptions}
              onChange={(value) => {
                setTenantFilter(value);
                setPage(PAGINATION.DEFAULT_PAGE);
              }}
            />
          ) : null}
        </div>
        <div className="inline-actions">
          <span className="faint">
            {intl.formatMessage({ id: 'common.total' }, { total })}
          </span>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={rolesQuery.isFetching}
            onClick={() => void rolesQuery.refetch()}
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

      <QueryFeedback
        error={rolesQuery.error}
        onRetry={() => void rolesQuery.refetch()}
      >
        <div className="color-card">
          <DataTable
            rowKey="id"
            loading={rolesQuery.isLoading}
            dataSource={roles}
            locale={{ emptyText: intl.formatMessage({ id: 'common.empty' }) }}
            columns={[
              {
                title: intl.formatMessage({ id: 'common.name' }),
                dataIndex: 'name',
                render: (value: string, record: Role) => (
                  <EntityNameCell title={value} subtitle={record.code} />
                ),
              },
              {
                title: intl.formatMessage({ id: 'platformAdmin.role.tenant' }),
                dataIndex: 'tenantName',
                width: 180,
                render: (_: unknown, record: Role) =>
                  record.platformRole || record.tenantId == null ? (
                    <TagPill tone="purple">
                      {intl.formatMessage({
                        id: 'platformAdmin.role.platform',
                      })}
                    </TagPill>
                  ) : (
                    record.tenantName || '-'
                  ),
              },
              {
                title: intl.formatMessage({ id: 'common.description' }),
                dataIndex: 'description',
                render: (value?: string | null) => value || '-',
              },
              {
                title: intl.formatMessage({ id: 'platformAdmin.createdAt' }),
                dataIndex: 'createdAt',
                width: 170,
                render: (value?: string | null) => formatDateTime(value),
              },
              {
                title: intl.formatMessage({ id: 'common.actions' }),
                width: 260,
                render: (_: unknown, record: Role) => (
                  <div className="table-actions">
                    <Button
                      size="small"
                      onClick={() => setPermissionsTarget(record)}
                    >
                      {intl.formatMessage({
                        id: 'platformAdmin.role.permissionsAction',
                      })}
                    </Button>
                    {canUpdate ? (
                      <Button
                        size="small"
                        onClick={() => {
                          setEditing(record);
                          setEditorOpen(true);
                        }}
                      >
                        {intl.formatMessage({ id: 'common.edit' })}
                      </Button>
                    ) : null}
                    {canDelete ? (
                      <Button
                        size="small"
                        danger
                        onClick={() => removeRole(record)}
                      >
                        {intl.formatMessage({ id: 'common.delete' })}
                      </Button>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
          <BackendPagination
            page={page}
            pageSize={PLATFORM_PAGE_SIZE}
            total={total}
            onChange={(next) => setPage(next)}
          />
        </div>
      </QueryFeedback>

      <Modal
        open={editorOpen}
        title={intl.formatMessage({
          id: editing
            ? 'platformAdmin.role.editTitle'
            : 'platformAdmin.role.createTitle',
        })}
        onCancel={() => setEditorOpen(false)}
        onOk={() => void submit()}
        width={MODAL_WIDTH_COMPACT}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          <div className="form-grid two">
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
            <Form.Item
              name="code"
              label={intl.formatMessage({ id: 'platformAdmin.role.code' })}
              rules={[
                {
                  required: true,
                  message: intl.formatMessage({
                    id: 'platformAdmin.fieldRequired',
                  }),
                },
              ]}
            >
              <Input maxLength={64} disabled={Boolean(editing)} />
            </Form.Item>
          </div>
          {canReadTenants && !editing ? (
            <Form.Item
              name="tenantId"
              label={intl.formatMessage({ id: 'platformAdmin.role.tenant' })}
              extra={intl.formatMessage({
                id: 'platformAdmin.role.tenantHint',
              })}
            >
              <Select
                allowClear
                showSearch
                optionFilterProp="label"
                loading={tenantsQuery.isLoading}
                placeholder={intl.formatMessage({
                  id: 'platformAdmin.role.tenantPlaceholder',
                })}
                options={tenantOptions}
              />
            </Form.Item>
          ) : null}
          <Form.Item
            name="description"
            label={intl.formatMessage({ id: 'common.description' })}
          >
            <Input.TextArea rows={3} maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>

      <RolePermissionsModal
        role={permissionsTarget}
        onClose={() => setPermissionsTarget(null)}
      />
    </>
  );
}
