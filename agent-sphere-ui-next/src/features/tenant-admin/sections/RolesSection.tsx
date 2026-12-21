import { PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, type TableProps } from 'antd';
import { useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/api';
import { toErrorMessage } from '@/services/http';
import { QueryFeedback } from '../components/QueryFeedback';
import { RoleEditorModal } from '../components/RoleEditorModal';
import { RolePermissionsModal } from '../components/RolePermissionsModal';
import { TENANT_ADMIN_QUERY_KEYS } from '../tenantAdmin.constants';
import {
  type AdminRole,
  EMPTY_VALUE,
  roleDisplayName,
} from '../tenantAdmin.models';

export function RolesSection() {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorRole, setEditorRole] = useState<AdminRole | null>(null);
  const [permissionsRole, setPermissionsRole] = useState<AdminRole | null>(
    null,
  );

  const canReadRoles = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_READ);
  const canCreate = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_CREATE);
  const canUpdate = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_UPDATE);
  const canDelete = hasPermission(permissions, PERMISSIONS.ADMIN_ROLE_DELETE);
  const canAssignPermissions = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_ROLE_ASSIGN,
  );

  const rolesQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.ROLES(tenantId, page),
    queryFn: () =>
      adminApi.rolesPage({ page, size: PAGINATION.COMPACT_PAGE_SIZE }),
    enabled: canReadRoles,
  });

  const rows = (rolesQuery.data?.records || []) as AdminRole[];
  const total = rolesQuery.data?.total || 0;

  const openEditor = (role: AdminRole | null) => {
    setEditorRole(role);
    setEditorOpen(true);
  };

  const invalidateRoles = () => {
    void queryClient.invalidateQueries({
      queryKey: TENANT_ADMIN_QUERY_KEYS.ROLES(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: TENANT_ADMIN_QUERY_KEYS.ROLES_ALL(tenantId),
    });
    void queryClient.invalidateQueries({
      queryKey: TENANT_ADMIN_QUERY_KEYS.OVERVIEW(tenantId),
    });
  };

  const removeRole = (role: AdminRole) => {
    modal.confirm({
      title: intl.formatMessage({ id: 'tenantAdmin.roles.deleteTitle' }),
      content: intl.formatMessage(
        { id: 'tenantAdmin.roles.deleteConfirm' },
        { name: roleDisplayName(role) },
      ),
      okButtonProps: { danger: true },
      okText: intl.formatMessage({ id: 'tenantAdmin.action.delete' }),
      cancelText: intl.formatMessage({ id: 'tenantAdmin.action.cancel' }),
      onOk: async () => {
        try {
          await adminApi.deleteRole(role.id);
          message.success(
            intl.formatMessage({ id: 'tenantAdmin.roles.deleted' }),
          );
          invalidateRoles();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'tenantAdmin.state.actionFailed' }),
            ),
          );
        }
      },
    });
  };

  const columns = useMemo<TableProps<AdminRole>['columns']>(() => {
    const platformLabel = intl.formatMessage({
      id: 'tenantAdmin.roles.platform',
    });
    const baseColumns: TableProps<AdminRole>['columns'] = [
      {
        title: intl.formatMessage({ id: 'tenantAdmin.roles.columnName' }),
        dataIndex: 'name',
        render: (value: string, record: AdminRole) => (
          <div>
            <strong>{value || record.code || EMPTY_VALUE}</strong>
            {record.description ? (
              <div className="faint cell-sub">{record.description}</div>
            ) : null}
          </div>
        ),
      },
      {
        title: intl.formatMessage({ id: 'tenantAdmin.roles.columnCode' }),
        dataIndex: 'code',
        width: 160,
        render: (value: string) => value || EMPTY_VALUE,
      },
      {
        title: intl.formatMessage({ id: 'tenantAdmin.roles.columnScope' }),
        dataIndex: 'tenantName',
        width: 140,
        render: (_: unknown, record: AdminRole) =>
          record.platformRole || record.tenantId == null ? (
            <TagPill tone="purple">{platformLabel}</TagPill>
          ) : (
            <TagPill>{record.tenantName || `#${record.tenantId}`}</TagPill>
          ),
      },
      {
        title: intl.formatMessage({
          id: 'tenantAdmin.roles.columnDescription',
        }),
        dataIndex: 'description',
        render: (value: string) => value || EMPTY_VALUE,
      },
    ];
    if (!canAssignPermissions && !canUpdate && !canDelete) return baseColumns;
    return [
      ...baseColumns,
      {
        title: intl.formatMessage({ id: 'tenantAdmin.members.actions' }),
        width: 240,
        render: (_: unknown, record: AdminRole) => (
          <div className="table-actions">
            {canAssignPermissions ? (
              <Button size="small" onClick={() => setPermissionsRole(record)}>
                {intl.formatMessage({
                  id: 'tenantAdmin.action.assignPermissions',
                })}
              </Button>
            ) : null}
            {canUpdate ? (
              <Button size="small" onClick={() => openEditor(record)}>
                {intl.formatMessage({ id: 'tenantAdmin.action.edit' })}
              </Button>
            ) : null}
            {canDelete ? (
              <Button size="small" danger onClick={() => removeRole(record)}>
                {intl.formatMessage({ id: 'tenantAdmin.action.delete' })}
              </Button>
            ) : null}
          </div>
        ),
      },
    ];
  }, [canAssignPermissions, canDelete, canUpdate, intl]);

  return (
    <>
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'tenantAdmin.nav.roles' })}</span>
        {canCreate ? (
          <Button
            size="small"
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => openEditor(null)}
          >
            {intl.formatMessage({ id: 'tenantAdmin.action.newRole' })}
          </Button>
        ) : null}
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({ id: 'tenantAdmin.roles.sectionDescription' })}
      </p>
      <QueryFeedback
        loading={rolesQuery.isLoading}
        error={rolesQuery.error}
        onRetry={() => void rolesQuery.refetch()}
      >
        <div className="color-card">
          <DataTable<AdminRole>
            rowKey="id"
            dataSource={rows}
            columns={columns}
            locale={{
              emptyText: intl.formatMessage({ id: 'tenantAdmin.roles.empty' }),
            }}
          />
          <BackendPagination
            page={page}
            pageSize={PAGINATION.COMPACT_PAGE_SIZE}
            total={total}
            onChange={(next) => setPage(next)}
          />
        </div>
      </QueryFeedback>
      <RoleEditorModal
        open={editorOpen}
        role={editorRole}
        onClose={() => setEditorOpen(false)}
      />
      <RolePermissionsModal
        role={permissionsRole}
        onClose={() => setPermissionsRole(null)}
      />
    </>
  );
}
