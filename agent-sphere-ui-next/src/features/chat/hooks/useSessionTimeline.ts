import {
  type InfiniteData,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useMemo, useRef } from 'react';
import { PAGINATION } from '@/constants/pagination';
import {
  flattenTimelinePages,
  highestTimelineSeq,
  mergeTimelinePages,
  type TimelinePage,
  type TimelineRow,
} from '@/models/timeline';
import { sessionApi } from '@/services/agentSphere/sessions';
import { CHAT_TIMELINE_REFRESH_MAX_ROUNDS } from '../constants';

export function timelineQueryKey(sessionId?: number) {
  return ['session-timeline', sessionId] as const;
}

function finiteSeq(row: TimelineRow | null | undefined): number | null {
  if (row?.seq === null || row?.seq === undefined) return null;
  const value = Number(row.seq);
  return Number.isFinite(value) ? value : null;
}

export function useSessionTimeline(sessionId?: number) {
  const queryClient = useQueryClient();
  const refreshTokensRef = useRef(new Map<number, number>());

  const query = useInfiniteQuery({
    queryKey: timelineQueryKey(sessionId),
    queryFn: ({ pageParam }) =>
      sessionApi.timeline(sessionId as number, {
        limit: PAGINATION.TIMELINE_PAGE_SIZE,
        beforeSeq: pageParam,
      }),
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
      const key = timelineQueryKey(id);
      const token = (refreshTokensRef.current.get(id) ?? 0) + 1;
      refreshTokensRef.current.set(id, token);
      try {
        const latestPage = (await sessionApi.timeline(id, {
          limit: PAGINATION.TIMELINE_PAGE_SIZE,
        })) as TimelinePage | null;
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

        if (refreshTokensRef.current.get(id) !== token) return;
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
    [queryClient, sessionId],
  );

  return { query, rows, refresh };
}
