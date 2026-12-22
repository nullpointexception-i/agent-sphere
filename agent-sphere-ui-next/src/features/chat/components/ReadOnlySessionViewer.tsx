import { CloseOutlined } from '@ant-design/icons';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Spin } from 'antd';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { DOCK_LAYOUT } from '@/constants/ui';
import type { ApprovalDecisionInput } from '@/features/chat/components/ApprovalCard';
import { ObservabilityDock } from '@/features/chat/components/ObservabilityDock';
import { ObservabilityToolbar } from '@/features/chat/components/ObservabilityToolbar';
import { useObservabilityDock } from '@/features/chat/hooks/useObservabilityDock';
import { useTenantId } from '@/hooks/useTenantId';
import {
  flattenTimelinePages,
  type TimelinePage,
  type TimelineRow,
  visibleTimelineRows,
} from '@/models/timeline';
import { superAgentApi } from '@/services/agentSphere/im';
import { instanceApi } from '@/services/agentSphere/instances';
import { modelApi } from '@/services/agentSphere/models';
import { sessionApi } from '@/services/agentSphere/sessions';
import { ApiError, toErrorMessage } from '@/services/http';
import { contextPercent, formatTokens } from '@/utils/format';
import { tenantQueryKey } from '@/utils/queryKeys';
import { Timeline } from './Timeline';

export interface ReadOnlyTimelineRequest {
  beforeSeq?: number;
  limit: number;
  signal?: AbortSignal;
}

export type ReadOnlyTimelineLoader = (
  params: ReadOnlyTimelineRequest,
) => Promise<TimelinePage>;

export interface ReadOnlyApprovalContext {
  superAgentId?: number;
  workItemId?: number;
}

export interface ReadOnlySessionViewerProps {
  sessionId?: number | null;
  loadTimeline?: ReadOnlyTimelineLoader;
  cacheKey?: readonly unknown[];
  title?: string;
  roleLabel?: string;
  instanceName?: string;
  emptyTextId?: string;
  onClose?: () => void;
  className?: string;
  approvalContext?: ReadOnlyApprovalContext;
}

const EMPTY_STREAMING = {};

function resolveViewerError(
  intl: ReturnType<typeof useIntl>,
  error: unknown,
): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return intl.formatMessage({ id: 'chat.readOnlyViewer.forbidden' });
    }
    if (error.status === 404) {
      return intl.formatMessage({ id: 'chat.readOnlyViewer.notFound' });
    }
  }
  return toErrorMessage(
    error,
    intl.formatMessage({ id: 'chat.readOnlyViewer.loadFailed' }),
  );
}

