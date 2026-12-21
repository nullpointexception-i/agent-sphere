import { useQuery } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { Button, Input, type TableProps } from 'antd';
import { useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import { APPLICATION_STATUS } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/api';
import { QueryFeedback } from '../components/QueryFeedback';
import {
  APP_VISIBILITY,
  APPLICATION_ENTRY_MODE_LABEL_KEYS,
  APPLICATION_ENTRY_MODE_UNKNOWN_KEY,
  APPLICATION_STATUS_LABEL_KEYS,
  APPLICATION_STATUS_UNKNOWN_KEY,
  APPLICATION_TYPE_LABEL_KEYS,
  APPLICATION_TYPE_UNKNOWN_KEY,
  APPLICATION_VISIBILITY_LABEL_KEYS,
  APPLICATION_VISIBILITY_UNKNOWN_KEY,
  TENANT_ADMIN_QUERY_KEYS,
} from '../tenantAdmin.constants';
import {
  EMPTY_VALUE,
  type ManagedApplication,
  resolveLabelKey,
} from '../tenantAdmin.models';

export function AppsSection() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');

  const canReadApps = hasPermission(permissions, PERMISSIONS.APPLICATION_READ);
  const appsQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.APPS(tenantId, page, keyword),
    queryFn: () =>
      applicationApi.manageApps({
        page,
        pageSize: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
      }),
    enabled: canReadApps,
  });

  const rows = (appsQuery.data?.records || []) as ManagedApplication[];
  const total = appsQuery.data?.total || 0;

  const columns: TableProps<ManagedApplication>['columns'] = [
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnApp' }),
      dataIndex: 'name',
      render: (value: string, record: ManagedApplication) => (
        <div>
          <div className="inline-actions">
            <strong>{value || record.appKey || `#${record.id}`}</strong>
            <TagPill tone={record.appType === 'SYSTEM' ? 'purple' : 'blue'}>
              {intl.formatMessage({
                id: resolveLabelKey(
                  APPLICATION_TYPE_LABEL_KEYS,
                  APPLICATION_TYPE_UNKNOWN_KEY,
                  record.appType,
                ),
              })}
            </TagPill>
          </div>
          <div className="faint cell-sub">{record.appKey || EMPTY_VALUE}</div>
        </div>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnEntryMode' }),
      dataIndex: 'entryMode',
      width: 190,
      render: (value: string, record: ManagedApplication) => (
        <div>
          <div>
            {intl.formatMessage({
              id: resolveLabelKey(
                APPLICATION_ENTRY_MODE_LABEL_KEYS,
                APPLICATION_ENTRY_MODE_UNKNOWN_KEY,
                value,
              ),
            })}
          </div>
          {record.entryUrl ? (
            <div className="faint cell-sub">{record.entryUrl}</div>
          ) : null}
        </div>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnStatus' }),
      dataIndex: 'status',
      width: 110,
      render: (value: string) => (
        <TagPill
          tone={value === APPLICATION_STATUS.ACTIVE ? 'green' : 'default'}
        >
          {intl.formatMessage({
            id: resolveLabelKey(
              APPLICATION_STATUS_LABEL_KEYS,
              APPLICATION_STATUS_UNKNOWN_KEY,
              value,
            ),
          })}
        </TagPill>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnVisibility' }),
      dataIndex: 'visibility',
      width: 120,
      render: (value: string) => (
        <TagPill tone={value === APP_VISIBILITY.TENANT ? 'teal' : 'default'}>
          {intl.formatMessage({
            id: resolveLabelKey(
              APPLICATION_VISIBILITY_LABEL_KEYS,
              APPLICATION_VISIBILITY_UNKNOWN_KEY,
              value,
            ),
          })}
        </TagPill>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnOwner' }),
      dataIndex: 'ownerName',
      width: 130,
      render: (value: string) => value || EMPTY_VALUE,
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.apps.columnCounts' }),
      width: 220,
      render: (_: unknown, record: ManagedApplication) => (
        <span className="faint">
          {intl.formatMessage(
            { id: 'tenantAdmin.apps.countsValue' },
            {
              scenes: record.sceneCount ?? 0,
              members: record.memberCount ?? 0,
            },
          )}
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'tenantAdmin.nav.apps' })}</span>
        <Input.Search
          size="small"
          allowClear
          style={{ width: 200 }}
          placeholder={intl.formatMessage({ id: 'tenantAdmin.action.search' })}
          onSearch={(value) => {
            setKeyword(value.trim());
            setPage(PAGINATION.DEFAULT_PAGE);
          }}
        />
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({ id: 'tenantAdmin.apps.sectionDescription' })}
      </p>
      <div className="hint-banner tenant-admin-hint">
        <span>{intl.formatMessage({ id: 'tenantAdmin.apps.manageHint' })}</span>
        <Button size="small" onClick={() => history.push(ROUTES.APPS)}>
          {intl.formatMessage({ id: 'tenantAdmin.action.openAppsCenter' })}
        </Button>
      </div>
      <QueryFeedback
        loading={appsQuery.isLoading}
        error={appsQuery.error}
        onRetry={() => void appsQuery.refetch()}
      >
        <div className="color-card">
          <DataTable<ManagedApplication>
            rowKey="id"
            dataSource={rows}
            columns={columns}
            locale={{
              emptyText: intl.formatMessage({ id: 'tenantAdmin.apps.empty' }),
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
    </>
  );
}
