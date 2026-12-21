import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useRef } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { useTenantId } from '@/hooks/useTenantId';
import { imApi } from '@/services/agentSphere/im';
import { COLLAB_QUERY_KEYS, IM_MESSAGE_CATCH_UP_MAX_PAGES } from '../constants';
import {
  flattenMessagePages,
  type ImMessage,
  type ImMessagePage,
  type InfiniteMessagesData,
  maxSeqOfMessagePages,
  maxSeqOfMessages,
  mergeIncomingIntoNewestPage,
  recallMessageInData,
} from '../model';

export function useImMessages(conversationId?: number) {
  const queryClient = useQueryClient();
  const tenantId = useTenantId();
  const conversationIdRef = useRef(conversationId);
  conversationIdRef.current = conversationId;
  const tenantIdRef = useRef(tenantId);
  tenantIdRef.current = tenantId;
  const catchUpStateRef = useRef({ running: false, pending: false });

  const messagesQuery = useInfiniteQuery({
    queryKey: COLLAB_QUERY_KEYS.messages(tenantId, conversationId),
    queryFn: ({ pageParam }) =>
      imApi.messages(conversationId as number, {
        limit: PAGINATION.IM_PAGE_SIZE,
        beforeSeq: pageParam,
      }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (lastPage) =>
      lastPage?.hasMore && lastPage?.nextBeforeSeq != null
        ? Number(lastPage.nextBeforeSeq)
        : undefined,
    enabled: Boolean(conversationId),
  });

  const messages = useMemo(
    () =>
      flattenMessagePages(
        messagesQuery.data?.pages as ImMessagePage[] | undefined,
      ),
    [messagesQuery.data],
  );

  const appendMessage = useCallback(
    (message: ImMessage) => {
      if (!conversationId || !message) return;
      const key = COLLAB_QUERY_KEYS.messages(tenantId, conversationId);
      const current = queryClient.getQueryData<InfiniteMessagesData>(key);
      if (!current?.pages?.length) {
        void queryClient.invalidateQueries({ queryKey: key });
        return;
      }
      queryClient.setQueryData<InfiniteMessagesData>(key, (previous) =>
        previous ? mergeIncomingIntoNewestPage(previous, [message]) : previous,
      );
    },
    [conversationId, queryClient, tenantId],
  );

  const applyRecall = useCallback(
    (messageId: number) => {
      if (!conversationId) return;
      const key = COLLAB_QUERY_KEYS.messages(tenantId, conversationId);
      queryClient.setQueryData<InfiniteMessagesData>(key, (previous) =>
        previous ? recallMessageInData(previous, messageId) : previous,
      );
    },
    [conversationId, queryClient, tenantId],
  );

  const resetMessages = useCallback(() => {
    if (!conversationId) return;
    void queryClient.resetQueries({
      queryKey: COLLAB_QUERY_KEYS.messages(tenantId, conversationId),
    });
  }, [conversationId, queryClient, tenantId]);

  const runCatchUp = useCallback(async () => {
    const activeId = conversationIdRef.current;
    if (!activeId) return;
    const requestTenantId = tenantIdRef.current;
    const key = COLLAB_QUERY_KEYS.messages(requestTenantId, activeId);
    const current = queryClient.getQueryData<InfiniteMessagesData>(key);
    if (!current?.pages?.length) return;
    const newestSeq = maxSeqOfMessagePages(current.pages);
    if (newestSeq === undefined) {
      await queryClient.invalidateQueries({ queryKey: key });
      return;
    }
    let afterSeq = newestSeq;
    for (let index = 0; index < IM_MESSAGE_CATCH_UP_MAX_PAGES; index += 1) {
      const page = await imApi.messages(activeId, {
        limit: PAGINATION.IM_PAGE_SIZE,
        afterSeq,
      });
      if (tenantIdRef.current !== requestTenantId) return;
      const rows = (page?.rows ?? []) as ImMessage[];
      if (rows.length) {
        queryClient.setQueryData<InfiniteMessagesData>(key, (previous) =>
          previous ? mergeIncomingIntoNewestPage(previous, rows) : previous,
        );
        const nextSeq = maxSeqOfMessages(rows);
        if (nextSeq !== undefined) afterSeq = nextSeq;
      }
      if (!page?.hasMore) return;
    }
    if (tenantIdRef.current !== requestTenantId) return;
    await queryClient.resetQueries({ queryKey: key });
  }, [queryClient]);

  const catchUpNewer = useCallback(async () => {
    const state = catchUpStateRef.current;
    if (state.running) {
      state.pending = true;
      return;
    }
    state.running = true;
    try {
      do {
        state.pending = false;
        await runCatchUp();
      } while (state.pending);
    } finally {
      state.running = false;
    }
  }, [runCatchUp]);

  return {
    messagesQuery,
    messages,
    appendMessage,
    applyRecall,
    catchUpNewer,
    resetMessages,
  };
}
