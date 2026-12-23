import {
  ArrowLeftOutlined,
  ExperimentOutlined,
  MessageOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl, useParams } from '@umijs/max';
import { App as AntApp, Button, Result, Select, Spin } from 'antd';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import { COMMON_STATUS, WORK_ITEM_FILTER_STATUSES } from '@/constants/status';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import {
  imApi,
  type SuperAgentInstanceLite,
  type SuperAgentInstances,
  superAgentApi,
  type WorkItem,
} from '@/services/agentSphere/im';
import { modelApi } from '@/services/agentSphere/models';
import { resolvePage } from '@/services/agentSphere/types';
import { ApiError, toErrorMessage } from '@/services/http';
import { parsePositiveInt } from '@/utils/number';
import { BuiltinInstanceDetailDrawer } from './components/BuiltinInstanceDetailDrawer';
import { CollabAvatar } from './components/CollabAvatar';
import { WorkItemDetailDrawer } from './components/WorkItemDetailDrawer';
import {
  AGENT_STATUS_LABEL_KEYS,
  AGENT_STATUS_TONES,
  AGENT_TYPE_LABEL_KEYS,
  AGENT_TYPE_TONES,
  COLLAB_QUERY_KEYS,
  SUPER_AGENT_STATUS,
  SUPER_AGENT_TYPE,
  WORK_ITEM_FILTER_ALL_VALUE,
} from './constants';
import {
  agentPositionLabel,
  formatActivityTime,
  workItemStatusLabelKey,
  workItemStatusTone,
} from './model';
import './collab.css';

function resolveActivityError(
  intl: ReturnType<typeof useIntl>,
  error: unknown,
  fallbackId: string,
): string {
  if (error instanceof ApiError && error.status === 403) {
    return intl.formatMessage({ id: 'collab.activity.noPermission' });
  }
  if (error instanceof ApiError && error.status === 404) {
    return intl.formatMessage({ id: 'collab.activity.agentNotFound' });
  }
  return toErrorMessage(error, intl.formatMessage({ id: fallbackId }));
}

function routeLabel(route: any): string | null {
  if (!route) return null;
  const provider = route.providerName ? `${route.providerName} · ` : '';
  const model = route.modelName || route.name || `#${route.id}`;
  return `${provider}${model}`;
}

