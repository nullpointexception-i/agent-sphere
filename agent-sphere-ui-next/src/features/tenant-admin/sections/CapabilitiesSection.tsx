import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Input, type TableProps } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission } from '@/constants/permissions';
import { HUB_KIND } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { capabilityApi } from '@/services/agentSphere/api';
import { QueryFeedback } from '../components/QueryFeedback';
import {
  HUB_KIND_EMPTY_KEYS,
  HUB_KIND_LABEL_KEYS,
  HUB_KIND_OPTIONS,
  HUB_KIND_PERMISSIONS,
  type HubKind,
  TENANT_ADMIN_QUERY_KEYS,
} from '../tenantAdmin.constants';
import { EMPTY_VALUE, type HubEntry } from '../tenantAdmin.models';

export function CapabilitiesSection() {
  const intl = useIntl();
  const { permissions } = useAuth();
  const tenantId = useTenantId();
  const allowedKinds = useMemo(
    () =>
      HUB_KIND_OPTIONS.filter((kind) =>
        hasPermission(permissions, HUB_KIND_PERMISSIONS[kind]),
      ),
    [permissions],
  );
  const [kind, setKind] = useState<HubKind>(
    () => allowedKinds[0] ?? HUB_KIND.MCP,
  );
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [keyword, setKeyword] = useState('');

  useEffect(() => {
    if (allowedKinds.length && !allowedKinds.includes(kind)) {
      setKind(allowedKinds[0]);
      setPage(PAGINATION.DEFAULT_PAGE);
      setKeyword('');
    }
  }, [allowedKinds, kind]);

  const kindAllowed = allowedKinds.includes(kind);
  const hubQuery = useQuery({
    queryKey: TENANT_ADMIN_QUERY_KEYS.HUB(tenantId, kind, page, keyword),
    queryFn: () => {
      const params = {
        page,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: keyword || undefined,
      };
      return kind === HUB_KIND.MCP
        ? capabilityApi.mcpHub(params)
        : capabilityApi.skillHub(params);
    },
    enabled: kindAllowed,
  });

  const rows = (hubQuery.data?.records || []) as HubEntry[];
  const total = hubQuery.data?.total || 0;

  const columns: TableProps<HubEntry>['columns'] = [
    {
      title: intl.formatMessage({ id: 'tenantAdmin.roles.columnName' }),
      dataIndex: 'name',
      render: (value: string, record: HubEntry) => (
        <div>
          <div className="inline-actions">
            <strong>{value || `#${record.id}`}</strong>
            {record.mine ? (
              <TagPill tone="purple">
                {intl.formatMessage({ id: 'tenantAdmin.capabilities.mine' })}
              </TagPill>
            ) : null}
          </div>
          {record.description ? (
            <div className="faint cell-sub">{record.description}</div>
          ) : null}
        </div>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.capabilities.publisher' }),
      dataIndex: 'publisherName',
      width: 150,
      render: (value: string) => value || EMPTY_VALUE,
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.capabilities.version' }),
      dataIndex: 'version',
      width: 90,
      render: (value: number) => (value == null ? EMPTY_VALUE : `v${value}`),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.capabilities.metrics' }),
      width: 210,
      render: (_: unknown, record: HubEntry) => (
        <span className="faint">
          {intl.formatMessage(
            { id: 'tenantAdmin.capabilities.metricsValue' },
            {
              follows: record.followCount ?? 0,
              installs: record.installCount ?? 0,
            },
          )}
        </span>
      ),
    },
  ];

  return (
    <>
      <div className="section-title">
        {allowedKinds.length ? (
          <div className="pill-tabs">
            {allowedKinds.map((item) => (
              <button
                key={item}
                type="button"
                className={kind === item ? 'active' : ''}
                onClick={() => {
                  setKind(item);
                  setPage(PAGINATION.DEFAULT_PAGE);
                  setKeyword('');
                }}
              >
                {intl.formatMessage({ id: HUB_KIND_LABEL_KEYS[item] })}
              </button>
            ))}
          </div>
        ) : (
          <span>
            {intl.formatMessage({ id: 'tenantAdmin.nav.capabilities' })}
          </span>
        )}
        {allowedKinds.length ? (
          <Input.Search
            size="small"
            allowClear
            style={{ width: 200 }}
            placeholder={intl.formatMessage({
              id: 'tenantAdmin.action.search',
            })}
            onSearch={(value) => {
              setKeyword(value.trim());
              setPage(PAGINATION.DEFAULT_PAGE);
            }}
          />
        ) : null}
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({
          id: 'tenantAdmin.capabilities.sectionDescription',
        })}
      </p>
      {allowedKinds.length ? (
        <QueryFeedback
          loading={hubQuery.isLoading}
          error={hubQuery.error}
          onRetry={() => void hubQuery.refetch()}
        >
          <div className="color-card">
            <DataTable<HubEntry>
              rowKey="id"
              dataSource={rows}
              columns={columns}
              locale={{
                emptyText: intl.formatMessage({
                  id: HUB_KIND_EMPTY_KEYS[kind],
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
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'tenantAdmin.capabilities.noPermission' })}
        </div>
      )}
    </>
  );
}
