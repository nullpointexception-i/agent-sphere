import type { QueryClient } from '@tanstack/react-query';
import { timelineQueryKey } from '@/features/chat/hooks/useSessionTimeline';
import { tenantQueryKey } from '@/utils/queryKeys';

export interface NewSessionSeed {
  id: number;
  title: string;
  agentInstanceId: number;
  [key: string]: unknown;
}

/**
 * A freshly created session has an empty timeline. Seed both caches before
 * navigating so the chat shell does not pass through welcome/loading flashes.
 */
export function seedNewSessionCaches(
  queryClient: QueryClient,
  tenantId: number,
  session: NewSessionSeed,
): void {
  const id = Number(session.id);
  if (!Number.isFinite(id) || id <= 0) return;
  queryClient.setQueryData(tenantQueryKey(tenantId, 'session-detail', id), {
    ...session,
    id,
    agentInstanceId: Number(session.agentInstanceId),
  });
  queryClient.setQueryData(timelineQueryKey(tenantId, id), {
    pages: [
      {
        rows: [],
        hasMore: false,
        oldestSeq: null,
        newestSeq: null,
      },
    ],
    pageParams: [undefined],
  });
}