export function AvatarActivityPage() {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const params = useParams<{ agentId?: string }>();
  const agentId = parsePositiveInt(params.agentId);
  const tenantId = useTenantId();
  const queryClient = useQueryClient();
  const { permissions } = useAuth();
  const t = useCallback((id: string) => intl.formatMessage({ id }), [intl]);
  const canRead = hasPermission(permissions, PERMISSIONS.SUPER_AGENT_READ);
  const [statusFilter, setStatusFilter] = useState<string>(
    WORK_ITEM_FILTER_ALL_VALUE,
  );
  const [page, setPage] = useState<number>(PAGINATION.DEFAULT_PAGE);
  const [instanceDetail, setInstanceDetail] = useState<{
    roleLabel: string;
    instance: SuperAgentInstanceLite;
  } | null>(null);
  const [workItemDetail, setWorkItemDetail] = useState<WorkItem | null>(null);
  const [startingChat, setStartingChat] = useState(false);

  useEffect(() => {
    setStatusFilter(WORK_ITEM_FILTER_ALL_VALUE);
    setPage(PAGINATION.DEFAULT_PAGE);
    setInstanceDetail(null);
    setWorkItemDetail(null);
    setStartingChat(false);
  }, [agentId]);

  const detailQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.avatarActivityDetail(tenantId, agentId),
    queryFn: () => superAgentApi.detail(agentId as number),
    enabled: Boolean(agentId) && canRead,
  });
  const agent = detailQuery.data ?? null;
  const isLocal = agent?.agentType === SUPER_AGENT_TYPE.LOCAL;
  const instancesQuery = useQuery<SuperAgentInstances>({
    queryKey: COLLAB_QUERY_KEYS.avatarActivityInstances(tenantId, agentId),
    queryFn: () => superAgentApi.instances(agentId as number),
    enabled: Boolean(agentId) && canRead && Boolean(agent) && !isLocal,
  });
  const routesQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.avatarActivityRoutes(tenantId),
    queryFn: () => modelApi.routes(),
    enabled: Boolean(agentId) && canRead && Boolean(agent) && !isLocal,
  });

  const workItemsQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.avatarActivityWorkItems(
      tenantId,
      agentId,
      statusFilter,
      page,
    ),
    queryFn: () =>
      superAgentApi.workItemPage(agentId as number, {
        status: statusFilter || undefined,
        page,
        size: PAGINATION.COMPACT_PAGE_SIZE,
      }),
    enabled: Boolean(agentId) && canRead && Boolean(agent) && !isLocal,
    placeholderData: (previousData, previousQuery) => {
      const previousKey = previousQuery?.queryKey as unknown[] | undefined;
      if (!previousKey?.includes(agentId)) return undefined;
      return previousData;
    },
  });

  const routeById = useMemo(() => {
    const map = new Map<number, any>();
    for (const route of routesQuery.data ?? []) {
      if (route?.id != null) map.set(Number(route.id), route);
    }
    return map;
  }, [routesQuery.data]);

  const workItemsPage = useMemo(
    () => resolvePage<WorkItem>(workItemsQuery.data),
    [workItemsQuery.data],
  );
  const workItems = workItemsPage.records;
  const workItemTotal = workItemsPage.total;

  const refreshAll = useCallback(() => {
    void queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.avatarActivityAll(tenantId),
    });
  }, [queryClient, tenantId]);

  const backToCollab = () => {
    history.push(agentId ? ROUTES.COLLAB_AVATAR(agentId) : ROUTES.COLLAB);
  };

  const openChat = async () => {
    if (!agentId || !agent || startingChat) return;
    if (agent.status !== SUPER_AGENT_STATUS.ACTIVE) {
      message.warning(t('collab.chatPaused'));
      return;
    }
    setStartingChat(true);
    try {
      const conversation = await imApi.createAgentDm(agentId);
      void queryClient.resetQueries({
        queryKey: COLLAB_QUERY_KEYS.conversations(tenantId),
      });
      if (conversation?.id) {
        history.push(ROUTES.COLLAB_DETAIL(Number(conversation.id)));
      }
    } catch (error) {
      message.error(toErrorMessage(error, t('collab.openChatFailed')));
    } finally {
      setStartingChat(false);
    }
  };

  if (!agentId) {
    return (
      <div className="page-surface collab-activity-page">
        <Button
          type="text"
          icon={<ArrowLeftOutlined />}
          onClick={() => history.push(ROUTES.COLLAB)}
        >
          {t('collab.activity.back')}
        </Button>
        <Result
          status="warning"
          title={t('collab.activity.invalidAgent')}
          extra={
            <Button type="primary" onClick={() => history.push(ROUTES.COLLAB)}>
              {t('collab.activity.back')}
            </Button>
          }
        />
      </div>
    );
  }

  if (!canRead) {
    return (
      <div className="page-surface collab-activity-page">
        <Button type="text" icon={<ArrowLeftOutlined />} onClick={backToCollab}>
          {t('collab.activity.back')}
        </Button>
        <Result
          status="403"
          title={t('collab.activity.noPermission')}
          extra={
            <Button type="primary" onClick={backToCollab}>
              {t('collab.activity.back')}
            </Button>
          }
        />
      </div>
    );
  }

  if (detailQuery.isLoading) {
    return (
      <div className="page-surface collab-activity-page">
        <Button type="text" icon={<ArrowLeftOutlined />} onClick={backToCollab}>
          {t('collab.activity.back')}
        </Button>
        <div className="loading-block">
          <Spin />
        </div>
      </div>
    );
  }

  if (detailQuery.isError || !agent) {
    const errorText = detailQuery.isError
      ? resolveActivityError(
          intl,
          detailQuery.error,
          'collab.activity.loadFailed',
        )
      : t('collab.activity.agentNotFound');
    return (
      <div className="page-surface collab-activity-page">
        <Button type="text" icon={<ArrowLeftOutlined />} onClick={backToCollab}>
          {t('collab.activity.back')}
        </Button>
        <Result
          status="warning"
          title={t('collab.activity.loadFailed')}
          subTitle={errorText}
          extra={
            <Button type="primary" onClick={() => void detailQuery.refetch()}>
              {t('common.retry')}
            </Button>
          }
        />
      </div>
    );
  }

  const agentType = agent.agentType || SUPER_AGENT_TYPE.CLOUD;
  const agentStatus = agent.status || SUPER_AGENT_STATUS.ARCHIVED;
  const archived = agentStatus === SUPER_AGENT_STATUS.ARCHIVED;
  const active = agentStatus === SUPER_AGENT_STATUS.ACTIVE;
  const position = agentPositionLabel(agent, intl.locale === 'en-US');
  const routerInstance = instancesQuery.data?.routerInstance;
  const workerInstance = instancesQuery.data?.workerInstance;
  const instanceRows: Array<{
    key: string;
    label: string;
    instance?: SuperAgentInstanceLite | null;
  }> = [
    {
      key: 'router',
      label: t('collab.activity.router'),
      instance: routerInstance,
    },
    {
      key: 'worker',
      label: t('collab.activity.worker'),
      instance: workerInstance,
    },
  ];
  const modelLabel = (instance?: SuperAgentInstanceLite | null) => {
    if (!instance) return null;
    const routeId = instance.modelRouteId;
    const route = routeId != null ? routeById.get(Number(routeId)) : undefined;
    return (
      routeLabel(route) ||
      (routeId != null ? `#${routeId}` : t('collab.activity.modelUnset'))
    );
  };

  const openInstanceDetail = (
    roleLabel: string,
    instance?: SuperAgentInstanceLite | null,
  ) => {
    if (!instance?.id) return;
    setInstanceDetail({ roleLabel, instance });
  };

  const filterOptions = [
    {
      value: WORK_ITEM_FILTER_ALL_VALUE,
      label: t('collab.activity.filterAll'),
    },
    ...WORK_ITEM_FILTER_STATUSES.map((status) => ({
      value: status,
      label: t(workItemStatusLabelKey(status)),
    })),
  ];

  const renderWorkItemCard = (item: WorkItem) => {
    const titleText = item.title || item.goal || `#${item.id}`;
    const summaryText =
      item.summary || (item.goal && item.goal !== item.title ? item.goal : '');
    return (
      <article
        key={item.id}
        className="collab-work-item-card"
        data-row-id={item.id}
      >
        <div className="collab-work-item-main">
          <div className="collab-work-item-head">
            <TagPill tone={workItemStatusTone(item.status)}>
              {t(workItemStatusLabelKey(item.status))}
            </TagPill>
            <div className="collab-work-item-title" title={titleText}>
              {titleText}
            </div>
            <span className="collab-work-item-id">#{item.id}</span>
          </div>
          <div
            className={`collab-work-item-summary ${summaryText ? '' : 'faint'}`}
            title={summaryText || undefined}
          >
            {summaryText || '-'}
          </div>
          <div className="collab-work-item-meta">
            <span>
              <span className="faint">{t('collab.activity.col.attempt')}</span>{' '}
              {item.attempt ?? '-'}
            </span>
            <span>
              <span className="faint">
                {t('collab.activity.col.workerSession')}
              </span>{' '}
              {item.workerSessionId != null ? `#${item.workerSessionId}` : '-'}
            </span>
            <span>
              <span className="faint">
                {t('collab.activity.col.lastProgress')}
              </span>{' '}
              {formatActivityTime(item.lastProgressAt)}
            </span>
          </div>
        </div>
        <div className="collab-work-item-actions">
          <Button
            size="small"
            type="text"
            className="collab-link-btn"
            onClick={() => setWorkItemDetail(item)}
          >
            {t('collab.activity.viewDetail')}
          </Button>
        </div>
      </article>
    );
  };

  const workItemsError = workItemsQuery.isError
    ? resolveActivityError(
        intl,
        workItemsQuery.error,
        'collab.activity.loadFailed',
      )
    : null;

  return (
    <div className="page-surface collab-activity-page">
      <div className="collab-activity-shell">
        <div className="collab-activity-head">
          <Button
            type="text"
            icon={<ArrowLeftOutlined />}
            className="collab-activity-back"
            aria-label={t('collab.activity.back')}
            title={t('collab.activity.back')}
            onClick={backToCollab}
          />
          <CollabAvatar name={agent.name || ''} shape="square" size="lg" />
          <div className="collab-activity-head-main">
            <div className="collab-activity-name">
              {agent.name || t('collab.untitledAvatar')}
            </div>
            <div className="collab-activity-tags">
              <TagPill tone={AGENT_TYPE_TONES[agentType] || 'default'}>
                {t(
                  AGENT_TYPE_LABEL_KEYS[agentType] ||
                    'collab.agentType.unknown',
                )}
              </TagPill>
              <TagPill tone={AGENT_STATUS_TONES[agentStatus] || 'default'}>
                {t(
                  AGENT_STATUS_LABEL_KEYS[agentStatus] ||
                    'collab.agentStatus.unknown',
                )}
              </TagPill>
              {position ? <TagPill tone="purple">{position}</TagPill> : null}
            </div>
          </div>
          <div className="collab-activity-head-actions">
            <Button
              type="primary"
              icon={<MessageOutlined />}
              loading={startingChat}
              disabled={!active}
              onClick={() => void openChat()}
            >
              {t('collab.activity.openChat')}
            </Button>
            {!isLocal ? (
              <Button
                icon={<ExperimentOutlined />}
                disabled={archived}
                onClick={() => history.push(ROUTES.AVATAR_TRAINING(agentId))}
              >
                {t('collab.training.mode')}
              </Button>
            ) : null}
            <Button
              icon={<ReloadOutlined />}
              loading={detailQuery.isFetching || workItemsQuery.isFetching}
              onClick={refreshAll}
            >
              {t('common.refresh')}
            </Button>
          </div>
        </div>

        {isLocal ? (
          <div className="color-card">
            <Result
              status="info"
              title={t('collab.activity.localUnsupported')}
              extra={
                <Button type="primary" onClick={backToCollab}>
                  {t('collab.activity.back')}
                </Button>
              }
            />
          </div>
        ) : (
          <>
            <div className="color-card collab-activity-instances">
              <div className="section-title">
                <span>{t('collab.activity.instances')}</span>
                <TagPill tone="blue">{t('collab.builtin')}</TagPill>
              </div>
              <p className="collab-activity-hint">
                {t('collab.activity.instancesHint')}
              </p>
              <div className="collab-activity-instance-grid">
                {instanceRows.map((row) => (
                  <div className="collab-activity-instance-card" key={row.key}>
                    <div className="collab-activity-instance-head">
                      <span className="collab-activity-instance-role">
                        {row.label}
                      </span>
                      <TagPill tone="blue">{t('collab.builtin')}</TagPill>
                    </div>
                    {row.instance ? (
                      <>
                        <div className="collab-activity-instance-name">
                          {row.instance.name || `#${row.instance.id}`}
                        </div>
                        <div className="collab-activity-instance-meta">
                          <span>
                            {t('collab.model')}: {modelLabel(row.instance)}
                          </span>
                          <TagPill
                            tone={
                              row.instance.status === COMMON_STATUS.ACTIVE
                                ? 'green'
                                : 'default'
                            }
                          >
                            {intl.formatMessage({
                              id: `status.value.${
                                row.instance.status || COMMON_STATUS.UNKNOWN
                              }`,
                            })}
                          </TagPill>
                        </div>
                        <div className="collab-activity-instance-actions">
                          <Button
                            size="small"
                            type="text"
                            className="collab-link-btn"
                            onClick={() =>
                              openInstanceDetail(row.label, row.instance)
                            }
                          >
                            {t('collab.activity.viewDetail')}
                          </Button>
                        </div>
                      </>
                    ) : (
                      <div className="faint">
                        {instancesQuery.isLoading
                          ? t('common.loading')
                          : t('collab.activity.instanceMissing')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="color-card collab-activity-work-items">
              <div className="section-title">
                <span>{t('collab.activity.workItems')}</span>
                <Select
                  size="small"
                  style={{ width: 180 }}
                  value={statusFilter}
                  aria-label={t('collab.activity.filterLabel')}
                  options={filterOptions}
                  onChange={(value: string) => {
                    setStatusFilter(value || WORK_ITEM_FILTER_ALL_VALUE);
                    setPage(PAGINATION.DEFAULT_PAGE);
                  }}
                />
              </div>
              <p className="collab-activity-hint">
                {t('collab.activity.workItemsHint')}
              </p>
              {workItemsError ? (
                <div className="empty-block">
                  <div className="readonly-session-error">{workItemsError}</div>
                  <Button
                    size="small"
                    style={{ marginTop: 8 }}
                    onClick={() => void workItemsQuery.refetch()}
                  >
                    {t('common.retry')}
                  </Button>
                </div>
              ) : workItemsQuery.isLoading ? (
                <div className="loading-block">
                  <Spin />
                </div>
              ) : (
                <>
                  {workItems.length ? (
                    <div
                      className={`collab-work-item-list ${
                        workItemsQuery.isFetching ? 'is-fetching' : ''
                      }`}
                    >
                      {workItems.map(renderWorkItemCard)}
                    </div>
                  ) : (
                    <div className="collab-activity-empty">
                      {t(
                        statusFilter
                          ? 'collab.activity.emptyFiltered'
                          : 'collab.activity.empty',
                      )}
                    </div>
                  )}
                  <BackendPagination
                    page={page}
                    pageSize={PAGINATION.COMPACT_PAGE_SIZE}
                    total={workItemTotal}
                    onChange={(next) => setPage(next)}
                  />
                </>
              )}
            </div>
          </>
        )}
      </div>

      <BuiltinInstanceDetailDrawer
        open={Boolean(instanceDetail)}
        instance={instanceDetail?.instance ?? null}
        roleLabel={instanceDetail?.roleLabel ?? ''}
        modelLabel={
          instanceDetail
            ? (modelLabel(instanceDetail.instance) ?? undefined)
            : undefined
        }
        onClose={() => setInstanceDetail(null)}
      />
      <WorkItemDetailDrawer
        agentId={agentId}
        item={workItemDetail}
        workerInstanceName={workerInstance?.name}
        routerInstanceName={routerInstance?.name}
        onClose={() => setWorkItemDetail(null)}
      />
    </div>
  );
}
