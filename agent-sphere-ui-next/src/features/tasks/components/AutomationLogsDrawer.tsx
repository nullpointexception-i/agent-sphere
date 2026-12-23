import { ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { Button, Drawer, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import { useTenantId } from '@/hooks/useTenantId';
import type {
  TaskAutomationLogVO,
  TaskAutomationVO,
} from '@/services/agentSphere/tasks';
import { tasksApi } from '@/services/agentSphere/tasks';
import { toErrorMessage } from '@/services/http';
import { TASK_AUTOMATION_LIMITS, TASK_LOGS_DRAWER_WIDTH } from '../constants';
import { formatDurationMs, formatTaskDateTime } from '../model';
import { taskQueryKeys } from '../queryKeys';
import {
  AutomationLogStatusPill,
  AutomationStatusPill,
} from './AutomationStatusPill';
import { TaskJsonBlock } from './TaskJsonBlock';
import '../tasks.css';

export interface AutomationLogsDrawerProps {
  open: boolean;
  automationId?: number | null;
  automation?: TaskAutomationVO | null;
  onClose: () => void;
  onOpenSession?: (sessionId: number) => void;
}

export function AutomationLogsDrawer({
  open,
  automationId,
  automation,
  onClose,
  onOpenSession,
}: AutomationLogsDrawerProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const id = automationId ?? automation?.id ?? null;
  const [expandedLogs, setExpandedLogs] = useState<Set<string>>(
    () => new Set(),
  );

  useEffect(() => {
    setExpandedLogs(new Set());
  }, [open, id]);

  const detailQuery = useQuery({
    queryKey: taskQueryKeys.automationDetail(tenantId, id),
    queryFn: ({ signal }) =>
      tasksApi.taskAutomations.get(id as number, { signal }),
    enabled: open && id != null && !automation,
    retry: false,
  });

  const logsQuery = useQuery({
    queryKey: taskQueryKeys.automationLogs(
      tenantId,
      id,
      TASK_AUTOMATION_LIMITS.LOGS_LIMIT,
    ),
    queryFn: ({ signal }) =>
      tasksApi.taskAutomations.logs(
        id as number,
        TASK_AUTOMATION_LIMITS.LOGS_LIMIT,
        { signal },
      ),
    enabled: open && id != null,
    retry: false,
  });

  const resolvedAutomation = automation ?? detailQuery.data ?? null;
  const logs = logsQuery.data ?? [];

  const toggleLog = (key: string) => {
    setExpandedLogs((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const openSession = (sessionId: number) => {
    if (onOpenSession) {
      onOpenSession(sessionId);
      return;
    }
    history.push(ROUTES.CHAT_DETAIL(sessionId));
  };

  const renderLogs = () => {
    if (logsQuery.isLoading) {
      return (
        <div className="tasks-detail-state">
          <Spin />
          <span>{intl.formatMessage({ id: 'tasks.loading' })}</span>
        </div>
      );
    }
    if (logsQuery.isError) {
      return (
        <div className="tasks-detail-state is-error">
          <span>
            {toErrorMessage(
              logsQuery.error,
              intl.formatMessage({ id: 'tasks.logs.loadFailed' }),
            )}
          </span>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => void logsQuery.refetch()}
          >
            {intl.formatMessage({ id: 'common.retry' })}
          </Button>
        </div>
      );
    }
    if (!logs.length) {
      return (
        <div className="tasks-detail-state tasks-logs-empty">
          <div className="tasks-empty-title">
            {intl.formatMessage({ id: 'tasks.logs.empty' })}
          </div>
          <div>{intl.formatMessage({ id: 'tasks.logs.emptyDesc' })}</div>
        </div>
      );
    }
    return (
      <div className="tasks-log-list">
        {logs.map((log: TaskAutomationLogVO) => {
          const key = String(log.id);
          const expanded = expandedLogs.has(key);
          const sessionId = log.sessionId ?? resolvedAutomation?.sessionId;
          return (
            <div className="tasks-log-card" key={key}>
              <div className="tasks-log-head">
                <div className="tasks-log-main">
                  <div className="tasks-log-title">
                    <AutomationLogStatusPill status={log.status} />
                    <span>#{log.id}</span>
                  </div>
                  <div className="tasks-log-meta">
                    <span>
                      {intl.formatMessage(
                        { id: 'tasks.logs.scheduledAt' },
                        { time: formatTaskDateTime(log.scheduledFireAt) },
                      )}
                    </span>
                    <span>
                      {intl.formatMessage(
                        { id: 'tasks.logs.actualAt' },
                        { time: formatTaskDateTime(log.actualFireAt) },
                      )}
                    </span>
                    <span>
                      {intl.formatMessage(
                        { id: 'tasks.logs.duration' },
                        { duration: formatDurationMs(log.durationMs) },
                      )}
                    </span>
                    <span>
                      {intl.formatMessage(
                        { id: 'tasks.logs.runId' },
                        {
                          runId: log.runId != null ? `#${log.runId}` : '-',
                        },
                      )}
                    </span>
                  </div>
                </div>
                <div className="tasks-card-actions">
                  {sessionId != null ? (
                    <Button size="small" onClick={() => openSession(sessionId)}>
                      {intl.formatMessage({ id: 'tasks.actions.openSession' })}
                    </Button>
                  ) : null}
                  <Button
                    size="small"
                    type="text"
                    aria-expanded={expanded}
                    onClick={() => toggleLog(key)}
                  >
                    {intl.formatMessage({
                      id: expanded
                        ? 'tasks.logs.collapse'
                        : 'tasks.logs.expand',
                    })}
                  </Button>
                </div>
              </div>
              {log.errorMessage ? (
                <div className="tasks-log-error">{log.errorMessage}</div>
              ) : null}
              {expanded ? (
                <div className="tasks-log-detail">
                  <TaskJsonBlock
                    title={intl.formatMessage({ id: 'tasks.logs.input' })}
                    value={log.input}
                  />
                  <TaskJsonBlock
                    title={intl.formatMessage({ id: 'tasks.logs.result' })}
                    value={log.resultText}
                    emptyTextId="tasks.logs.noResult"
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  };

  const drawTitle = (
    <div className="tasks-logs-title-row">
      <span className="tasks-logs-title">
        {resolvedAutomation?.name ||
          intl.formatMessage(
            { id: 'tasks.logs.drawerTitle' },
            { id: id ?? '-' },
          )}
      </span>
      {resolvedAutomation?.status ? (
        <AutomationStatusPill status={resolvedAutomation.status} />
      ) : null}
    </div>
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={TASK_LOGS_DRAWER_WIDTH}
      destroyOnHidden
      rootClassName="tasks-drawer tasks-logs-drawer"
      title={drawTitle}
      styles={{ body: { padding: 0 } }}
    >
      {open ? (
        <div className="tasks-logs-body">
          {resolvedAutomation ? (
            <div className="tasks-logs-sub">
              <div className="tasks-card-title-row">
                {resolvedAutomation.cron ? (
                  <code className="tasks-cron">{resolvedAutomation.cron}</code>
                ) : null}
                {resolvedAutomation.timezone ? (
                  <span className="tasks-timezone">
                    {resolvedAutomation.timezone}
                  </span>
                ) : null}
                {resolvedAutomation.sessionId != null ? (
                  <button
                    type="button"
                    className="tasks-link-btn"
                    onClick={() => {
                      if (resolvedAutomation.sessionId != null) {
                        openSession(resolvedAutomation.sessionId);
                      }
                    }}
                  >
                    {intl.formatMessage(
                      { id: 'tasks.logs.sessionLink' },
                      { id: resolvedAutomation.sessionId },
                    )}
                  </button>
                ) : null}
              </div>
              {resolvedAutomation.prompt ? (
                <div className="tasks-automation-prompt">
                  {resolvedAutomation.prompt}
                </div>
              ) : null}
            </div>
          ) : null}
          {renderLogs()}
        </div>
      ) : null}
    </Drawer>
  );
}
