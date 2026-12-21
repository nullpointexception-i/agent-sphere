import { ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { PAGINATION } from '@/constants/pagination';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { EntityNameCell } from '../components/EntityNameCell';
import { StatusTag } from '../components/StatusTag';
import {
  PLATFORM_ADMIN_QUERY_KEYS,
  PLATFORM_PAGE_SIZE,
  platformAdminQueryKey,
} from '../constants';
import type { AdminUser } from '../types';
import { formatDateTime, formatText } from '../utils';
import { UserAccessModal } from './UserAccessModal';

function describeRoles(record: AdminUser): string {
  const details = record.roleDetails || [];
  if (details.length) {
    return details
      .map((role) => {
        const roleName = role.name || role.code || '';
        return role.tenantName ? `${roleName} (${role.tenantName})` : roleName;
      })
      .filter(Boolean)
      .join(', ');
  }
  return (record.roles || []).join(', ');
}

export function UsersSection() {
  const intl = useIntl();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [accessUser, setAccessUser] = useState<AdminUser | null>(null);

  const usersQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.USERS,
      page,
    ),
    queryFn: () => adminApi.usersPage({ page, size: PLATFORM_PAGE_SIZE }),
  });
  const users = (usersQuery.data?.records || []) as AdminUser[];
  const total = usersQuery.data?.total || 0;

  return (
    <>
      <div className="platform-admin-toolbar">
        <div className="faint">
          {intl.formatMessage({ id: 'common.total' }, { total })}
        </div>
        <Button
          size="small"
          icon={<ReloadOutlined />}
          loading={usersQuery.isFetching}
          onClick={() => void usersQuery.refetch()}
        >
          {intl.formatMessage({ id: 'common.refresh' })}
        </Button>
      </div>

      <div className="color-card">
        <DataTable
          rowKey="id"
          loading={usersQuery.isLoading}
          dataSource={users}
          locale={{ emptyText: intl.formatMessage({ id: 'common.empty' }) }}
          columns={[
            {
              title: intl.formatMessage({ id: 'platformAdmin.user.username' }),
              dataIndex: 'username',
              render: (_: unknown, record: AdminUser) => (
                <EntityNameCell
                  title={record.displayName || record.username}
                  subtitle={[record.username, record.email]
                    .filter(Boolean)
                    .join(' · ')}
                />
              ),
            },
            {
              title: intl.formatMessage({ id: 'common.status' }),
              dataIndex: 'status',
              width: 110,
              render: (value?: string | null) => <StatusTag status={value} />,
            },
            {
              title: intl.formatMessage({
                id: 'platformAdmin.user.rolesColumn',
              }),
              dataIndex: 'roles',
              render: (_: unknown, record: AdminUser) =>
                formatText(describeRoles(record)),
            },
            {
              title: intl.formatMessage({
                id: 'platformAdmin.user.currentTenant',
              }),
              dataIndex: 'currentTenantName',
              width: 170,
              render: (_: unknown, record: AdminUser) =>
                record.currentTenantName || formatText(record.currentTenantId),
            },
            {
              title: intl.formatMessage({ id: 'platformAdmin.user.lastLogin' }),
              dataIndex: 'lastLoginAt',
              width: 170,
              render: (value?: string | null) => formatDateTime(value),
            },
            {
              title: intl.formatMessage({ id: 'common.actions' }),
              width: 160,
              render: (_: unknown, record: AdminUser) => (
                <div className="table-actions">
                  <Button size="small" onClick={() => setAccessUser(record)}>
                    {intl.formatMessage({
                      id: 'platformAdmin.user.accessAction',
                    })}
                  </Button>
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

      <UserAccessModal user={accessUser} onClose={() => setAccessUser(null)} />
    </>
  );
}
