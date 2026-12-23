import { ReloadOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { App as AntApp, Button, Input, Popconfirm, Select, Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { SessionViewerDrawer } from '@/features/chat/components/SessionViewerDrawer';
import { useTenantId } from '@/hooks/useTenantId';
import type { TaskVO } from '@/services/agentSphere/tasks';
import { tasksApi } from '@/services/agentSphere/tasks';
import { toErrorMessage } from '@/services/http';
import {
  TASK_FILTER_ALL,
  TASK_QUERY_DEFAULTS,
  TASK_STATUS,
  TASK_STATUS_VALUES,
} from '../constants';
import {
  buildInstanceDetailUrl,
  formatTaskDateTime,
  formatTaskDuration,
  isTaskStopEligible,
  normalizeStatus,
  summarizeTaskResult,
  taskStatusLabelKey,
} from '../model';
import { taskQueryKeys } from '../queryKeys';
import { SingleTaskDetailDrawer } from './SingleTaskDetailDrawer';
import { TaskStatusPill } from './TaskStatusPill';
import '../tasks.css';

/**
 * Reusable single-task list panel. Pass `instanceId` to scope the backend
 * query (e.g. from InstanceDetailDrawer); `initialTaskId` opens the detail
 * drawer for deep links. Session/instance actions can be overridden through
 * callbacks; otherwise they open the read-only session viewer or navigate to
 * the instance detail route.
 */
export interface SingleTaskPanelProps {
  instanceId?: number;
  initialTaskId?: number;
  refreshTick?: number;
  pageSize?: number;
  onTaskDetailChange?: (taskId: number | null) => void;
  onOpenSession?: (task: TaskVO) => void;
  onOpenInstance?: (task: TaskVO) => void;
  onChanged?: () => void;
}

export function SingleTaskPanel({
  instanceId,
  initialTaskId,
  refreshTick = 0,
  pageSize = TASK_QUERY_DEFAULTS.PAGE_SIZE,
  onTaskDetailChange,
  onOpenSession,
  onOpenInstance,
  onChanged,
}: SingleTaskPanelProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const tenantId = useTenantId();
  const queryClient = useQueryClient();
  const [page, setPage] = useState<number>(TASK_QUERY_DEFAULTS.PAGE);
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState<string>(TASK_FILTER_ALL);
  const [detailTaskId, setDetailTaskId] = useState<number | null>(
    initialTaskId ?? null,
  );
  const [viewerTask, setViewerTask] = useState<TaskVO | null>(null);
  const [stoppingId, setStoppingId] = useState<number | null>(null);
  const lastRefreshTickRef = useRef(refreshTick);

  const statusParam = status === TASK_FILTER_ALL ? undefined : status;
  const query = useQuery({
    queryKey: taskQueryKeys.singlePage(tenantId, {
      page,
      size: pageSize,
      keyword: keyword || undefined,
      status: statusParam,
      instanceId,
    }),
    queryFn: ({ signal }) =>
      tasksApi.singleTasks.page(
        {
          page,
          size: pageSize,
          keyword: keyword || undefined,
          status: statusParam,
          instanceId,
        },
        { signal },
      ),
    retry: false,
  });
  const { refetch } = query;

  useEffect(() => {
    setPage(TASK_QUERY_DEFAULTS.PAGE);
  }, [instanceId]);

  useEffect(() => {
    setDetailTaskId(initialTaskId ?? null);
  }, [initialTaskId]);

  useEffect(() => {
    if (refreshTick !== lastRefreshTickRef.current) {
      lastRefreshTickRef.current = refreshTick;
      if (refreshTick > 0) void refetch();
    }
  }, [refreshTick, refetch]);

  const records = query.data?.records ?? [];
  const total = query.data?.total ?? 0;
  const filtersActive = Boolean(keyword || statusParam);

  const openDetail = (taskId: number) => {
    setDetailTaskId(taskId);
    onTaskDetailChange?.(taskId);
  };

  const closeDetail = () => {
    setDetailTaskId(null);
    onTaskDetailChange?.(null);
  };

  const handleOpenSession = (task: TaskVO) => {
    if (onOpenSession) {
      onOpenSession(task);
      return;
    }
    setViewerTask(task);
  };

  const handleOpenInstance = (task: TaskVO) => {
    if (onOpenInstance) {
      onOpenInstance(task);
      return;
    }
    if (task.instanceId != null) {
      history.push(buildInstanceDetailUrl(task.instanceId));
    }
  };

  const stopTask = async (task: TaskVO) => {
    if (stoppingId != null) return;
    setStoppingId(task.id);
    try {
      await tasksApi.singleTasks.stop(task.id);
      message.success(intl.formatMessage({ id: 'tasks.stop.success' }));
      await queryClient.invalidateQueries({
        queryKey: taskQueryKeys.singlePrefix(tenantId),
      });
      await refetch();
      onChanged?.();
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'tasks.stop.failed' })),
      );
    } finally {
      setStoppingId(null);
    }
  };

  const renderList = () => {
    if (query.isLoading) {
      return (
        <div className="tasks-state" data-testid="tasks-loading">
          <Spin />
          <span>{intl.formatMessage({ id: 'tasks.loading' })}</span>
        </div>
      );
    }
    if (query.isError) {
      return (
        <div className="tasks-state is-error">
          <span>
            {toErrorMessage(
              query.error,
              intl.formatMessage({ id: 'tasks.loadFailed' }),
            )}
          </span>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => void refetch()}
          >
            {intl.formatMessage({ id: 'common.retry' })}
          </Button>
        </div>
      );
    }
    if (!records.length) {
      return (
        <div className="tasks-state">
          <div className="tasks-empty-title">
            {intl.formatMessage({
              id: filtersActive
                ? 'tasks.empty.filteredTitle'
                : 'tasks.empty.singleTitle',
            })}
          </div>
          <div>
            {intl.formatMessage({
              id: filtersActive
                ? 'tasks.empty.filteredDesc'
                : 'tasks.empty.singleDesc',
            })}
          </div>
        </div>
      );
    }
    return (
      <div className="tasks-list">
        {records.map((task) => {
          const goal =
            task.goal || intl.formatMessage({ id: 'tasks.detail.noGoal' });
          const summary = summarizeTaskResult(task);
          const failed = normalizeStatus(task.status) === TASK_STATUS.FAILED;
          const stopEligible = isTaskStopEligible(task.status);
          return (
            <article className="tasks-card" key={task.id}>
              <div className="tasks-card-head">
                <div className="tasks-card-main">
                  <div className="tasks-card-title-row">
                    <TaskStatusPill status={task.status} />
                    <span className="tasks-card-id">#{task.id}</span>
                  </div>
                  <div className="tasks-goal" title={goal}>
                    {goal}
                  </div>
                  <div className="tasks-card-sub">
                    {formatTaskDateTime(task.createdAt)}
                  </div>
                </div>
                <div className="tasks-card-actions">
                  <Button size="small" onClick={() => openDetail(task.id)}>
                    {intl.formatMessage({ id: 'tasks.actions.detail' })}
                  </Button>
                  {stopEligible ? (
                    <Popconfirm
                      title={intl.formatMessage({
                        id: 'tasks.stop.confirmTitle',
                      })}
                      description={intl.formatMessage({
                        id: 'tasks.stop.confirmDescription',
                      })}
                      okText={intl.formatMessage({
                        id: 'tasks.actions.stop',
                      })}
                      cancelText={intl.formatMessage({
                        id: 'common.cancel',
                      })}
                      okButtonProps={{ danger: true }}
                      onConfirm={() => void stopTask(task)}
                    >
                      <Button
                        size="small"
                        danger
                        loading={stoppingId === task.id}
                      >
                        {intl.formatMessage({ id: 'tasks.actions.stop' })}
                      </Button>
                    </Popconfirm>
                  ) : null}
                </div>
              </div>
              <div className="tasks-card-meta">
                <div className="tasks-meta-item">
                  <span className="tasks-meta-label">
                    {intl.formatMessage({ id: 'tasks.fields.instance' })}
                  </span>
                  <span className="tasks-meta-value">
                    {task.instanceId != null ? (
                      <button
                        type="button"
                        className="tasks-link-btn"
                        onClick={() => handleOpenInstance(task)}
                      >
                        {task.instanceName || `#${task.instanceId}`}
                      </button>
                    ) : (
                      '-'
                    )}
                  </span>
                </div>
                <div className="tasks-meta-item">
                  <span className="tasks-meta-label">
                    {intl.formatMessage({ id: 'tasks.fields.session' })}
                  </span>
                  <span className="tasks-meta-value">
                    {task.sessionId != null ? (
                      <button
                        type="button"
                        className="tasks-link-btn"
                        onClick={() => handleOpenSession(task)}
                      >
                        {task.sessionTitle
                          ? `${task.sessionTitle} (#${task.sessionId})`
                          : `#${task.sessionId}`}
                      </button>
                    ) : (
                      '-'
                    )}
                  </span>
                </div>
                <div className="tasks-meta-item">
                  <span className="tasks-meta-label">
                    {intl.formatMessage({ id: 'tasks.fields.runId' })}
                  </span>
                  <span className="tasks-meta-value">
                    {task.runId != null ? `#${task.runId}` : '-'}
                  </span>
                </div>
                <div className="tasks-meta-item">
                  <span className="tasks-meta-label">
                    {intl.formatMessage({ id: 'tasks.fields.duration' })}
                  </span>
                  <span className="tasks-meta-value">
                    {formatTaskDuration(task.createdAt, task.updatedAt)}
                  </span>
                </div>
              </div>
              {summary ? (
                <div
                  className={`tasks-card-summary ${
                    failed ? 'is-error' : ''
                  }`.trim()}
                  title={summary}
                >
                  {summary}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    );
  };

  return (
    <div className="tasks-panel" data-testid="single-task-panel">
      <div className="tasks-filter-bar">
        <Input.Search
          className="tasks-search"
          allowClear
          value={keywordInput}
          placeholder={intl.formatMessage({
            id: 'tasks.filter.searchPlaceholder',
          })}
          onChange={(event) => {
            const next = event.target.value;
            setKeywordInput(next);
            if (!next.trim() && keyword) {
              setKeyword('');
              setPage(TASK_QUERY_DEFAULTS.PAGE);
            }
          }}
          onSearch={(value) => {
            setKeyword(value.trim());
            setPage(TASK_QUERY_DEFAULTS.PAGE);
          }}
        />
        <Select
          className="tasks-status-select"
          value={status}
          options={[
            {
              value: TASK_FILTER_ALL,
              label: intl.formatMessage({
                id: 'tasks.filter.statusAll',
              }),
            },
            ...TASK_STATUS_VALUES.map((value) => ({
              value,
              label: intl.formatMessage({ id: taskStatusLabelKey(value) }),
            })),
          ]}
          onChange={(value: string) => {
            setStatus(value || TASK_FILTER_ALL);
            setPage(TASK_QUERY_DEFAULTS.PAGE);
          }}
        />
        <span className="tasks-filter-spacer" />
        <Button
          size="small"
          icon={<ReloadOutlined />}
          loading={query.isFetching}
          aria-label={intl.formatMessage({ id: 'tasks.panel.refresh' })}
          title={intl.formatMessage({ id: 'tasks.panel.refresh' })}
          onClick={() => void refetch()}
        />
      </div>

      {renderList()}

      {total > 0 ? (
        <div className="tasks-pagination">
          <BackendPagination
            page={page}
            pageSize={pageSize}
            total={total}
            onChange={setPage}
          />
        </div>
      ) : null}

      <SingleTaskDetailDrawer
        taskId={detailTaskId}
        onClose={closeDetail}
        onOpenSession={handleOpenSession}
        onOpenInstance={handleOpenInstance}
        onStopped={() => {
          void queryClient.invalidateQueries({
            queryKey: taskQueryKeys.singlePrefix(tenantId),
          });
          onChanged?.();
        }}
      />

      <SessionViewerDrawer
        open={viewerTask?.sessionId != null}
        sessionId={viewerTask?.sessionId ?? null}
        title={viewerTask?.sessionTitle || undefined}
        instanceName={viewerTask?.instanceName || undefined}
        onClose={() => setViewerTask(null)}
      />
    </div>
  );
}

export type SingleTaskListPanelProps = SingleTaskPanelProps;
export const SingleTaskListPanel = SingleTaskPanel;
