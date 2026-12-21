import {
  ArrowLeftOutlined,
  EyeOutlined,
  LineChartOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Spin, type TableProps } from 'antd';
import { useEffect, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { DataTable } from '@/components/ui/DataTable';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { RunActivityDetailModal } from '@/features/chat/components/RunActivityDetailModal';
import { RunTokenTrendPanel } from '@/features/chat/components/RunTokenTrendPanel';
import { TOOL_STATUS_LABEL_KEYS } from '@/features/chat/constants';
import { localizedToolName } from '@/features/chat/model';
import {
  activityInteractionTone,
  formatActivityDuration,
  isLlmActivity,
  toolStatusTone,
} from '@/features/chat/runModel';
import { useTenantId } from '@/hooks/useTenantId';
import { runApi } from '@/services/agentSphere/runs';
import { cacheHitRate, formatDateTime, formatTokens } from '@/utils/format';
import { tenantQueryKey } from '@/utils/queryKeys';

interface RunActivityPanelProps {
  sessionId: number;
  run: any;
  onBack: () => void;
}

export function RunActivityPanel(props: RunActivityPanelProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const { message } = AntApp.useApp();
  const [view, setView] = useState<'activities' | 'trend'>('activities');
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [detailRecord, setDetailRecord] = useState<any>(null);
  const [detailLoadingKey, setDetailLoadingKey] = useState<string | null>(null);
  const pageSize = PAGINATION.COMPACT_PAGE_SIZE;
  const offset = (page - PAGINATION.DEFAULT_PAGE) * pageSize;

  useEffect(() => {
    setView('activities');
    setPage(PAGINATION.DEFAULT_PAGE);
    setDetailRecord(null);
    setDetailLoadingKey(null);
  }, [tenantId]);

  const activitiesQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'run-activities',
      props.run.id,
      props.sessionId,
      offset,
      pageSize,
    ),
    queryFn: ({ signal }) =>
      runApi.activities(
        {
          runId: Number(props.run.id),
          sessionId: props.sessionId,
          offset,
          limit: pageSize,
        },
        { signal },
      ),
    placeholderData: keepPreviousData,
    enabled: view === 'activities',
  });
  const usageQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'run-usage', props.run.id),
    queryFn: ({ signal }) => runApi.usage(Number(props.run.id), { signal }),
    enabled: view === 'activities',
  });

  const records = activitiesQuery.data?.records || [];
  const total = Number(activitiesQuery.data?.total || 0);
  const runUsage = usageQuery.data;
  const runCacheRate = cacheHitRate(runUsage);
  const runTotalTokens = Number(runUsage?.totalTokens || 0);
  const runPromptTokens = Number(runUsage?.promptTokens || 0);
  const runCompletionTokens = Number(runUsage?.completionTokens || 0);

  const openDetail = async (record: any) => {
    if (detailLoadingKey) return;
    const key = `${record.activityType}-${record.id}`;
    setDetailLoadingKey(key);
    try {
      const full = await runApi.activityDetail({
        runId: Number(props.run.id),
        sessionId: props.sessionId,
        activityType: String(record.activityType),
        id: Number(record.id),
      });
      setDetailRecord(full);
    } catch {
      message.error(intl.formatMessage({ id: 'chat.runDetailLoadFailed' }));
    } finally {
      setDetailLoadingKey(null);
    }
  };

  const toolStatusLabel = (status?: string | null) => {
    if (!status) return '-';
    const key = TOOL_STATUS_LABEL_KEYS[String(status).toUpperCase()];
    return key ? intl.formatMessage({ id: key }) : status;
  };

  const columns: TableProps<any>['columns'] = [
    {
      title: intl.formatMessage({ id: 'chat.runActivityType' }),
      width: 104,
      render: (_: any, record: any) =>
        isLlmActivity(record) ? (
          <TagPill tone={activityInteractionTone(record.interactionType)}>
            {record.interactionType || '-'}
          </TagPill>
        ) : (
          <TagPill tone="green">
            {localizedToolName(intl.locale, {
              displayNameCn: record.displayNameCn,
              displayNameEn: record.displayNameEn,
              toolName: record.toolName,
            }) ||
              record.toolName ||
              '-'}
          </TagPill>
        ),
    },
    {
      title: intl.formatMessage({ id: 'chat.runActivityModel' }),
      dataIndex: 'modelName',
      width: 112,
      ellipsis: true,
      render: (value: string | null | undefined, record: any) =>
        isLlmActivity(record) ? value || '-' : '-',
    },
    {
      title: intl.formatMessage({ id: 'chat.runActivityDuration' }),
      dataIndex: 'durationMs',
      width: 70,
      render: (value: number | string | null | undefined) =>
        formatActivityDuration(value),
    },
    {
      title: intl.formatMessage({ id: 'chat.runActivityTokens' }),
      width: 64,
      render: (_: any, record: any) =>
        isLlmActivity(record) && record.totalTokens != null
          ? formatTokens(Number(record.totalTokens))
          : '-',
    },
    {
      title: intl.formatMessage({ id: 'chat.runActivitySuccess' }),
      width: 82,
      render: (_: any, record: any) =>
        isLlmActivity(record) ? (
          <TagPill tone={record.success ? 'green' : 'red'}>
            {intl.formatMessage({
              id: record.success
                ? 'chat.runActivityOk'
                : 'chat.runActivityFail',
            })}
          </TagPill>
        ) : (
          <TagPill tone={toolStatusTone(record.toolStatus)}>
            {toolStatusLabel(record.toolStatus)}
          </TagPill>
        ),
    },
    {
      title: intl.formatMessage({ id: 'chat.runCreatedAt' }),
      dataIndex: 'createdAt',
      width: 128,
      render: (value: string | null | undefined) => (
        <span className="run-time">{formatDateTime(value)}</span>
      ),
    },
    {
      title: '',
      width: 66,
      render: (_: any, record: any) => {
        const key = `${record.activityType}-${record.id}`;
        return (
          <Button
            type="text"
            size="small"
            className="run-detail-btn"
            icon={<EyeOutlined />}
            loading={detailLoadingKey === key}
            onClick={() => void openDetail(record)}
          >
            {intl.formatMessage({ id: 'chat.runActivityDetail' })}
          </Button>
        );
      },
    },
  ];

  return (
    <div className="runs-panel">
      <div className="run-activity-head">
        <button
          type="button"
          className="run-back-btn"
          onClick={props.onBack}
          title={intl.formatMessage({ id: 'chat.runsTab' })}
          aria-label={intl.formatMessage({ id: 'chat.runsTab' })}
        >
          <ArrowLeftOutlined />
        </button>
        <div className="run-activity-title">
          <strong>
            {intl.formatMessage(
              { id: 'chat.runActivityTitle' },
              { runId: props.run.id },
            )}
          </strong>
          {props.run.userMessage ? (
            <span title={String(props.run.userMessage)}>
              {String(props.run.userMessage)}
            </span>
          ) : null}
        </div>
      </div>
      <div className="run-view-switch" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'activities'}
          className={`run-view-btn ${view === 'activities' ? 'active' : ''}`}
          onClick={() => setView('activities')}
        >
          <UnorderedListOutlined />
          {intl.formatMessage({ id: 'chat.runActivitiesTab' })}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'trend'}
          className={`run-view-btn ${view === 'trend' ? 'active' : ''}`}
          onClick={() => setView('trend')}
        >
          <LineChartOutlined />
          {intl.formatMessage({ id: 'chat.runTrendTab' })}
        </button>
      </div>
      {view === 'activities' ? (
        <>
          {runTotalTokens > 0 ? (
            <div className="run-activity-total">
              <strong>
                {intl.formatMessage({ id: 'chat.runUsageTitle' })}
              </strong>
              <span>
                {intl.formatMessage({ id: 'chat.runUsageAllModels' })}
              </span>
              <span>
                ·{' '}
                {intl.formatMessage(
                  { id: 'chat.runUsageTokens' },
                  { tokens: formatTokens(runTotalTokens) },
                )}
              </span>
              {runPromptTokens > 0 ? (
                <span>
                  ·{' '}
                  {intl.formatMessage(
                    { id: 'chat.runUsagePrompt' },
                    { tokens: formatTokens(runPromptTokens) },
                  )}
                </span>
              ) : null}
              {runCompletionTokens > 0 ? (
                <span>
                  ·{' '}
                  {intl.formatMessage(
                    { id: 'chat.runUsageCompletion' },
                    { tokens: formatTokens(runCompletionTokens) },
                  )}
                </span>
              ) : null}
              {runCacheRate != null ? (
                <span
                  title={intl.formatMessage(
                    { id: 'chat.runCacheDetail' },
                    {
                      hit: formatTokens(Number(runUsage?.cacheHitTokens || 0)),
                      miss: formatTokens(
                        Number(runUsage?.cacheMissTokens || 0),
                      ),
                    },
                  )}
                >
                  ·{' '}
                  {intl.formatMessage(
                    { id: 'chat.runCache' },
                    { rate: runCacheRate },
                  )}
                </span>
              ) : null}
            </div>
          ) : null}
          {activitiesQuery.isLoading && !records.length ? (
            <div className="loading-block">
              <Spin />
            </div>
          ) : activitiesQuery.isError && !records.length ? (
            <div className="empty-block">
              {intl.formatMessage({ id: 'chat.runActivityLoadFailed' })}
            </div>
          ) : records.length ? (
            <Spin spinning={activitiesQuery.isFetching}>
              <div className="obs-table-card">
                <DataTable<any>
                  className="run-table run-activity-table"
                  rowKey={(record) => `${record.activityType}-${record.id}`}
                  columns={columns}
                  dataSource={records}
                />
              </div>
            </Spin>
          ) : (
            <div className="empty-block">
              {intl.formatMessage({ id: 'chat.runActivityEmpty' })}
            </div>
          )}
          {total > 0 ? (
            <BackendPagination
              page={page}
              pageSize={pageSize}
              total={total}
              onChange={setPage}
            />
          ) : null}
        </>
      ) : (
        <RunTokenTrendPanel
          key={props.run.id}
          runId={Number(props.run.id)}
          sessionId={props.sessionId}
        />
      )}
      <RunActivityDetailModal
        record={detailRecord}
        onClose={() => setDetailRecord(null)}
      />
    </div>
  );
}
