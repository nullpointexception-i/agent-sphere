import { EyeOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button, Input } from 'antd';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { COMMON_STATUS } from '@/constants/status';
import { INSTANCE_ROLE, SHARED_INSTANCE_SCOPE } from '../constants';
import {
  instanceRoleLabelKey,
  isTaskBoundInstance,
  resolveRouteById,
} from '../model';

const SHARED_INSTANCE_PANEL_COLUMN_WIDTHS = {
  name: 240,
  owner: 220,
  model: 220,
  status: 180,
  actions: 120,
} as const;
const SHARED_INSTANCE_PANEL_SCROLL_X = Object.values(
  SHARED_INSTANCE_PANEL_COLUMN_WIDTHS,
).reduce((total, width) => total + width, 0);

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
  onView?: (record: any) => void;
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
  onView,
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
        scroll={{ x: SHARED_INSTANCE_PANEL_SCROLL_X }}
        locale={{
          emptyText: intl.formatMessage({ id: 'instances.sharedEmpty' }),
        }}
        columns={[
          {
            title: intl.formatMessage({ id: 'common.name' }),
            dataIndex: 'name',
            width: SHARED_INSTANCE_PANEL_COLUMN_WIDTHS.name,
            render: (value: string, record: any) => (
              <div>
                <div className="inline-actions">
                  {onView ? (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => onView(record)}
                    >
                      {value}
                    </button>
                  ) : (
                    <strong>{value}</strong>
                  )}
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
                  {isTaskBoundInstance(record) ? (
                    <TagPill tone="teal">
                      {intl.formatMessage({ id: 'instances.taskBoundTag' })}
                    </TagPill>
                  ) : null}
                </div>
                <div className="faint cell-sub">
                  {record.description || record.businessType || '-'}
                </div>
                {isTaskBoundInstance(record) ? (
                  <div className="faint cell-sub">
                    {intl.formatMessage(
                      { id: 'instances.taskBoundBusiness' },
                      { businessType: record.businessType },
                    )}
                  </div>
                ) : null}
              </div>
            ),
          },
          {
            title: intl.formatMessage({ id: 'instances.sharedOwner' }),
            width: SHARED_INSTANCE_PANEL_COLUMN_WIDTHS.owner,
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
            width: SHARED_INSTANCE_PANEL_COLUMN_WIDTHS.model,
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
            width: SHARED_INSTANCE_PANEL_COLUMN_WIDTHS.status,
            render: (_: unknown, record: any) => (
              <div className="inline-actions">
                <TagPill
                  tone={
                    record.status === COMMON_STATUS.ACTIVE ? 'green' : 'default'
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
          ...(onView
            ? [
                {
                  title: intl.formatMessage({ id: 'common.actions' }),
                  width: SHARED_INSTANCE_PANEL_COLUMN_WIDTHS.actions,
                  render: (_: unknown, record: any) => (
                    <Button
                      size="small"
                      icon={<EyeOutlined />}
                      onClick={() => onView(record)}
                    >
                      {intl.formatMessage({ id: 'instances.viewDetails' })}
                    </Button>
                  ),
                },
              ]
            : []),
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
