import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button, Select, type TableProps } from 'antd';
import { useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { TENANT_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import { useTenantId } from '@/hooks/useTenantId';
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
  type OrganizationItem,
  resolveLabelKey,
  resolveUserRoles,
  roleDisplayName,
  roleKey,
  roleSourceLabel,
} from '../tenantAdmin.models';

export function MembersSection() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const orgContext = useCurrentOrgContext();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [tenantFilter, setTenantFilter] = useState<number | undefined>(
    undefined,
  );
  const [assignTarget, setAssignTarget] = useState<AdminUser | null>(null);

  const canReadUsers = hasPermission(permissions, PERMISSIONS.ADMIN_USER_READ);
  const canAssignRoles = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_ROLE_ASSIGN,
  );
  const canFilterOrganization = hasPermission(permissions, [
    PERMISSIONS.ADMIN_ORGANIZATION_READ,
    PERMISSIONS.ADMIN_ENTERPRISE_READ,
  ]);

  const organizationsQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.ORGANIZATIONS(tenantId, 'member-filter'),
    queryFn: () =>
      adminApi.organizationsPage({
        page: PAGINATION.DEFAULT_PAGE,
        size: PAGINATION.SELECTOR_LIMIT,
        all: true,
        status: TENANT_STATUS.ACTIVE,
      }),
    enabled: canFilterOrganization,
  });
  const organizationOptions = useMemo(() => {
    const options: Array<{ value: number; label: string }> = [];
    if (orgContext.tenantId && orgContext.tenantName) {
      options.push({
        value: orgContext.tenantId,
        label: orgContext.tenantName,
      });
    }
    const records = (organizationsQuery.data?.records ||
      []) as OrganizationItem[];
    for (const item of records) {
      if (item.id === orgContext.tenantId) continue;
      options.push({
        value: item.id,
        label: item.path ? `${item.name} (${item.path})` : item.name,
      });
    }
    return options;
  }, [orgContext.tenantId, orgContext.tenantName, organizationsQuery.data]);

  const usersQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.USERS(tenantId, page, tenantFilter),
    queryFn: () =>
      adminApi.usersPage({
        page,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        tenantId: tenantFilter,
      }),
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
      {canFilterOrganization ? (
        <div className="tenant-admin-filters">
          <Select
            size="small"
            allowClear
            showSearch
            optionFilterProp="label"
            style={{ width: 280 }}
            value={tenantFilter}
            loading={organizationsQuery.isLoading}
            placeholder={intl.formatMessage({
              id: 'tenantAdmin.members.organizationFilter',
            })}
            options={organizationOptions}
            onChange={(value) => {
              setTenantFilter(value);
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          />
        </div>
      ) : null}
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
