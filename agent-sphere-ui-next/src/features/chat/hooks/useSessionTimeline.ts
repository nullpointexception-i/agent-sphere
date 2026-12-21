import {
  type InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useMemo, useRef } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { useTenantId } from '@/hooks/useTenantId';
import {
  flattenTimelinePages,
  highestTimelineSeq,
  mergeTimelinePages,
  type TimelinePage,
  type TimelineRow,
} from '@/models/timeline';
import { sessionApi } from '@/services/agentSphere/sessions';
import { tenantQueryKey } from '@/utils/queryKeys';
import { CHAT_TIMELINE_REFRESH_MAX_ROUNDS } from '../constants';

export function timelineQueryKey(
  tenantId: number | null | undefined,
  sessionId?: number,
) {
  return tenantQueryKey(tenantId, 'session-timeline', sessionId);
}

function finiteSeq(row: TimelineRow | null | undefined): number | null {
  if (row?.seq === null || row?.seq === undefined) return null;
  const value = Number(row.seq);
  return Number.isFinite(value) ? value : null;
}

function refreshTokenKey(tenantId: number, sessionId: number): string {
  return `${tenantId}:${sessionId}`;
}

export function useSessionTimeline(sessionId?: number) {
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const tenantIdRef = useRef(tenantId);
  tenantIdRef.current = tenantId;
  const refreshTokensRef = useRef(new Map<string, number>());

  const query = useInfiniteQuery({
    queryKey: timelineQueryKey(tenantId, sessionId),
    queryFn: ({ pageParam, signal }) =>
      sessionApi.timeline(
        sessionId as number,
        {
          limit: PAGINATION.TIMELINE_PAGE_SIZE,
          beforeSeq: pageParam,
        },
        { signal },
      ),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (lastPage: TimelinePage) =>
      lastPage?.hasMore && lastPage?.oldestSeq != null
        ? Number(lastPage.oldestSeq)
        : undefined,
    enabled: Boolean(sessionId),
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  const rows = useMemo(
    () => flattenTimelinePages((query.data?.pages ?? []) as TimelinePage[]),
    [query.data?.pages],
  );

  const refresh = useCallback(
    async (targetSessionId?: number) => {
      const id = targetSessionId ?? sessionId;
      if (!id) return;
      const requestTenantId = tenantId;
      const key = timelineQueryKey(requestTenantId, id);
      const tokenKey = refreshTokenKey(requestTenantId, id);
      const token = (refreshTokensRef.current.get(tokenKey) ?? 0) + 1;
      refreshTokensRef.current.set(tokenKey, token);
      try {
        const latestPage = (await sessionApi.timeline(id, {
          limit: PAGINATION.TIMELINE_PAGE_SIZE,
        })) as TimelinePage | null;
        if (tenantIdRef.current !== requestTenantId) return;
        const fetched = new Map<number, TimelineRow>();
        for (const row of latestPage?.rows ?? []) {
          const seq = finiteSeq(row);
          if (seq != null) fetched.set(seq, row);
        }

        const existing =
          queryClient.getQueryData<InfiniteData<TimelinePage>>(key);
        const existingRows = existing
          ? flattenTimelinePages(existing.pages)
          : [];
        const newestSeq = highestTimelineSeq(existingRows);
        if (newestSeq != null) {
          let cursor = newestSeq;
          for (
            let round = 0;
            round < CHAT_TIMELINE_REFRESH_MAX_ROUNDS;
            round += 1
          ) {
            const page = (await sessionApi.timeline(id, {
              afterSeq: cursor,
              limit: PAGINATION.TIMELINE_PAGE_SIZE,
            })) as TimelinePage | null;
            if (tenantIdRef.current !== requestTenantId) return;
            const pageRows = Array.isArray(page?.rows) ? page.rows : [];
            for (const row of pageRows) {
              const seq = finiteSeq(row);
              if (seq != null) fetched.set(seq, row);
            }
            if (!page?.hasMore || !pageRows.length) break;
            const nextCursor = highestTimelineSeq(pageRows);
            if (nextCursor == null || nextCursor <= cursor) break;
            cursor = nextCursor;
          }
        }

        if (tenantIdRef.current !== requestTenantId) return;
        if (refreshTokensRef.current.get(tokenKey) !== token) return;
        const incoming = [...fetched.values()];
        if (!existing) {
          const page: TimelinePage = {
            ...(latestPage ?? {}),
            rows: incoming,
          };
          queryClient.setQueryData<InfiniteData<TimelinePage>>(key, {
            pages: [page],
            pageParams: [undefined],
          });
          return;
        }
        queryClient.setQueryData<InfiniteData<TimelinePage>>(key, (old) =>
          old
            ? {
                ...old,
                pages: mergeTimelinePages(old.pages, incoming),
              }
            : old,
        );
      } catch {
        // Keep the currently rendered timeline when a live refresh fails.
      }
    },
    [queryClient, sessionId, tenantId],
  );

  return { query, rows, refresh };
}