export function ReadOnlySessionViewer({
  sessionId,
  loadTimeline,
  cacheKey,
  title,
  roleLabel,
  instanceName,
  emptyTextId,
  onClose,
  className,
  approvalContext,
}: ReadOnlySessionViewerProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const tenantId = useTenantId();
  const resolvedTitle =
    title || intl.formatMessage({ id: 'chat.readOnlyViewer.title' });
  const readOnlyLabel = intl.formatMessage({
    id: 'chat.readOnlyViewer.readOnly',
  });

  const loader = useMemo<ReadOnlyTimelineLoader | undefined>(() => {
    if (loadTimeline) return loadTimeline;
    if (sessionId == null) return undefined;
    return (params) =>
      sessionApi.timeline(
        sessionId,
        { limit: params.limit, beforeSeq: params.beforeSeq },
        { signal: params.signal },
      ) as Promise<TimelinePage>;
  }, [loadTimeline, sessionId]);

  const resolvedCacheKey = cacheKey?.length
    ? JSON.stringify(cacheKey)
    : sessionId != null
      ? `session:${sessionId}`
      : 'custom';

  const queryKey = useMemo(
    () =>
      tenantQueryKey(tenantId, 'readonly-session-timeline', resolvedCacheKey),
    [resolvedCacheKey, tenantId],
  );

  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) =>
      loader!({
        beforeSeq: pageParam,
        limit: PAGINATION.TIMELINE_PAGE_SIZE,
        signal,
      }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (lastPage) =>
      lastPage?.hasMore && lastPage?.oldestSeq != null
        ? Number(lastPage.oldestSeq)
        : undefined,
    enabled: Boolean(loader),
    retry: false,
    staleTime: 0,
  });

  const rows = useMemo(
    () => flattenTimelinePages((query.data?.pages ?? []) as TimelinePage[]),
    [query.data?.pages],
  );
  const visibleRows = useMemo(() => visibleTimelineRows(rows), [rows]);
  const effectiveSessionId =
    sessionId != null && sessionId > 0 ? sessionId : undefined;
  const observability = useObservabilityDock();

  const usageQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-usage', effectiveSessionId),
    queryFn: ({ signal }) =>
      sessionApi.usage(effectiveSessionId as number, { signal }),
    enabled: Boolean(effectiveSessionId),
    retry: false,
    staleTime: 0,
  });
  const sessionDetailQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'readonly-session-detail',
      effectiveSessionId,
    ),
    queryFn: ({ signal }) =>
      sessionApi.get(effectiveSessionId as number, { signal }),
    enabled: Boolean(effectiveSessionId),
    retry: false,
    staleTime: 0,
  });
  const instanceDetailQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'readonly-session-instance',
      sessionDetailQuery.data?.agentInstanceId,
    ),
    queryFn: () =>
      instanceApi.get(Number(sessionDetailQuery.data?.agentInstanceId)),
    enabled: Boolean(sessionDetailQuery.data?.agentInstanceId),
    retry: false,
    staleTime: 0,
  });
  const routesQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'readonly-session-routes'),
    queryFn: ({ signal }) => modelApi.routes({}, { signal }),
    enabled: Boolean(instanceDetailQuery.data?.modelRouteId),
    retry: false,
    staleTime: 0,
  });
  const maxInputTokens = useMemo(() => {
    const routeId = instanceDetailQuery.data?.modelRouteId;
    if (routeId == null) return undefined;
    const route = (routesQuery.data ?? []).find(
      (item: any) => Number(item.id) === Number(routeId),
    );
    return route?.maxInputTokens;
  }, [instanceDetailQuery.data?.modelRouteId, routesQuery.data]);
  const contextPercentValue =
    contextPercent(usageQuery.data?.latestPromptTokens, maxInputTokens) || 0;
  const hasDock = Boolean(effectiveSessionId) && observability.tabs.length > 0;
  const approvalsEnabled = Boolean(approvalContext) && sessionId != null;
  const pendingApprovalsQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'readonly-session-pending-approvals',
      sessionId,
      approvalContext?.superAgentId,
      approvalContext?.workItemId,
    ),
    queryFn: ({ signal }) =>
      superAgentApi.pendingApprovals(
        {
          sessionId: sessionId ?? undefined,
          superAgentId: approvalContext?.superAgentId,
          workItemId: approvalContext?.workItemId,
        },
        { signal },
      ),
    enabled: approvalsEnabled,
    retry: false,
    staleTime: 0,
  });
  const pendingSignature = useMemo(
    () =>
      (pendingApprovalsQuery.data ?? [])
        .map((item) => item.approvalId)
        .sort()
        .join(','),
    [pendingApprovalsQuery.data],
  );
  const lastPendingSignatureRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (
      !approvalsEnabled ||
      pendingApprovalsQuery.isLoading ||
      pendingApprovalsQuery.isError
    ) {
      return;
    }
    const previous = lastPendingSignatureRef.current;
    lastPendingSignatureRef.current = pendingSignature;
    if (previous !== undefined && previous !== pendingSignature) {
      void query.refetch();
    }
  }, [
    approvalsEnabled,
    pendingApprovalsQuery.isError,
    pendingApprovalsQuery.isLoading,
    pendingSignature,
    query,
  ]);

  const handleResolveApproval = async (
    row: TimelineRow,
    decisions: ApprovalDecisionInput[],
  ) => {
    const approvalId = String(row?.content?.approvalId || '');
    if (!approvalId) return;
    try {
      await superAgentApi.resolveApproval(approvalId, decisions);
      message.success(intl.formatMessage({ id: 'chat.approvalSubmitted' }));
      await Promise.all([query.refetch(), pendingApprovalsQuery.refetch()]);
    } catch (error) {
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'chat.actionFailed' })),
      );
    }
  };

  let body: ReactNode;
  if (!loader) {
    body = (
      <div className="readonly-session-state">
        {intl.formatMessage({ id: 'chat.readOnlyViewer.invalid' })}
      </div>
    );
  } else if (query.isLoading) {
    body = (
      <div className="readonly-session-state">
        <Spin />
      </div>
    );
  } else if (query.isError) {
    body = (
      <div className="readonly-session-state error">
        <div className="readonly-session-error">
          {resolveViewerError(intl, query.error)}
        </div>
        <Button size="small" onClick={() => void query.refetch()}>
          {intl.formatMessage({ id: 'common.retry' })}
        </Button>
      </div>
    );
  } else if (!visibleRows.length) {
    body = (
      <div className="readonly-session-state readonly-session-empty">
        {intl.formatMessage({
          id: emptyTextId || 'chat.readOnlyViewer.empty',
        })}
        {query.hasNextPage ? (
          <Button
            size="small"
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {intl.formatMessage({ id: 'chat.loadEarlier' })}
          </Button>
        ) : null}
      </div>
    );
  } else {
    body = (
      <Timeline
        sessionId={effectiveSessionId}
        rows={rows}
        streaming={EMPTY_STREAMING}
        instanceName={instanceName}
        loading={false}
        hasEarlier={Boolean(query.hasNextPage)}
        loadingEarlier={query.isFetchingNextPage}
        onLoadEarlier={() => void query.fetchNextPage()}
        onResolveApproval={approvalsEnabled ? handleResolveApproval : undefined}
        readOnly
      />
    );
  }

  return (
    <section className={`readonly-session-viewer ${className || ''}`.trim()}>
      <header className="readonly-session-header">
        <div className="readonly-session-heading">
          <div className="readonly-session-title-row">
            <span className="readonly-session-title">{resolvedTitle}</span>
            {roleLabel ? <TagPill tone="purple">{roleLabel}</TagPill> : null}
            <TagPill tone="default">{readOnlyLabel}</TagPill>
          </div>
          <div className="readonly-session-meta">
            {instanceName ? (
              <span className="readonly-session-meta-item">
                {intl.formatMessage({ id: 'chat.readOnlyViewer.instance' })}:{' '}
                {instanceName}
              </span>
            ) : null}
            {sessionId != null ? (
              <span className="readonly-session-meta-item">
                {intl.formatMessage({ id: 'chat.readOnlyViewer.sessionId' })}: #
                {sessionId}
              </span>
            ) : null}
          </div>
        </div>
        <div className="readonly-session-actions">
          {effectiveSessionId ? (
            <ObservabilityToolbar
              tabs={observability.tabs}
              activeTab={observability.activeTab}
              contextPercent={contextPercentValue}
              tokenText={formatTokens(usageQuery.data?.latestPromptTokens)}
              onToggle={observability.toggleTab}
            />
          ) : null}
          {onClose ? (
            <button
              type="button"
              className="readonly-session-close"
              aria-label={intl.formatMessage({ id: 'common.close' })}
              title={intl.formatMessage({ id: 'common.close' })}
              onClick={onClose}
            >
              <CloseOutlined />
            </button>
          ) : null}
        </div>
      </header>
      <div className="readonly-session-content">
        <div className="readonly-session-body">{body}</div>
        {hasDock && effectiveSessionId ? (
          <aside className="readonly-session-dock">
            <ObservabilityDock
              sessionId={effectiveSessionId}
              tabs={observability.tabs}
              activeTab={observability.activeTab}
              width={DOCK_LAYOUT.DEFAULT_WIDTH}
              maxInputTokens={maxInputTokens}
              fill
              onTabChange={observability.setActiveTab}
              onCloseTab={observability.closeTab}
              onCloseAll={observability.closeAll}
            />
          </aside>
        ) : null}
      </div>
    </section>
  );
}
