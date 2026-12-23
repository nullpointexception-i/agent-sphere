import { CloseOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { App as AntApp, Button, Drawer, Popconfirm, Spin } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { TagPill, type TagTone } from '@/components/ui/TagPill';
import { ROUTES } from '@/constants/routes';
import { useTenantId } from '@/hooks/useTenantId';
import type { TaskExecutionLogVO, TaskVO } from '@/services/agentSphere/tasks';
import { tasksApi } from '@/services/agentSphere/tasks';
import { toErrorMessage } from '@/services/http';
import { TASK_DRAWER_WIDTH, TASK_STATUS } from '../constants';
import {
  buildInstanceDetailUrl,
  formatTaskDateTime,
  formatTaskDuration,
  isTaskStopEligible,
  isToolExecutionLog,
  normalizeStatus,
  taskExecutionLogStatusLabelKey,
  taskExecutionLogStatusTone,
  taskLogTypeLabelKey,
} from '../model';
import { taskQueryKeys } from '../queryKeys';
import { TaskJsonBlock } from './TaskJsonBlock';
import { TaskStatusPill } from './TaskStatusPill';
import '../tasks.css';

/**
 * Reusable task detail drawer. Fetches `GET /tasks/{id}` with execution logs
 * when `taskId` is non-null; `initialTask` can prefill the list row while the
 * request is in flight.
 */
export interface SingleTaskDetailDrawerProps {
  open?: boolean;
  taskId: number | null;
  initialTask?: TaskVO | null;
  onClose: () => void;
  onOpenSession?: (task: TaskVO) => void;
  onOpenInstance?: (task: TaskVO) => void;
  onStopped?: (taskId: number) => void;
}

function logKey(log: TaskExecutionLogVO, index: number): string {
  return `${log.logType || 'LOG'}-${log.id ?? index}`;
}

export function SingleTaskDetailDrawer({
  open,
  taskId,
  initialTask,
  onClose,
  onOpenSession,
  onOpenInstance,
  onStopped,
}: SingleTaskDetailDrawerProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const tenantId = useTenantId();
  const [expandedLogs, setExpandedLogs] = useState<Set<string>>(
    () => new Set(),
  );
  const [stopping, setStopping] = useState(false);
  const visible = open ?? taskId != null;

  const query = useQuery({
    queryKey: taskQueryKeys.singleDetail(tenantId, taskId),
    queryFn: ({ signal }) =>
      tasksApi.singleTasks.get(taskId as number, {}, { signal }),
    enabled: visible && taskId != null,
    retry: false,
  });

  useEffect(() => {
    setExpandedLogs(new Set());
  }, [taskId]);

  const task = query.data ?? initialTask ?? null;
  const logs = useMemo(() => task?.executionLogs ?? [], [task]);
  const duration = formatTaskDuration(task?.createdAt, task?.updatedAt);

  const toggleLog = (key: string) => {
    setExpandedLogs((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handleStop = async () => {
    if (!task || stopping) return;
    setStopping(true);
    try {
      await tasksApi.singleTasks.stop(task.id);
      message.success(intl.formatMessage({ id: 'tasks.stop.success' }));
      await query.refetch();
      onStopped?.(task.id);
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'tasks.stop.failed' })),
      );
    } finally {
      setStopping(false);
    }
  };

  const handleOpenSession = (current: TaskVO) => {
    if (onOpenSession) {
      onOpenSession(current);
      return;
    }
    if (current.sessionId != null) {
      history.push(ROUTES.CHAT_DETAIL(current.sessionId));
    }
  };

  const handleOpenInstance = (current: TaskVO) => {
    if (onOpenInstance) {
      onOpenInstance(current);
      return;
    }
    if (current.instanceId != null) {
      history.push(buildInstanceDetailUrl(current.instanceId));
    }
  };

  const renderContent = () => {
    if (query.isLoading && !task) {
      return (
        <div className="tasks-detail-state">
          <Spin />
          <span>{intl.formatMessage({ id: 'tasks.loading' })}</span>
        </div>
      );
    }
    if (query.isError && !task) {
      return (
        <div className="tasks-detail-state is-error">
          <span>
            {toErrorMessage(
              query.error,
              intl.formatMessage({ id: 'tasks.detail.loadFailed' }),
            )}
          </span>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => void query.refetch()}
          >
            {intl.formatMessage({ id: 'common.retry' })}
          </Button>
        </div>
      );
    }
    if (!task) {
      return (
        <div className="tasks-detail-state">
          <span>{intl.formatMessage({ id: 'tasks.detail.empty' })}</span>
        </div>
      );
    }

    const failed = normalizeStatus(task.status) === TASK_STATUS.FAILED;
    const stopEligible = isTaskStopEligible(task.status);

    return (
      <div className="tasks-detail">
        <div className="tasks-detail-head">
          <div className="tasks-detail-title-row">
            <TaskStatusPill status={task.status} />
            <span className="tasks-card-id">#{task.id}</span>
            {task.runId != null ? (
              <span className="tasks-card-id">
                {intl.formatMessage(
                  { id: 'tasks.detail.runBadge' },
                  { id: task.runId },
                )}
              </span>
            ) : null}
          </div>
          <h2 className="tasks-detail-goal">
            {task.goal || intl.formatMessage({ id: 'tasks.detail.noGoal' })}
          </h2>
          <div className="tasks-detail-actions">
            {task.sessionId != null ? (
              <Button size="small" onClick={() => handleOpenSession(task)}>
                {intl.formatMessage({ id: 'tasks.actions.openSession' })}
              </Button>
            ) : null}
            {task.instanceId != null ? (
              <Button size="small" onClick={() => handleOpenInstance(task)}>
                {intl.formatMessage({ id: 'tasks.actions.openInstance' })}
              </Button>
            ) : null}
            {stopEligible ? (
              <Popconfirm
                title={intl.formatMessage({ id: 'tasks.stop.confirmTitle' })}
                description={intl.formatMessage({
                  id: 'tasks.stop.confirmDescription',
                })}
                okText={intl.formatMessage({ id: 'tasks.actions.stop' })}
                cancelText={intl.formatMessage({ id: 'common.cancel' })}
                okButtonProps={{ danger: true }}
                onConfirm={() => void handleStop()}
              >
                <Button
                  size="small"
                  danger
                  loading={stopping}
                  icon={<CloseOutlined />}
                >
                  {intl.formatMessage({ id: 'tasks.actions.stop' })}
                </Button>
              </Popconfirm>
            ) : null}
          </div>
        </div>

        <div className="tasks-detail-grid">
          <div className="tasks-detail-item">
            <span className="tasks-meta-label">
              {intl.formatMessage({ id: 'tasks.fields.status' })}
            </span>
            <span className="tasks-detail-value">
              <TaskStatusPill status={task.status} />
            </span>
          </div>
          <div className="tasks-detail-item">
            <span className="tasks-meta-label">
              {intl.formatMessage({ id: 'tasks.fields.instance' })}
            </span>
            <span className="tasks-detail-value">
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
          <div className="tasks-detail-item">
            <span className="tasks-meta-label">
              {intl.formatMessage({ id: 'tasks.fields.session' })}
            </span>
            <span className="tasks-detail-value">
              {task.sessionId != null ? (
                <button
                  type="button"
                  className="tasks-link-btn"
                  onClick={() => handleOpenSession(task)}
                >
                  {task.sessionTitle || `#${task.sessionId}`}
                </button>
              ) : (
                '-'
              )}
            </span>
          </div>
          <div className="tasks-detail-item">
            <span className="tasks-meta-label">
              {intl.formatMessage({ id: 'tasks.fields.runId' })}
            </span>
            <span className="tasks-detail-value">
              {task.runId != null ? `#${task.runId}` : '-'}
            </span>
          </div>
          <div className="tasks-detail-item">
            <span className="tasks-meta-label">
              {intl.formatMessage({ id: 'tasks.fields.createdAt' })}
            </span>
            <span className="tasks-detail-value">
              {formatTaskDateTime(task.createdAt)}
            </span>
          </div>
          <div className="tasks-detail-item">
            <span className="tasks-meta-label">
              {intl.formatMessage({ id: 'tasks.fields.updatedAt' })}
            </span>
            <span className="tasks-detail-value">
              {formatTaskDateTime(task.updatedAt)}
            </span>
          </div>
          <div className="tasks-detail-item">
            <span className="tasks-meta-label">
              {intl.formatMessage({ id: 'tasks.fields.duration' })}
            </span>
            <span className="tasks-detail-value">{duration}</span>
          </div>
          {task.callbackUrl ? (
            <div className="tasks-detail-item">
              <span className="tasks-meta-label">
                {intl.formatMessage({ id: 'tasks.fields.callbackUrl' })}
              </span>
              <span className="tasks-detail-value">{task.callbackUrl}</span>
            </div>
          ) : null}
        </div>

        <div className="tasks-detail-section">
          <div className="tasks-section-head">
            <span className="tasks-section-title">
              {intl.formatMessage({ id: 'tasks.detail.resultTitle' })}
            </span>
          </div>
          {task.remark ? (
            <div
              className={`tasks-card-summary ${failed ? 'is-error' : ''}`.trim()}
            >
              {task.remark}
            </div>
          ) : null}
          <TaskJsonBlock
            title={intl.formatMessage({ id: 'tasks.fields.result' })}
            value={task.resultJson}
            emptyTextId="tasks.detail.resultEmpty"
          />
        </div>

        <div className="tasks-detail-section">
          <div className="tasks-section-head">
            <span className="tasks-section-title">
              {intl.formatMessage(
                { id: 'tasks.detail.logsTitle' },
                { count: logs.length },
              )}
            </span>
            {task.executionLogCount != null || task.toolLogCount != null ? (
              <span className="tasks-card-sub">
                {intl.formatMessage(
                  { id: 'tasks.detail.logCounts' },
                  {
                    llm: task.executionLogCount ?? 0,
                    tool: task.toolLogCount ?? 0,
                  },
                )}
              </span>
            ) : null}
          </div>
          {logs.length ? (
            <div className="tasks-log-list">
              {logs.map((log, index) => {
                const key = logKey(log, index);
                const expanded = expandedLogs.has(key);
                const isTool = isToolExecutionLog(log);
                const title = isTool
                  ? log.displayNameCn ||
                    log.toolName ||
                    intl.formatMessage({ id: 'tasks.logs.unknownTool' })
                  : log.modelName ||
                    log.interactionType ||
                    intl.formatMessage({ id: 'tasks.logs.llm' });
                const statusText = log.status
                  ? intl.formatMessage({
                      id: taskExecutionLogStatusLabelKey(log.status),
                    })
                  : log.success === true
                    ? intl.formatMessage({ id: 'tasks.logs.success' })
                    : log.success === false
                      ? intl.formatMessage({ id: 'tasks.logs.failed' })
                      : '';
                const statusTone: TagTone =
                  log.status != null
                    ? taskExecutionLogStatusTone(log.status)
                    : log.success === true
                      ? 'green'
                      : log.success === false
                        ? 'red'
                        : 'default';
                return (
                  <div className="tasks-log-card" key={key}>
                    <div className="tasks-log-head">
                      <div className="tasks-log-main">
                        <div className="tasks-log-title">
                          <span className="tasks-log-type">
                            {intl.formatMessage({
                              id: taskLogTypeLabelKey(log.logType),
                            })}
                          </span>
                          <span>{title}</span>
                          {statusText ? (
                            <TagPill tone={statusTone}>{statusText}</TagPill>
                          ) : null}
                        </div>
                        <div className="tasks-log-meta">
                          <span>{formatTaskDateTime(log.createdAt)}</span>
                          {isTool && log.toolName ? (
                            <span>{log.toolName}</span>
                          ) : null}
                          {!isTool && log.interactionType ? (
                            <span>{log.interactionType}</span>
                          ) : null}
                        </div>
                      </div>
                      <Button
                        size="small"
                        type="text"
                        aria-expanded={expanded}
                        onClick={() => toggleLog(key)}
                      >
                        {intl.formatMessage({
                          id: expanded
                            ? 'tasks.detail.logsCollapse'
                            : 'tasks.detail.logsExpand',
                        })}
                      </Button>
                    </div>
                    {log.errorMessage ? (
                      <div className="tasks-log-error">{log.errorMessage}</div>
                    ) : null}
                    {expanded ? (
                      <div className="tasks-log-detail">
                        {isTool ? (
                          <>
                            <TaskJsonBlock
                              title={intl.formatMessage({
                                id: 'tasks.logs.arguments',
                              })}
                              value={log.argumentsJson}
                            />
                            <TaskJsonBlock
                              title={intl.formatMessage({
                                id: 'tasks.logs.artifact',
                              })}
                              value={log.artifact}
                            />
                          </>
                        ) : (
                          <TaskJsonBlock
                            title={intl.formatMessage({
                              id: 'tasks.logs.response',
                            })}
                            value={log.responseBody}
                          />
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="tasks-json-empty">
              {intl.formatMessage({ id: 'tasks.detail.logsEmpty' })}
            </div>
          )}
        </div>

        <div className="tasks-detail-section">
          <div className="tasks-section-head">
            <span className="tasks-section-title">
              {intl.formatMessage({ id: 'tasks.detail.inputsTitle' })}
            </span>
          </div>
          <TaskJsonBlock
            title={intl.formatMessage({ id: 'tasks.fields.context' })}
            value={task.contextJson}
          />
          <TaskJsonBlock
            title={intl.formatMessage({ id: 'tasks.fields.expectedOutput' })}
            value={task.expectedOutputJson}
          />
          <TaskJsonBlock
            title={intl.formatMessage({ id: 'tasks.fields.config' })}
            value={task.config}
          />
        </div>
      </div>
    );
  };

  return (
    <Drawer
      open={visible}
      onClose={onClose}
      width={TASK_DRAWER_WIDTH}
      destroyOnHidden
      rootClassName="tasks-drawer tasks-detail-drawer"
      title={intl.formatMessage({ id: 'tasks.detail.drawerTitle' })}
      styles={{ body: { padding: 0 } }}
    >
      {visible ? renderContent() : null}
    </Drawer>
  );
}
