import { ReloadOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { App as AntApp, Button, Input, Popconfirm, Select, Spin } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { SessionViewerDrawer } from '@/features/chat/components/SessionViewerDrawer';
import { useTenantId } from '@/hooks/useTenantId';
import type { TaskAutomationVO } from '@/services/agentSphere/tasks';
import { tasksApi } from '@/services/agentSphere/tasks';
import { toErrorMessage } from '@/services/http';
import {
  TASK_AUTOMATION_STATUS_VALUES,
  TASK_FILTER_ALL,
  TASK_QUERY_DEFAULTS,
} from '../constants';
import {
  automationStatusLabelKey,
  buildInstanceDetailUrl,
  canCancelAutomation,
  canEditAutomation,
  canPauseAutomation,
  canResumeAutomation,
  formatTaskDateTime,
  normalizeFireTimes,
} from '../model';
import { taskQueryKeys } from '../queryKeys';
import { AutomationEditorModal } from './AutomationEditorModal';
import { AutomationLogsDrawer } from './AutomationLogsDrawer';
import { AutomationStatusPill } from './AutomationStatusPill';
import '../tasks.css';

/**
 * Reusable periodic automation panel. Pass `instanceId` / `sessionId` to scope
 * the backend page query; `initialAutomationId` opens its logs drawer for deep
 * links. Session/instance actions can be overridden through callbacks.
 */
export interface PeriodicTaskPanelProps {
  instanceId?: number;
  sessionId?: number;
  initialAutomationId?: number;
  refreshTick?: number;
  pageSize?: number;
  onAutomationDeepLinkConsumed?: () => void;
  onOpenSession?: (sessionId: number) => void;
  onOpenInstance?: (instanceId: number) => void;
  onChanged?: () => void;
}

export function PeriodicTaskPanel({
  instanceId,
  sessionId,
  initialAutomationId,
  refreshTick = 0,
  pageSize = TASK_QUERY_DEFAULTS.PAGE_SIZE,
  onAutomationDeepLinkConsumed,
  onOpenSession,
  onOpenInstance,
  onChanged,
}: PeriodicTaskPanelProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const tenantId = useTenantId();
  const queryClient = useQueryClient();
  const [page, setPage] = useState<number>(TASK_QUERY_DEFAULTS.PAGE);
  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [status, setStatus] = useState<string>(TASK_FILTER_ALL);
  const [logsTarget, setLogsTarget] = useState<{
    id: number;
    automation: TaskAutomationVO | null;
  } | null>(null);
  const [editorTarget, setEditorTarget] = useState<TaskAutomationVO | null>(
    null,
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [actionKey, setActionKey] = useState<string | null>(null);
  const [viewerSessionId, setViewerSessionId] = useState<number | null>(null);
  const lastRefreshTickRef = useRef(refreshTick);

  const statusParam = status === TASK_FILTER_ALL ? undefined : status;
  const query = useQuery({
    queryKey: taskQueryKeys.automationPage(tenantId, {
      page,
      size: pageSize,
      keyword: keyword || undefined,
      status: statusParam,
      instanceId,
      sessionId,
    }),
    queryFn: ({ signal }) =>
      tasksApi.taskAutomations.page(
        {
          page,
          size: pageSize,
          keyword: keyword || undefined,
          status: statusParam,
          instanceId,
          sessionId,
        },
        { signal },
      ),
    retry: false,
  });
  const { refetch } = query;

  useEffect(() => {
    setPage(TASK_QUERY_DEFAULTS.PAGE);
  }, [instanceId, sessionId]);

  useEffect(() => {
    if (initialAutomationId != null) {
      setLogsTarget({ id: initialAutomationId, automation: null });
    }
  }, [initialAutomationId]);

  useEffect(() => {
    if (refreshTick !== lastRefreshTickRef.current) {
      lastRefreshTickRef.current = refreshTick;
      if (refreshTick > 0) void refetch();
    }
  }, [refreshTick, refetch]);

  const records = query.data?.records ?? [];
  const total = query.data?.total ?? 0;
  const filtersActive = Boolean(keyword || statusParam);

  const invalidateAutomation = async () => {
    await queryClient.invalidateQueries({
      queryKey: taskQueryKeys.automationPrefix(tenantId),
    });
    await refetch();
    onChanged?.();
  };

  const handleOpenSession = (targetSessionId: number) => {
    if (onOpenSession) {
      onOpenSession(targetSessionId);
      return;
    }
    setViewerSessionId(targetSessionId);
  };

  const handleOpenInstance = (targetInstanceId: number) => {
    if (onOpenInstance) {
      onOpenInstance(targetInstanceId);
      return;
    }
    history.push(buildInstanceDetailUrl(targetInstanceId));
  };

  const runAction = async (
    item: TaskAutomationVO,
    action: 'pause' | 'resume' | 'cancel',
  ) => {
    const key = `${action}:${item.id}`;
    if (actionKey) return;
    setActionKey(key);
    try {
      if (action === 'pause') {
        await tasksApi.taskAutomations.pause(item.id);
        message.success(
          intl.formatMessage({ id: 'tasks.automation.pauseSuccess' }),
        );
      } else if (action === 'resume') {
        await tasksApi.taskAutomations.resume(item.id);
        message.success(
          intl.formatMessage({ id: 'tasks.automation.resumeSuccess' }),
        );
      } else {
        await tasksApi.taskAutomations.cancel(item.id);
        message.success(
          intl.formatMessage({ id: 'tasks.automation.cancelSuccess' }),
        );
      }
      await invalidateAutomation();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({
            id:
              action === 'pause'
                ? 'tasks.automation.pauseFailed'
                : action === 'resume'
                  ? 'tasks.automation.resumeFailed'
                  : 'tasks.automation.cancelFailed',
          }),
        ),
      );
    } finally {
      setActionKey(null);
    }
  };

  const closeLogs = () => {
    const activeId = logsTarget?.id;
    setLogsTarget(null);
    if (
      activeId != null &&
      initialAutomationId != null &&
      activeId === initialAutomationId
    ) {
      onAutomationDeepLinkConsumed?.();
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
                : 'tasks.empty.automationTitle',
            })}
          </div>
          <div>
            {intl.formatMessage({
              id: filtersActive
                ? 'tasks.empty.filteredDesc'
                : 'tasks.empty.automationDesc',
            })}
          </div>
        </div>
      );
    }
    return (
      <div className="tasks-list">
        {records.map((item) => {
          const nextTimes = normalizeFireTimes(item.nextFireTimes);
          const editing = canEditAutomation(item.status);
          const pausing = canPauseAutomation(item.status);
          const resuming = canResumeAutomation(item.status);
          const cancelling = canCancelAutomation(item.status);
          return (
            <article className="tasks-card" key={item.id}>
              <div className="tasks-card-head">
                <div className="tasks-card-main">
                  <div className="tasks-card-title-row">
                    <AutomationStatusPill status={item.status} />
                    <strong className="tasks-card-title">
                      {item.name ||
                        intl.formatMessage({
                          id: 'tasks.automation.unnamed',
                        })}
                    </strong>
                    <span className="tasks-card-id">#{item.id}</span>
                  </div>
                  {item.prompt ? (
                    <p className="tasks-automation-prompt" title={item.prompt}>
                      {item.prompt}
                    </p>
                  ) : null}
                </div>
                <div className="tasks-card-actions">
                  {editing ? (
                    <Button
                      size="small"
                      onClick={() => {
                        setEditorTarget(item);
                        setEditorOpen(true);
                      }}
                    >
                      {intl.formatMessage({ id: 'tasks.actions.edit' })}
                    </Button>
                  ) : null}
                  <Button
                    size="small"
                    onClick={() =>
                      setLogsTarget({ id: item.id, automation: item })
                    }
                  >
                    {intl.formatMessage({ id: 'tasks.actions.logs' })}
                  </Button>
                  {pausing ? (
                    <Button
                      size="small"
                      loading={actionKey === `pause:${item.id}`}
                      onClick={() => void runAction(item, 'pause')}
                    >
                      {intl.formatMessage({ id: 'tasks.actions.pause' })}
                    </Button>
                  ) : null}
                  {resuming ? (
                    <Button
                      size="small"
                      loading={actionKey === `resume:${item.id}`}
                      onClick={() => void runAction(item, 'resume')}
                    >
                      {intl.formatMessage({ id: 'tasks.actions.resume' })}
                    </Button>
                  ) : null}
                  {cancelling ? (
                    <Popconfirm
                      title={intl.formatMessage({
                        id: 'tasks.automation.cancelConfirmTitle',
                      })}
                      description={intl.formatMessage({
                        id: 'tasks.automation.cancelConfirmDescription',
                      })}
                      okText={intl.formatMessage({
                        id: 'tasks.actions.cancelAutomation',
                      })}
                      cancelText={intl.formatMessage({
                        id: 'common.cancel',
                      })}
                      okButtonProps={{ danger: true }}
                      onConfirm={() => void runAction(item, 'cancel')}
                    >
                      <Button
                        size="small"
                        danger
                        loading={actionKey === `cancel:${item.id}`}
                      >
                        {intl.formatMessage({
                          id: 'tasks.actions.cancelAutomation',
                        })}
                      </Button>
                    </Popconfirm>
                  ) : null}
                </div>
              </div>

              <div className="tasks-card-meta">
                <div className="tasks-meta-item">
                  <span className="tasks-meta-label">
                    {intl.formatMessage({ id: 'tasks.fields.schedule' })}
                  </span>
                  <span className="tasks-meta-value">
                    {item.cron ? (
                      <code className="tasks-cron">{item.cron}</code>
                    ) : (
                      '-'
                    )}
                    {item.timezone ? (
                      <span className="tasks-timezone">{item.timezone}</span>
                    ) : null}
                  </span>
                </div>
                <div className="tasks-meta-item">
                  <span className="tasks-meta-label">
                    {intl.formatMessage({ id: 'tasks.fields.nextFireAt' })}
                  </span>
                  <span className="tasks-meta-value">
                    {formatTaskDateTime(item.nextFireAt)}
                  </span>
                </div>
                <div className="tasks-meta-item">
                  <span className="tasks-meta-label">
                    {intl.formatMessage({ id: 'tasks.fields.nextRuns' })}
                  </span>
                  <span className="tasks-meta-value">
                    {nextTimes.length ? (
                      <span className="tasks-next-times">
                        {nextTimes.map((time) => (
                          <span className="tasks-next-time" key={time}>
                            {time}
                          </span>
                        ))}
                      </span>
                    ) : (
                      '-'
                    )}
                  </span>
                </div>
                <div className="tasks-meta-item">
                  <span className="tasks-meta-label">
                    {intl.formatMessage({ id: 'tasks.fields.stats' })}
                  </span>
                  <span className="tasks-meta-value">
                    <span>
                      {intl.formatMessage(
                        { id: 'tasks.automation.fireCount' },
                        { count: item.fireCount ?? 0 },
                      )}
                    </span>
                    <span>
                      {item.maxRuns != null
                        ? intl.formatMessage(
                            { id: 'tasks.automation.maxRunsValue' },
                            { count: item.maxRuns },
                          )
                        : intl.formatMessage({
                            id: 'tasks.automation.unlimited',
                          })}
                    </span>
                    {item.endAt ? (
                      <span>
                        {intl.formatMessage(
                          { id: 'tasks.automation.endAtValue' },
                          { time: formatTaskDateTime(item.endAt) },
                        )}
                      </span>
                    ) : null}
                  </span>
                </div>
                <div className="tasks-meta-item">
                  <span className="tasks-meta-label">
                    {intl.formatMessage({ id: 'tasks.fields.lastFireAt' })}
                  </span>
                  <span className="tasks-meta-value">
                    {formatTaskDateTime(item.lastFireAt)}
                  </span>
                </div>
                <div className="tasks-meta-item">
                  <span className="tasks-meta-label">
                    {intl.formatMessage({ id: 'tasks.fields.instance' })}
                  </span>
                  <span className="tasks-meta-value">
                    {item.instanceId != null ? (
                      <button
                        type="button"
                        className="tasks-link-btn"
                        onClick={() =>
                          handleOpenInstance(item.instanceId as number)
                        }
                      >
                        #{item.instanceId}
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
                    {item.sessionId != null ? (
                      <button
                        type="button"
                        className="tasks-link-btn"
                        onClick={() =>
                          handleOpenSession(item.sessionId as number)
                        }
                      >
                        #{item.sessionId}
                      </button>
                    ) : (
                      '-'
                    )}
                  </span>
                </div>
              </div>

              {item.lastError ? (
                <div className="tasks-log-error">
                  {intl.formatMessage(
                    { id: 'tasks.automation.lastError' },
                    { message: item.lastError },
                  )}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    );
  };

  return (
    <div className="tasks-panel" data-testid="periodic-task-panel">
      <div className="tasks-filter-bar">
        <Input.Search
          className="tasks-search"
          allowClear
          value={keywordInput}
          placeholder={intl.formatMessage({
            id: 'tasks.filter.automationSearchPlaceholder',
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
            ...TASK_AUTOMATION_STATUS_VALUES.map((value) => ({
              value,
              label: intl.formatMessage({
                id: automationStatusLabelKey(value),
              }),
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

      <AutomationEditorModal
        open={editorOpen && editorTarget != null}
        automation={editorTarget}
        onCancel={() => {
          setEditorOpen(false);
          setEditorTarget(null);
        }}
        onSaved={() => {
          setEditorOpen(false);
          setEditorTarget(null);
          void invalidateAutomation();
        }}
      />

      <AutomationLogsDrawer
        open={logsTarget != null}
        automationId={logsTarget?.id ?? null}
        automation={logsTarget?.automation ?? null}
        onClose={closeLogs}
        onOpenSession={handleOpenSession}
      />

      <SessionViewerDrawer
        open={viewerSessionId != null}
        sessionId={viewerSessionId}
        onClose={() => setViewerSessionId(null)}
      />
    </div>
  );
}

export type PeriodicTaskListPanelProps = PeriodicTaskPanelProps;
export const AutomationPanel = PeriodicTaskPanel;
export const PeriodicTaskListPanel = PeriodicTaskPanel;
