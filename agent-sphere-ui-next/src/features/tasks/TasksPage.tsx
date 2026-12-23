import { CloseOutlined, ReloadOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { history, useIntl, useLocation } from '@umijs/max';
import { Button } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { useTenantId } from '@/hooks/useTenantId';
import { PeriodicTaskPanel } from './components/AutomationPanel';
import { SingleTaskPanel } from './components/SingleTaskPanel';
import { TASK_CENTER_TAB, type TaskCenterTab } from './constants';
import {
  buildTaskCenterUrl,
  parseTaskCenterQuery,
  type TaskCenterQueryInput,
} from './model';
import { taskQueryKeys } from './queryKeys';
import './tasks.css';

export function TasksPage() {
  const intl = useIntl();
  const location = useLocation();
  const tenantId = useTenantId();
  const queryClient = useQueryClient();
  const search = location.search || '';
  const query = useMemo(() => parseTaskCenterQuery(search), [search]);
  const [activeTab, setActiveTab] = useState<TaskCenterTab>(query.tab);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    setActiveTab(query.tab);
  }, [query.tab, search]);

  const replaceQuery = (overrides: Partial<TaskCenterQueryInput>) => {
    const current = parseTaskCenterQuery(location.search || '');
    history.replace(
      buildTaskCenterUrl({
        ...current,
        tab: activeTab,
        ...overrides,
      }),
    );
  };

  const handleTabChange = (tab: TaskCenterTab) => {
    setActiveTab(tab);
    const current = parseTaskCenterQuery(location.search || '');
    history.replace(
      buildTaskCenterUrl({
        tab,
        instanceId: current.instanceId,
        sessionId: current.sessionId,
      }),
    );
  };

  const handleRefresh = () => {
    setRefreshTick((previous) => previous + 1);
    void queryClient.invalidateQueries({
      queryKey: taskQueryKeys.all(tenantId),
    });
  };

  const hasFilterChips =
    query.instanceId != null ||
    query.sessionId != null ||
    query.taskId != null ||
    query.id != null;

  return (
    <div className="page-surface tasks-page">
      <PageHeader
        title={intl.formatMessage({ id: 'tasks.title' })}
        description={intl.formatMessage({ id: 'tasks.description' })}
        extra={
          <Button icon={<ReloadOutlined />} onClick={handleRefresh}>
            {intl.formatMessage({ id: 'tasks.refresh' })}
          </Button>
        }
      />

      <div className="tasks-topbar">
        <div
          className="pill-tabs tasks-tabs"
          role="tablist"
          aria-label={intl.formatMessage({ id: 'tasks.tabsLabel' })}
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === TASK_CENTER_TAB.SINGLE}
            className={activeTab === TASK_CENTER_TAB.SINGLE ? 'active' : ''}
            onClick={() => handleTabChange(TASK_CENTER_TAB.SINGLE)}
          >
            {intl.formatMessage({ id: 'tasks.tab.single' })}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === TASK_CENTER_TAB.PERIODIC}
            className={activeTab === TASK_CENTER_TAB.PERIODIC ? 'active' : ''}
            onClick={() => handleTabChange(TASK_CENTER_TAB.PERIODIC)}
          >
            {intl.formatMessage({ id: 'tasks.tab.periodic' })}
          </button>
        </div>

        {hasFilterChips ? (
          <div className="tasks-filter-chips">
            {query.instanceId != null ? (
              <span className="tasks-filter-chip">
                <span>
                  {intl.formatMessage(
                    { id: 'tasks.chips.instance' },
                    { id: query.instanceId },
                  )}
                </span>
                <button
                  type="button"
                  className="tasks-chip-close"
                  aria-label={intl.formatMessage({
                    id: 'tasks.chips.clearInstance',
                  })}
                  onClick={() => replaceQuery({ instanceId: undefined })}
                >
                  <CloseOutlined />
                </button>
              </span>
            ) : null}
            {query.sessionId != null ? (
              <span className="tasks-filter-chip">
                <span>
                  {intl.formatMessage(
                    { id: 'tasks.chips.session' },
                    { id: query.sessionId },
                  )}
                </span>
                <button
                  type="button"
                  className="tasks-chip-close"
                  aria-label={intl.formatMessage({
                    id: 'tasks.chips.clearSession',
                  })}
                  onClick={() => replaceQuery({ sessionId: undefined })}
                >
                  <CloseOutlined />
                </button>
              </span>
            ) : null}
            {query.taskId != null ? (
              <span className="tasks-filter-chip">
                <span>
                  {intl.formatMessage(
                    { id: 'tasks.chips.task' },
                    { id: query.taskId },
                  )}
                </span>
                <button
                  type="button"
                  className="tasks-chip-close"
                  aria-label={intl.formatMessage({
                    id: 'tasks.chips.clearTask',
                  })}
                  onClick={() => replaceQuery({ taskId: undefined })}
                >
                  <CloseOutlined />
                </button>
              </span>
            ) : null}
            {query.id != null ? (
              <span className="tasks-filter-chip">
                <span>
                  {intl.formatMessage(
                    { id: 'tasks.chips.automation' },
                    { id: query.id },
                  )}
                </span>
                <button
                  type="button"
                  className="tasks-chip-close"
                  aria-label={intl.formatMessage({
                    id: 'tasks.chips.clearAutomation',
                  })}
                  onClick={() => replaceQuery({ id: undefined })}
                >
                  <CloseOutlined />
                </button>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {activeTab === TASK_CENTER_TAB.SINGLE ? (
        <SingleTaskPanel
          instanceId={query.instanceId}
          initialTaskId={query.taskId}
          refreshTick={refreshTick}
          onTaskDetailChange={(taskId) =>
            replaceQuery({ taskId: taskId ?? undefined })
          }
        />
      ) : (
        <PeriodicTaskPanel
          instanceId={query.instanceId}
          sessionId={query.sessionId}
          initialAutomationId={query.id}
          refreshTick={refreshTick}
          onAutomationDeepLinkConsumed={() => replaceQuery({ id: undefined })}
        />
      )}
    </div>
  );
}
