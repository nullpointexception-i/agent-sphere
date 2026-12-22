import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import { useState } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { SESSION_LIST_SCOPE } from '@/constants/status';
import { SessionViewerDrawer } from '@/features/chat/components/SessionViewerDrawer';
import { sessionApi } from '@/services/agentSphere/sessions';
import { ApiError, toErrorMessage } from '@/services/http';
import { findGroupRouterSession } from '../model';

type LookupState = 'idle' | 'loading' | 'empty' | 'unavailable' | 'error';

interface GroupRouterHistorySectionProps {
  canManage: boolean;
  threadId?: number;
  groupTitle?: string;
}

export function GroupRouterHistorySection({
  canManage,
  threadId,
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

  if (!canManage) return null;

  const openGroupRouterHistory = async () => {
    if (lookupState === 'loading') return;
    setErrorMessage(null);
    if (threadId == null) {
      setLookupState('unavailable');
      return;
    }
    setLookupState('loading');
    try {
      const rows = await sessionApi.list({
        scope: SESSION_LIST_SCOPE.GROUP,
        threadId,
        limit: PAGINATION.COMPACT_PAGE_SIZE,
      });
      const session = findGroupRouterSession(rows);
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
        cacheKey={
          routerSessionId != null
            ? ['group-router-session', routerSessionId]
            : undefined
        }
        emptyTextId="collab.groupRouterEmpty"
      />
    </section>
  );
}
