import {
  ClearOutlined,
  EyeOutlined,
  PlusOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import {
  App as AntApp,
  Button,
  DatePicker,
  Input,
  Space,
  type TableProps,
  Tag,
} from 'antd';
import type { Dayjs } from 'dayjs';
import { useEffect, useMemo, useState } from 'react';
import { ResourceScopeBadge } from '@/components/resource/ResourceScopeBadge';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { RESOURCE_SCOPE } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { QueryFeedback } from '@/features/tenant-admin/components/QueryFeedback';
import { formatDateTime } from '@/features/tenant-admin/tenantAdmin.models';
import { useCurrentOrgContext } from '@/hooks/useCurrentOrgContext';
import {
  type CompletionsVO,
  completionApi,
} from '@/services/agentSphere/completions';
import { modelApi } from '@/services/agentSphere/models';
import { toErrorMessage } from '@/services/http';
import {
  formatRouteOption,
  promptVersionLabel,
  resolveEnterpriseDisplayName,
} from './completionsModel';
import { CompletionDetailDrawer } from './components/CompletionDetailDrawer';
import { CompletionFormModal } from './components/CompletionFormModal';
import {
  COMPLETIONS_DATE_RANGE_MAX_DAYS,
  COMPLETIONS_PAGE_SIZE,
  COMPLETIONS_QUERY_KEYS,
  COMPLETIONS_STATUS,
  COMPLETIONS_TABLE_COLUMN_WIDTHS,
  COMPLETIONS_TABLE_SCROLL_X,
  completionsModelRoutesQueryKey,
  completionsQueryPrefix,
} from './constants';
import './completions.css';

const DATE_PARAM_FORMAT = 'YYYY-MM-DDTHH:mm:ss';

interface CompletionsSectionProps {
  readOnly?: boolean;
}

export function CompletionsSection({
  readOnly = false,
}: CompletionsSectionProps = {}) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const orgContext = useCurrentOrgContext();
  const tenantId = orgContext.tenantId;
  const inheritedReadOnly = readOnly || orgContext.isOrganization;
  const [page, setPage] = useState(1);
  const [searchValue, setSearchValue] = useState('');
  const [keyword, setKeyword] = useState('');
  const [timeRange, setTimeRange] = useState<[Dayjs | null, Dayjs | null]>([
    null,
    null,
  ]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CompletionsVO | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);

  const canRead = hasPermission(
    permissions,
    PERMISSIONS.ADMIN_COMPLETIONS_READ,
  );
  const canCreate =
    !inheritedReadOnly &&
    hasPermission(permissions, PERMISSIONS.ADMIN_COMPLETIONS_CREATE);
  const canUpdate =
    !inheritedReadOnly &&
    hasPermission(permissions, PERMISSIONS.ADMIN_COMPLETIONS_UPDATE);
  const canDelete =
    !inheritedReadOnly &&
    hasPermission(permissions, PERMISSIONS.ADMIN_COMPLETIONS_DELETE);
  const queryEnabled = canRead && !orgContext.isPlatform;

  const startTime = timeRange[0]
    ? timeRange[0].startOf('day').format(DATE_PARAM_FORMAT)
    : '';
  const endTime = timeRange[1]
    ? timeRange[1].endOf('day').format(DATE_PARAM_FORMAT)
    : '';

  useEffect(() => {
    setPage(1);
    setFormOpen(false);
    setEditing(null);
    setDetailId(null);
  }, [tenantId]);

  useEffect(() => {
    if (inheritedReadOnly) {
      setFormOpen(false);
      setEditing(null);
    }
  }, [inheritedReadOnly]);

  const routesQuery = useQuery({
    queryKey: completionsModelRoutesQueryKey(tenantId),
    queryFn: () =>
      modelApi.routes({ scope: RESOURCE_SCOPE.ENTERPRISE }),
    enabled: queryEnabled,
  });
  const routes = useMemo(() => routesQuery.data || [], [routesQuery.data]);

  const listQuery = useQuery({
    queryKey: COMPLETIONS_QUERY_KEYS.list(
      tenantId,
      page,
      keyword,
      startTime,
      endTime,
    ),
    queryFn: () =>
      completionApi.page({
        page,
        size: COMPLETIONS_PAGE_SIZE,
        keyword: keyword || undefined,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
      }),
    enabled: queryEnabled,
  });

  const records = (listQuery.data?.records || []) as CompletionsVO[];
  const total = listQuery.data?.total || 0;

  const invalidateList = () => {
    void queryClient.invalidateQueries({
      queryKey: completionsQueryPrefix(tenantId),
    });
  };

  const refresh = () => {
    void listQuery.refetch();
    void routesQuery.refetch();
  };

  const handleRangeChange = (dates: [Dayjs | null, Dayjs | null] | null) => {
    if (dates?.[0] && dates[1]) {
      const diff = dates[1].diff(dates[0], 'day');
      if (diff > COMPLETIONS_DATE_RANGE_MAX_DAYS) {
        const clampedEnd = dates[0].add(COMPLETIONS_DATE_RANGE_MAX_DAYS, 'day');
        setTimeRange([dates[0], clampedEnd]);
        message.warning(
          intl.formatMessage(
            { id: 'tenantAdmin.completions.dateRangeWarning' },
            { days: COMPLETIONS_DATE_RANGE_MAX_DAYS },
          ),
        );
        setPage(1);
        return;
      }
    }
    setTimeRange(dates || [null, null]);
    setPage(1);
  };

  const resetFilters = () => {
    setSearchValue('');
    setKeyword('');
    setTimeRange([null, null]);
    setPage(1);
  };

  const openCreate = () => {
    if (inheritedReadOnly) return;
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (record: CompletionsVO) => {
    if (inheritedReadOnly) return;
    setEditing(record);
    setFormOpen(true);
  };

  const remove = (record: CompletionsVO) => {
    if (inheritedReadOnly) return;
    modal.confirm({
      title: intl.formatMessage(
        { id: 'tenantAdmin.completions.deleteTitle' },
        { name: record.name || `#${record.id}` },
      ),
      content: intl.formatMessage(
        { id: 'tenantAdmin.completions.deleteConfirm' },
        { name: record.name || `#${record.id}` },
      ),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await completionApi.remove(record.id);
          message.success(
            intl.formatMessage({ id: 'tenantAdmin.completions.deleted' }),
          );
          if (detailId === record.id) setDetailId(null);
          invalidateList();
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

  const columns: TableProps<CompletionsVO>['columns'] = [
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.id' }),
      dataIndex: 'id',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.id,
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.name' }),
      dataIndex: 'name',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.name,
      render: (value: string | undefined, record) => (
        <div>
          <div className="inline-actions">
            <strong>{value || `#${record.id}`}</strong>
            <ResourceScopeBadge
              scope={RESOURCE_SCOPE.ENTERPRISE}
              readOnlyInherited={inheritedReadOnly}
            />
          </div>
          {record.description ? (
            <div className="faint cell-sub">{record.description}</div>
          ) : null}
        </div>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.businessType' }),
      dataIndex: 'businessType',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.businessType,
      render: (value?: string | null) => value || '-',
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.tenant' }),
      dataIndex: 'tenantName',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.tenant,
      render: (value?: string | null) =>
        value || resolveEnterpriseDisplayName(orgContext),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.modelRoute' }),
      dataIndex: 'modelRouteId',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.modelRoute,
      render: (value?: number | null) => {
        if (!value) {
          return (
            <Tag color="orange">
              {intl.formatMessage({
                id: 'tenantAdmin.completions.unboundRoute',
              })}
            </Tag>
          );
        }
        const route = routes.find((item) => item.id === value);
        return route ? formatRouteOption(route) : `#${value}`;
      },
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.activePrompt' }),
      dataIndex: 'activePromptVersion',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.activePrompt,
      render: (value: number | null | undefined, record) =>
        value != null
          ? promptVersionLabel(value)
          : record.activePromptId
            ? `#${record.activePromptId}`
            : '-',
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.status' }),
      dataIndex: 'status',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.status,
      render: (value?: string | null) => (
        <TagPill
          tone={value === COMPLETIONS_STATUS.ACTIVE ? 'green' : 'default'}
        >
          {value === COMPLETIONS_STATUS.ACTIVE
            ? intl.formatMessage({ id: 'tenantAdmin.completions.activeStatus' })
            : value || '-'}
        </TagPill>
      ),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.createdBy' }),
      dataIndex: 'createdBy',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.createdBy,
      render: (value?: string | null) => value || '-',
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.remark' }),
      dataIndex: 'remark',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.remark,
      ellipsis: true,
      render: (value?: string | null) => value || '-',
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.createdAt' }),
      dataIndex: 'createdAt',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.createdAt,
      render: (value?: string | null) => formatDateTime(value),
    },
    {
      title: intl.formatMessage({ id: 'tenantAdmin.completions.actions' }),
      key: 'actions',
      width: COMPLETIONS_TABLE_COLUMN_WIDTHS.actions,
      fixed: 'right',
      render: (_: unknown, record) => (
        <Space size={4}>
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            onClick={() => setDetailId(record.id)}
          />
          {canUpdate ? (
            <Button type="link" size="small" onClick={() => openEdit(record)}>
              {intl.formatMessage({ id: 'tenantAdmin.action.edit' })}
            </Button>
          ) : null}
          {canDelete ? (
            <Button
              type="link"
              danger
              size="small"
              onClick={() => remove(record)}
            >
              {intl.formatMessage({ id: 'tenantAdmin.action.delete' })}
            </Button>
          ) : null}
        </Space>
      ),
    },
  ];

  if (orgContext.isPlatform) {
    return (
      <>
        <div className="section-title">
          <span>
            {intl.formatMessage({ id: 'tenantAdmin.nav.completions' })}
          </span>
        </div>
        <p className="tenant-admin-section-desc">
          {intl.formatMessage({ id: 'tenantAdmin.completions.platformHint' })}
        </p>
        <div className="empty-block">
          {intl.formatMessage({
            id: 'tenantAdmin.completions.switchTenantHint',
          })}
        </div>
      </>
    );
  }

  if (!canRead) {
    return (
      <div className="empty-block">
        {intl.formatMessage({ id: 'tenantAdmin.completions.noPermission' })}
      </div>
    );
  }

  return (
    <>
      <div className="section-title">
        <span>{intl.formatMessage({ id: 'tenantAdmin.nav.completions' })}</span>
      </div>
      <p className="tenant-admin-section-desc">
        {intl.formatMessage({
          id: 'tenantAdmin.completions.sectionDescription',
        })}
      </p>

      <div className="hint-banner tenant-admin-hint completions-scope-banner">
        <span className="inline-actions">
          <span>
            {intl.formatMessage(
              { id: 'tenantAdmin.completions.currentScope' },
              {
                tenant: orgContext.tenantName || '-',
                path: orgContext.pathNames?.length
                  ? orgContext.pathNames.join(' / ')
                  : '-',
              },
            )}
          </span>
          {inheritedReadOnly ? (
            <TagPill tone="blue">
              {intl.formatMessage({ id: 'tenantAdmin.shared.readOnly' })}
            </TagPill>
          ) : null}
        </span>
        <Button
          size="small"
          icon={<ReloadOutlined />}
          loading={listQuery.isFetching}
          onClick={refresh}
        >
          {intl.formatMessage({ id: 'common.refresh' })}
        </Button>
      </div>
      {inheritedReadOnly ? (
        <div className="hint-banner">
          {intl.formatMessage({
            id: 'tenantAdmin.completions.inheritedReadOnlyHint',
          })}
        </div>
      ) : null}

      <div className="tenant-admin-filters">
        <Input.Search
          allowClear
          style={{ width: 220 }}
          value={searchValue}
          placeholder={intl.formatMessage({
            id: 'tenantAdmin.completions.searchPlaceholder',
          })}
          onChange={(event) => setSearchValue(event.target.value)}
          onSearch={(value) => {
            setKeyword(value.trim());
            setPage(1);
          }}
        />
        <DatePicker.RangePicker
          value={
            timeRange[0] && timeRange[1] ? [timeRange[0], timeRange[1]] : null
          }
          onChange={(dates) =>
            handleRangeChange(dates as [Dayjs | null, Dayjs | null] | null)
          }
        />
        <Button icon={<ClearOutlined />} onClick={resetFilters}>
          {intl.formatMessage({ id: 'tenantAdmin.completions.reset' })}
        </Button>
        {canCreate ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {intl.formatMessage({ id: 'tenantAdmin.completions.create' })}
          </Button>
        ) : null}
      </div>

      <QueryFeedback
        loading={listQuery.isLoading}
        error={listQuery.error}
        onRetry={() => void listQuery.refetch()}
      >
        <div className="color-card">
          <DataTable<CompletionsVO>
            rowKey="id"
            dataSource={records}
            columns={columns}
            scroll={{ x: COMPLETIONS_TABLE_SCROLL_X }}
            locale={{
              emptyText: intl.formatMessage({
                id: 'tenantAdmin.completions.empty',
              }),
            }}
          />
          <BackendPagination
            page={page}
            pageSize={COMPLETIONS_PAGE_SIZE}
            total={total}
            onChange={setPage}
          />
        </div>
      </QueryFeedback>

      <CompletionFormModal
        open={formOpen}
        editing={editing}
        routes={routes}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={() => {
          setFormOpen(false);
          setEditing(null);
          invalidateList();
        }}
      />

      <CompletionDetailDrawer
        open={detailId != null}
        completionId={detailId}
        tenantId={tenantId}
        routes={routes}
        readOnly={inheritedReadOnly}
        onClose={() => setDetailId(null)}
        onChanged={invalidateList}
      />
    </>
  );
}
