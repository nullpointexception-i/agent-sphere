import { useCallback, useEffect, useState } from 'react';
import { TIMING } from '@/constants/timing';
import { agentApi } from '@/services/agentSphere/api';
import type { PendingApproval } from '@/services/agentSphere/superAgent';
import { superAgentApi } from '@/services/agentSphere/superAgent';
import { getDesktopBridge } from '@/utils/desktopBridge';
import { useOptionalImStream } from '../chat/ImStreamProvider';

/**
 * Pending approvals for the inbox bell.
 *
 * <p>Cloud L2 approvals and desktop-local approvals live in the same backend
 * table; the bell must count both so a desktop approval cannot be missed.
 */
export function usePendingApprovals() {
  const [items, setItems] = useState<PendingApproval[]>([]);
  const [localCount, setLocalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const stream = useOptionalImStream();

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const [cloud, desktop] = await Promise.all([
        superAgentApi.pendingApprovals().catch(() => []),
        agentApi.approvals
          .list({ status: 'PENDING', source: 'DESKTOP' })
          .catch(() => []),
      ]);
      setItems(Array.isArray(cloud) ? cloud : []);
      setLocalCount(Array.isArray(desktop) ? desktop.length : 0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    const bridge = getDesktopBridge();
    const off = bridge?.approvals.onRequest(() => {
      void reload();
    });
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void reload();
    }, TIMING.APPROVAL_INBOX_POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      off?.();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [reload]);

  // Server push over the workspace user stream; the 10s poll stays as a fallback.
  useEffect(() => {
    if (stream?.event?.type === 'approval_changed') {
      void reload();
    }
  }, [stream?.event?.nonce, stream?.event?.type, reload]);

  return {
    items,
    loading,
    reload,
    localCount,
    count: items.length + localCount,
  };
}
