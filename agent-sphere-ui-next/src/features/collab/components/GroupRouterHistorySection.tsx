import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { SessionViewerDrawer } from '@/features/chat/components/SessionViewerDrawer';
import type { ReadOnlyTimelineLoader } from '@/features/chat/components/ReadOnlySessionViewer';
import { imApi } from '@/services/agentSphere/im';
import { ApiError, toErrorMessage } from '@/services/http';

type LookupState = 'idle' | 'loading' | 'empty' | 'unavailable' | 'error';

interface GroupRouterHistorySectionProps {
  canManage: boolean;
  conversationId?: number;
  groupTitle?: string;
}

export function GroupRouterHistorySection({
  canManage,
  conversationId,
  groupTitle,
}: GroupRouterHistorySectionProps) {
  const intl = useIntl();
  const t = (id: string) => intl.formatMessage({ id });
  const [lookupState, setLookupState] = useState<LookupState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [routerSessionId, setRouterSessionId] = useState<number | null>(null);
  const [routerInstanceName, setRouterInstanceName] = useState<
    string | undefined
  >(undefined);

  const timelineLoader = useMemo<ReadOnlyTimelineLoader | undefined>(() => {
    if (conversationId == null || routerSessionId == null) return undefined;
    return (request) =>
      imApi.groupRouterTimeline(
        conversationId,
        {
          beforeSeq: request.beforeSeq,
          limit: request.limit,
        },
        { signal: request.signal },
      );
  }, [conversationId, routerSessionId]);

  useEffect(() => {
    setLookupState('idle');
    setErrorMessage(null);
    setViewerOpen(false);
    setRouterSessionId(null);
    setRouterInstanceName(undefined);
  }, [conversationId]);

  if (!canManage) return null;

  const openGroupRouterHistory = async () => {
    if (lookupState === 'loading') return;
    setErrorMessage(null);
    if (conversationId == null) {
      setLookupState('unavailable');
      return;
    }
    setLookupState('loading');
    try {
      const session = await imApi.groupRouterSession(conversationId);
      if (!session || session.id == null) {
        setLookupState('empty');
        return;
      }
      setRouterSessionId(Number(session.id));
      setRouterInstanceName(
        typeof session.agentInstanceName === 'string'
          ? session.agentInstanceName
          : undefined,
      );
      setViewerOpen(true);
      setLookupState('idle');
    } catch (error) {
      setLookupState('error');
      if (error instanceof ApiError && error.status === 403) {
        setErrorMessage(t('collab.groupRouterNoPermission'));
      } else {
        setErrorMessage(
          toErrorMessage(error, t('collab.groupRouterLoadFailed')),
        );
      }
    }
  };

  return (
    <section className="collab-setting-section">
      <div className="collab-setting-label">
        {t('collab.groupRouterHistory')}
      </div>
      <div className="collab-setting-hint">
        {t('collab.groupRouterHistoryHint')}
      </div>
      <div className="collab-setting-actions">
        <Button
          loading={lookupState === 'loading'}
          onClick={() => void openGroupRouterHistory()}
        >
          {t('collab.groupRouterOpen')}
        </Button>
      </div>
      {lookupState === 'empty' ? (
        <div className="collab-setting-hint" role="status">
          {t('collab.groupRouterEmpty')}
        </div>
      ) : null}
      {lookupState === 'unavailable' ? (
        <div className="collab-setting-hint" role="status">
          {t('collab.groupRouterUnavailable')}
        </div>
      ) : null}
      {lookupState === 'error' && errorMessage ? (
        <div className="collab-setting-error" role="alert">
          {errorMessage}
        </div>
      ) : null}
      <SessionViewerDrawer
        open={viewerOpen}
        onClose={() => setViewerOpen(false)}
        title={t('collab.groupRouterSessionTitle')}
        roleLabel={t('collab.groupRouterRole')}
        instanceName={routerInstanceName || groupTitle || undefined}
        sessionId={routerSessionId}
        loadTimeline={timelineLoader}
        cacheKey={
          routerSessionId != null
            ? ['group-router-session', conversationId, routerSessionId]
            : undefined
        }
        emptyTextId="collab.groupRouterEmpty"
      />
    </section>
  );
}
