import { ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { useTenantId } from '@/hooks/useTenantId';
import { adminApi } from '@/services/agentSphere/admin';
import { EntityNameCell } from '../components/EntityNameCell';
import {
  PLATFORM_ADMIN_QUERY_KEYS,
  PLATFORM_PAGE_SIZE,
  platformAdminQueryKey,
} from '../constants';
import type { PermissionNode } from '../types';
import { formatDateTime, formatText } from '../utils';

export function PermissionsSection() {
  const intl = useIntl();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);

  const permissionsQuery = useQuery({
    queryKey: platformAdminQueryKey(
      tenantId,
      PLATFORM_ADMIN_QUERY_KEYS.PERMISSIONS,
      page,
    ),
    queryFn: () => adminApi.permissionsPage({ page, size: PLATFORM_PAGE_SIZE }),
  });
  const permissions = (permissionsQuery.data?.records ||
    []) as PermissionNode[];
  const total = permissionsQuery.data?.total || 0;

  return (
    <>
      <div className="platform-admin-toolbar">
        <div className="faint">
          {intl.formatMessage({ id: 'common.total' }, { total })}
        </div>
        <Button
          size="small"
          icon={<ReloadOutlined />}
          loading={permissionsQuery.isFetching}
          onClick={() => void permissionsQuery.refetch()}
        >
          {intl.formatMessage({ id: 'common.refresh' })}
        </Button>
      </div>

      <div className="color-card">
        <DataTable
          rowKey="id"
          loading={permissionsQuery.isLoading}
          dataSource={permissions}
          locale={{ emptyText: intl.formatMessage({ id: 'common.empty' }) }}
          columns={[
            {
              title: intl.formatMessage({ id: 'common.name' }),
              dataIndex: 'name',
              render: (value: string, record: PermissionNode) => (
                <EntityNameCell title={value} subtitle={record.code} />
              ),
            },
            {
              title: intl.formatMessage({ id: 'common.type' }),
              dataIndex: 'type',
              width: 120,
              render: (value?: string | null) =>
                value ? <TagPill tone="blue">{value}</TagPill> : '-',
            },
            {
              title: intl.formatMessage({
                id: 'platformAdmin.permission.parentId',
              }),
              dataIndex: 'parentId',
              width: 110,
              render: (value?: number | null) => formatText(value),
            },
            {
              title: intl.formatMessage({
                id: 'platformAdmin.permission.sort',
              }),
              dataIndex: 'sort',
              width: 90,
              render: (value?: number | null) => formatText(value),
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
          ]}
        />
        <BackendPagination
          page={page}
          pageSize={PLATFORM_PAGE_SIZE}
          total={total}
          onChange={(next) => setPage(next)}
        />
      </div>
    </>
  );
}
