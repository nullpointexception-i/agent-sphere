import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button, type TableProps } from 'antd';
import { useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { adminApi } from '@/services/agentSphere/api';
import { AssignRolesModal } from '../components/AssignRolesModal';
import { QueryFeedback } from '../components/QueryFeedback';
import {
  TENANT_ADMIN_QUERY_KEYS,
  USER_STATUS,
  USER_STATUS_LABEL_KEYS,
  USER_STATUS_UNKNOWN_KEY,
} from '../tenantAdmin.constants';
import {
  type AdminUser,
  EMPTY_VALUE,
  resolveLabelKey,
  resolveUserRoles,
  roleDisplayName,
  roleKey,
  roleSourceLabel,
} from '../tenantAdmin.models';

export function MembersSection() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [assignTarget, setAssignTarget] = useState<AdminUser | null>(null);

  const canReadUsers = hasPermission(permissions, PERMISSIONS.ADMIN_USER_READ);
  const canAssignRoles = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_ROLE_ASSIGN,
  );

  const usersQuery = useQuery({
    queryKey: [...TENANT_ADMIN_QUERY_KEYS.USERS, page],
    queryFn: () =>
      adminApi.usersPage({ page, size: PAGINATION.COMPACT_PAGE_SIZE }),
    enabled: canReadUsers,
  });

  const rows = (usersQuery.data?.records || []) as AdminUser[];
  const total = usersQuery.data?.total || 0;

  const columns = useMemo<TableProps<AdminUser>['columns']>(() => {
    const platformLabel = intl.formatMessage({
      id: 'tenantAdmin.members.rolePlatform',
    });
    const baseColumns: TableProps<AdminUser>['columns'] = [
      {
        title: intl.formatMessage({ id: 'tenantAdmin.members.username' }),
        dataIndex: 'username',
        render: (value: string, record: AdminUser) => (
          <div>
            <strong>{value || EMPTY_VALUE}</strong>
            {record.email ? (
              <div className="faint cell-sub">{record.email}</div>
            ) : null}
          </div>
        ),
      },
      {
        title: intl.formatMessage({ id: 'tenantAdmin.members.displayName' }),
        dataIndex: 'displayName',
        render: (value: string) => value || EMPTY_VALUE,
      },
      {
        title: intl.formatMessage({ id: 'tenantAdmin.members.roles' }),
        dataIndex: 'roles',
        render: (_: unknown, record: AdminUser) => {
          const roles = resolveUserRoles(record);
          if (!roles.length) return EMPTY_VALUE;
          return (
            <div className="inline-actions">
              {roles.map((role, index) => {
                const source = roleSourceLabel(role, platformLabel);
                const label = roleDisplayName(role);
                return (
                  <TagPill
                    key={roleKey(role, index)}
                    tone={role.platformRole ? 'purple' : 'blue'}
                  >
                    {source ? `${label} · ${source}` : label}
                  </TagPill>
                );
              })}
            </div>
          );
        },
      },
      {
        title: intl.formatMessage({ id: 'tenantAdmin.members.status' }),
        dataIndex: 'status',
        width: 110,
        render: (value: string) => (
          <TagPill tone={value === USER_STATUS.ACTIVE ? 'green' : 'default'}>
            {intl.formatMessage({
              id: resolveLabelKey(
                USER_STATUS_LABEL_KEYS,
                USER_STATUS_UNKNOWN_KEY,
                value,
              ),
            })}
          </TagPill>
        ),
      },
    ];
    if (!canAssignRoles) return baseColumns;
    return [
      ...baseColumns,
      {
        title: intl.formatMessage({ id: 'tenantAdmin.members.actions' }),
        width: 140,
        render: (_: unknown, record: AdminUser) => (
          <div className="table-actions">
            <Button size="small" onClick={() => setAssignTarget(record)}>
              {intl.formatMessage({ id: 'tenantAdmin.action.assignRoles' })}
            </Button>
          </div>
        ),
      },
    ];
  }, [canAssignRoles, intl]);

  return (
    <>
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'tenantAdmin.nav.members' })}</span>
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({ id: 'tenantAdmin.members.description' })}
      </p>
      <QueryFeedback
        loading={usersQuery.isLoading}
        error={usersQuery.error}
        onRetry={() => void usersQuery.refetch()}
      >
        <div className="color-card">
          <DataTable<AdminUser>
            rowKey="id"
            dataSource={rows}
            columns={columns}
            locale={{
              emptyText: intl.formatMessage({
                id: 'tenantAdmin.members.empty',
              }),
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
      <AssignRolesModal
        open={Boolean(assignTarget)}
        user={assignTarget}
        onClose={() => setAssignTarget(null)}
      />
    </>
  );
}
