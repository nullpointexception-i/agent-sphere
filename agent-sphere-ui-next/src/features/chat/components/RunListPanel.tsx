import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Input, Spin, type TableProps } from 'antd';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { runStatusLabelKey, runStatusTone } from '@/features/chat/runModel';
import { useTenantId } from '@/hooks/useTenantId';
import { runApi } from '@/services/agentSphere/runs';
import { resolvePage } from '@/services/agentSphere/types';
import { cacheHitRate, formatDateTime, formatTokens } from '@/utils/format';
import { tenantQueryKey } from '@/utils/queryKeys';

interface RunListPanelProps {
  sessionId: number;
  page: number;
  keyword: string;
  searchText: string;
  onPageChange: (page: number) => void;
  onSearchTextChange: (value: string) => void;
  onSearchSubmit: (value: string) => void;
  onSelectRun: (run: any) => void;
}

function RunTokensCell({ usage }: { usage?: any }) {
  const intl = useIntl();
  const totalTokens = Number(usage?.totalTokens || 0);
  if (!usage || !totalTokens) return <>-</>;
  const rate = cacheHitRate(usage);
  return (
    <span className="run-token-cell">
      <span className="run-token-value">{formatTokens(totalTokens)}</span>
      {rate != null ? (
        <span
          className="run-token-cache"
          title={intl.formatMessage(
            { id: 'chat.runCacheDetail' },
            {
              hit: formatTokens(Number(usage.cacheHitTokens || 0)),
              miss: formatTokens(Number(usage.cacheMissTokens || 0)),
            },
          )}
        >
          {intl.formatMessage({ id: 'chat.runCache' }, { rate })}
        </span>
      ) : null}
    </span>
  );
}

export function RunListPanel(props: RunListPanelProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const pageSize = PAGINATION.COMPACT_PAGE_SIZE;
  const runsQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'session-runs',
      props.sessionId,
      props.page,
      props.keyword,
    ),
    queryFn: ({ signal }) =>
      runApi.listBySession(
        {
          sessionId: props.sessionId,
          page: props.page,
          size: pageSize,
          keyword: props.keyword || undefined,
        },
        { signal },
      ),
    placeholderData: keepPreviousData,
  });
  const pageData = resolvePage<any>(runsQuery.data);
  const rows = pageData.records;
  const total = pageData.total;

  const statusLabel = (status?: string | null) => {
    if (!status) return '-';
    const key = runStatusLabelKey(status);
    return key ? intl.formatMessage({ id: key }) : status;
  };

  const columns: TableProps<any>['columns'] = [
    {
      title: 'ID',
      dataIndex: 'id',
      width: 56,
      render: (value: any) => <span className="run-id">{value ?? '-'}</span>,
    },
    {
      title: intl.formatMessage({ id: 'chat.runUserMessage' }),
      dataIndex: 'userMessage',
      width: 160,
      ellipsis: true,
      render: (value: string | null | undefined) => value || '-',
    },
    {
      title: intl.formatMessage({ id: 'chat.runType' }),
      dataIndex: 'type',
      width: 56,
      render: (value: string | null | undefined) => value || '-',
    },
    {
      title: intl.formatMessage({ id: 'chat.runStatusHeader' }),
      dataIndex: 'status',
      width: 92,
      render: (value: string | null | undefined) => (
        <TagPill tone={runStatusTone(value)}>{statusLabel(value)}</TagPill>
      ),
    },
    {
      title: intl.formatMessage({ id: 'chat.runTokensHeader' }),
      width: 104,
      render: (_: any, record: any) => (
        <RunTokensCell usage={record.usageSummary} />
      ),
    },
    {
      title: intl.formatMessage({ id: 'chat.runCreatedAt' }),
      dataIndex: 'createdAt',
      width: 146,
      render: (value: string | null | undefined) => (
        <span className="run-time">{formatDateTime(value)}</span>
      ),
    },
  ];

  return (
    <div className="runs-panel">
      <Input.Search
        className="run-search-input"
        allowClear
        value={props.searchText}
        placeholder={intl.formatMessage({
          id: 'chat.runSearchPlaceholder',
        })}
        onChange={(event) => {
          const value = event.target.value;
          props.onSearchTextChange(value);
          if (!value) props.onSearchSubmit('');
        }}
        onSearch={(value) => props.onSearchSubmit(value.trim())}
      />
      {runsQuery.isLoading && !rows.length ? (
        <div className="loading-block">
          <Spin />
        </div>
      ) : runsQuery.isError && !rows.length ? (
        <div className="empty-block">
          {intl.formatMessage({ id: 'chat.runListLoadFailed' })}
        </div>
      ) : rows.length ? (
        <Spin spinning={runsQuery.isFetching}>
          <div className="obs-table-card">
            <DataTable<any>
              className="run-table run-list-table run-table-clickable"
              rowKey={(record) => String(record.id)}
              columns={columns}
              dataSource={rows}
              onRow={(record) => ({
                onClick: () => props.onSelectRun(record),
              })}
            />
          </div>
        </Spin>
      ) : (
        <div className="empty-block">
          {intl.formatMessage({ id: 'chat.runListEmpty' })}
        </div>
      )}
      {total > 0 ? (
        <BackendPagination
          page={props.page}
          pageSize={pageSize}
          total={total}
          onChange={props.onPageChange}
        />
      ) : null}
    </div>
  );
}
