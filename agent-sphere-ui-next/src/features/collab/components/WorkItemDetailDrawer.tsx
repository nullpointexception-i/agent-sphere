import { useQuery } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { Button, Drawer, Spin } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { TagPill } from '@/components/ui/TagPill';
import type { ReadOnlyTimelineLoader } from '@/features/chat/components/ReadOnlySessionViewer';
import { SessionViewerDrawer } from '@/features/chat/components/SessionViewerDrawer';
import { useTenantId } from '@/hooks/useTenantId';
import { superAgentApi, type WorkItem } from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import { desktopOverlayClassName } from '@/utils/runtimeEnv';
import { COLLAB_QUERY_KEYS } from '../constants';
import {
  formatActivityTime,
  workItemStatusLabelKey,
  workItemStatusTone,
} from '../model';

interface WorkItemDetailDrawerProps {
  agentId?: number;
  item: WorkItem | null;
  workerInstanceName?: string;
  routerInstanceName?: string;
  onClose: () => void;
}

export function WorkItemDetailDrawer({
  agentId,
  item,
  workerInstanceName,
  routerInstanceName,
  onClose,
}: WorkItemDetailDrawerProps) {
  const intl = useIntl();
  const tenantId = useTenantId();
  const t = (id: string) => intl.formatMessage({ id });
  const [workerOpen, setWorkerOpen] = useState(false);
  const [routerOpen, setRouterOpen] = useState(false);
  const itemId = item?.id;
  const open = Boolean(item);

  useEffect(() => {
    setWorkerOpen(false);
    setRouterOpen(false);
  }, [itemId, open]);

  const detailQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.workItemDetail(tenantId, agentId, itemId),
    queryFn: () =>
      superAgentApi.workItemDetail(agentId as number, itemId as number),
    enabled: open && Boolean(agentId) && Boolean(itemId),
  });
  const detail = detailQuery.data ?? item;
  const workerTimelineLoader = useMemo<
    ReadOnlyTimelineLoader | undefined
  >(() => {
    if (!agentId || !itemId) return undefined;
    return (request) =>
      superAgentApi.workItemTimeline(
        agentId,
        itemId,
        { beforeSeq: request.beforeSeq, limit: request.limit },
        { signal: request.signal },
      );
  }, [agentId, itemId]);

  const rows = [
    {
      label: t('collab.activity.workItemId'),
      value: detail ? `#${detail.id}` : '-',
    },
    {
      label: t('collab.activity.col.status'),
      value: detail?.status ? (
        <TagPill tone={workItemStatusTone(detail.status)}>
          {t(workItemStatusLabelKey(detail.status))}
        </TagPill>
      ) : (
        '-'
      ),
    },
    {
      label: t('collab.activity.col.attempt'),
      value: detail?.attempt ?? '-',
    },
    {
      label: t('collab.activity.col.lastProgress'),
      value: formatActivityTime(detail?.lastProgressAt),
    },
    {
      label: t('collab.activity.workerSession'),
      value:
        detail?.workerSessionId != null ? `#${detail.workerSessionId}` : '-',
    },
    {
      label: t('collab.activity.routerSession'),
      value:
        detail?.routerSessionId != null ? `#${detail.routerSessionId}` : '-',
    },
  ];

  return (
    <>
      <Drawer
        open={open}
        width={640}
        onClose={onClose}
        destroyOnHidden
        rootClassName={desktopOverlayClassName(
          'collab-work-item-detail-drawer',
        )}
        title={t('collab.activity.workItemDetailTitle')}
      >
        {detailQuery.isLoading ? (
          <div className="loading-block">
            <Spin />
          </div>
        ) : detailQuery.isError ? (
          <div className="readonly-session-error">
            {toErrorMessage(detailQuery.error, t('collab.activity.loadFailed'))}
            <Button
              size="small"
              style={{ marginTop: 8 }}
              onClick={() => void detailQuery.refetch()}
            >
              {t('common.retry')}
            </Button>
          </div>
        ) : detail ? (
          <div className="collab-work-item-detail">
            <div className="collab-activity-hint">
              {t('collab.activity.workItemReadOnlyHint')}
            </div>
            <div className="collab-work-item-detail-title">
              {detail.title || detail.goal || `#${detail.id}`}
            </div>
            {detail.goal && detail.goal !== detail.title ? (
              <div className="collab-work-item-detail-block">
                <span className="collab-work-item-detail-label">
                  {t('collab.activity.goal')}
                </span>
                <p>{detail.goal}</p>
              </div>
            ) : null}
            <dl className="collab-instance-detail-grid">
              {rows.map((row) => (
                <div className="collab-instance-detail-row" key={row.label}>
                  <dt>{row.label}</dt>
                  <dd>{row.value}</dd>
                </div>
              ))}
            </dl>
            {detail.summary ? (
              <div className="collab-work-item-detail-block">
                <span className="collab-work-item-detail-label">
                  {t('collab.activity.col.summary')}
                </span>
                <p>{detail.summary}</p>
              </div>
            ) : null}
            <div className="collab-work-item-detail-actions">
              {detail.workerSessionId != null ? (
                <Button size="small" onClick={() => setWorkerOpen(true)}>
                  {t('collab.activity.viewTimeline')}
                </Button>
              ) : null}
              {detail.routerSessionId != null ? (
                <Button size="small" onClick={() => setRouterOpen(true)}>
                  {t('collab.activity.viewRouterSession')}
                </Button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Drawer>
      <SessionViewerDrawer
        open={workerOpen}
        onClose={() => setWorkerOpen(false)}
        title={t('collab.activity.workerSessionTitle')}
        roleLabel={t('collab.activity.workerRole')}
        instanceName={workerInstanceName}
        sessionId={detail?.workerSessionId ?? null}
        cacheKey={
          item && detail?.workerSessionId != null
            ? ['work-item-timeline', agentId, item.id]
            : undefined
        }
        loadTimeline={workerTimelineLoader}
        approvalContext={
          agentId && item
            ? { superAgentId: agentId, workItemId: item.id }
            : undefined
        }
        emptyTextId="chat.readOnlyViewer.empty"
      />
      <SessionViewerDrawer
        open={routerOpen}
        onClose={() => setRouterOpen(false)}
        title={t('collab.activity.routerSessionTitle')}
        roleLabel={t('collab.activity.routerRole')}
        instanceName={routerInstanceName}
        sessionId={detail?.routerSessionId ?? null}
        cacheKey={
          item && detail?.routerSessionId != null
            ? ['router-session', agentId, item.id, detail.routerSessionId]
            : undefined
        }
        approvalContext={
          agentId && item
            ? { superAgentId: agentId, workItemId: item.id }
            : undefined
        }
        emptyTextId="chat.readOnlyViewer.empty"
      />
    </>
  );
}
