import { useIntl } from '@umijs/max';
import { Input } from 'antd';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { COMMON_STATUS } from '@/constants/status';
import { INSTANCE_ROLE, SHARED_INSTANCE_SCOPE } from '../constants';
import { instanceRoleLabelKey, resolveRouteById } from '../model';

interface SharedInstancesPanelProps {
  loading: boolean;
  error?: boolean;
  records: any[];
  routes: any[];
  page: number;
  total: number;
  keyword: string;
  ownerName: string;
  readOnlyInherited: boolean;
  onPageChange: (page: number) => void;
  onSearch: (keyword: string) => void;
}

export function SharedInstancesPanel({
  loading,
  error = false,
  records,
  routes,
  page,
  total,
  keyword,
  ownerName,
  readOnlyInherited,
  onPageChange,
  onSearch,
}: SharedInstancesPanelProps) {
  const intl = useIntl();

  if (error) {
    return (
      <div className="color-card">
        <div className="empty-block">
          {intl.formatMessage({ id: 'instances.sharedLoadFailed' })}
        </div>
      </div>
    );
  }

  return (
    <div className="color-card">
      <div
        className="inline-actions"
        style={{ marginBottom: 12, justifyContent: 'space-between' }}
      >
        <span className="faint">
          {intl.formatMessage({ id: 'instances.sharedDescription' })}
        </span>
        <Input.Search
          key={keyword}
          size="small"
          allowClear
          style={{ width: 200 }}
          placeholder={intl.formatMessage({ id: 'common.search' })}
          onSearch={(value) => onSearch(value.trim())}
        />
      </div>
      <DataTable
        rowKey="id"
        loading={loading}
        dataSource={records}
        locale={{
          emptyText: intl.formatMessage({ id: 'instances.sharedEmpty' }),
        }}
        columns={[
          {
            title: intl.formatMessage({ id: 'common.name' }),
            dataIndex: 'name',
            render: (value: string, record: any) => (
              <div>
                <div className="inline-actions">
                  <strong>{value}</strong>
                  <TagPill
                    tone={
                      (record.instanceRole || INSTANCE_ROLE.CHAT) ===
                      INSTANCE_ROLE.CHAT
                        ? 'blue'
                        : 'purple'
                    }
                  >
                    {intl.formatMessage({
                      id: instanceRoleLabelKey(record.instanceRole),
                    })}
                  </TagPill>
                </div>
                <div className="faint cell-sub">
                  {record.description || record.businessType || '-'}
                </div>
              </div>
            ),
          },
          {
            title: intl.formatMessage({ id: 'instances.sharedOwner' }),
            width: 220,
            render: (_: unknown, record: any) => (
              <div>
                <ResourceScopeBadge
                  scope={record.ownerScope || SHARED_INSTANCE_SCOPE}
                  readOnlyInherited={readOnlyInherited}
                />
                {ownerName ? (
                  <div className="faint cell-sub">{ownerName}</div>
                ) : null}
              </div>
            ),
          },
          {
            title: intl.formatMessage({ id: 'models.model' }),
            width: 220,
            render: (_: unknown, record: any) => {
              const route = resolveRouteById(routes, record.modelRouteId);
              if (!route) return <span className="faint">-</span>;
              return (
                <div>
                  <div>{route.modelName}</div>
                  <div className="faint cell-sub">
                    {route.providerName || `#${route.providerId}`}
                  </div>
                </div>
              );
            },
          },
          {
            title: intl.formatMessage({ id: 'common.status' }),
            width: 180,
            render: (_: unknown, record: any) => (
              <div className="inline-actions">
                <TagPill
                  tone={
                    record.status === COMMON_STATUS.ACTIVE
                      ? 'green'
                      : 'default'
                  }
                >
                  {intl.formatMessage({
                    id: `status.value.${record.status || COMMON_STATUS.UNKNOWN}`,
                  })}
                </TagPill>
                <TagPill tone="default">
                  {intl.formatMessage({ id: 'instances.sharedReadOnly' })}
                </TagPill>
              </div>
            ),
          },
        ]}
      />
      <BackendPagination
        page={page}
        pageSize={PAGINATION.COMPACT_PAGE_SIZE}
        total={total}
        onChange={onPageChange}
      />
    </div>
  );
}
