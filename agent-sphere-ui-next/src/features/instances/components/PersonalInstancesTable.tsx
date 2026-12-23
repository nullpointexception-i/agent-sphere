import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FileTextOutlined,
  LinkOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { COMMON_STATUS } from '@/constants/status';
import { INSTANCE_ROLE, PERSONAL_INSTANCE_SCOPE } from '../constants';
import {
  instanceRoleLabelKey,
  isTaskBoundInstance,
  resolveRouteById,
} from '../model';

const PERSONAL_INSTANCE_TABLE_COLUMN_WIDTHS = {
  name: 240,
  model: 220,
  status: 190,
  actions: 420,
} as const;
const PERSONAL_INSTANCE_TABLE_SCROLL_X = Object.values(
  PERSONAL_INSTANCE_TABLE_COLUMN_WIDTHS,
).reduce((total, width) => total + width, 0);

interface PersonalInstancesTableProps {
  loading: boolean;
  records: any[];
  routes: any[];
  page: number;
  total: number;
  canUpdate: boolean;
  canDelete: boolean;
  onPageChange: (page: number) => void;
  onView?: (
    record: any,
    initialTab?:
      | 'overview'
      | 'tasks'
      | 'sessions'
      | 'documents'
      | 'capabilities',
  ) => void;
  onOpenBinding: (record: any) => void;
  onEdit: (record: any) => void;
  onDelete: (record: any) => void;
}

export function PersonalInstancesTable({
  loading,
  records,
  routes,
  page,
  total,
  canUpdate,
  canDelete,
  onPageChange,
  onView,
  onOpenBinding,
  onEdit,
  onDelete,
}: PersonalInstancesTableProps) {
  const intl = useIntl();

  return (
    <div className="color-card">
      <DataTable
        rowKey="id"
        loading={loading}
        dataSource={records}
        scroll={{ x: PERSONAL_INSTANCE_TABLE_SCROLL_X }}
        locale={{ emptyText: intl.formatMessage({ id: 'instances.empty' }) }}
        columns={[
          {
            title: intl.formatMessage({ id: 'common.name' }),
            dataIndex: 'name',
            width: PERSONAL_INSTANCE_TABLE_COLUMN_WIDTHS.name,
            render: (value: string, record: any) => (
              <div>
                <div className="inline-actions">
                  {onView ? (
                    <button
                      type="button"
                      className="link-button"
                      onClick={() => onView(record, 'overview')}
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
            title: intl.formatMessage({ id: 'models.model' }),
            width: PERSONAL_INSTANCE_TABLE_COLUMN_WIDTHS.model,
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
            width: PERSONAL_INSTANCE_TABLE_COLUMN_WIDTHS.status,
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
                <ResourceScopeBadge scope={PERSONAL_INSTANCE_SCOPE} />
              </div>
            ),
          },
          {
            title: intl.formatMessage({ id: 'common.actions' }),
            width: PERSONAL_INSTANCE_TABLE_COLUMN_WIDTHS.actions,
            render: (_: unknown, record: any) => (
              <div className="table-actions">
                {onView ? (
                  <>
                    <Button
                      size="small"
                      icon={<EyeOutlined />}
                      onClick={() => onView(record, 'overview')}
                    >
                      {intl.formatMessage({ id: 'instances.viewDetails' })}
                    </Button>
                    <Button
                      size="small"
                      icon={<FileTextOutlined />}
                      onClick={() => onView(record, 'documents')}
                    >
                      {intl.formatMessage({ id: 'instances.documents' })}
                    </Button>
                  </>
                ) : null}
                <Button
                  size="small"
                  className="table-action-primary"
                  icon={<LinkOutlined />}
                  onClick={() => onOpenBinding(record)}
                >
                  {intl.formatMessage({ id: 'instances.capabilities' })}
                </Button>
                {canUpdate ? (
                  <Button
                    size="small"
                    icon={<EditOutlined />}
                    onClick={() => onEdit(record)}
                  >
                    {intl.formatMessage({ id: 'common.edit' })}
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button
                    size="small"
                    danger
                    icon={<DeleteOutlined />}
                    onClick={() => onDelete(record)}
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
        pageSize={PAGINATION.COMPACT_PAGE_SIZE}
        total={total}
        onChange={onPageChange}
      />
    </div>
  );
}
