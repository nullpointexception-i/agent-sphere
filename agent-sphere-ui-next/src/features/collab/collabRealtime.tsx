import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
} from 'react';
import { TIMING } from '@/constants/timing';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import {
  applyAgentStreamEvent,
  finalizeAgentStream,
  resetAgentStream,
} from './agentStreamStore';
import {
  COLLAB_QUERY_KEYS,
  IM_MESSAGE_RESET_EVENTS,
  IM_SENDER_TYPE,
  IM_STREAM_EVENT,
  IM_STREAM_REFRESH_EVENTS,
} from './constants';
import { useImStream } from './hooks/useImStream';
import type { ImConversationPage, ImStreamEventPayload } from './model';

export interface CollabConversationStreamHandler {
  catchUp: () => void;
  reset: () => void;
  recall: (messageId: number) => void;
}

interface CollabRealtimeValue {
  subscribe: (
    conversationId: number,
    handler: CollabConversationStreamHandler,
  ) => () => void;
}

const CollabRealtimeContext = createContext<CollabRealtimeValue | undefined>(
  undefined,
);

export function CollabRealtimeProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const tenantId = useTenantId();
  const handlersRef = useRef(
    new Map<number, CollabConversationStreamHandler>(),
  );
  const pendingEventsRef = useRef<ImStreamEventPayload[]>([]);
  const refreshTimerRef = useRef<number | undefined>(undefined);

  const subscribe = useCallback(
    (conversationId: number, handler: CollabConversationStreamHandler) => {
      handlersRef.current.set(conversationId, handler);
      return () => {
        if (handlersRef.current.get(conversationId) === handler) {
          handlersRef.current.delete(conversationId);
        }
      };
    },
    [],
  );

  const refreshConversations = useCallback(() => {
    const queryKey = COLLAB_QUERY_KEYS.conversations(tenantId);
    const cached = queryClient.getQueryData<{ pages: ImConversationPage[] }>(
      queryKey,
    );
    if ((cached?.pages?.length ?? 0) > 1) {
      void queryClient.resetQueries({ queryKey });
    } else {
      void queryClient.invalidateQueries({ queryKey });
    }
  }, [queryClient, tenantId]);

  const flushEvents = useCallback(() => {
    const events = pendingEventsRef.current;
    pendingEventsRef.current = [];
    const refreshEvents = events.filter((event) =>
      IM_STREAM_REFRESH_EVENTS.has(event.type),
    );
    if (!refreshEvents.length) return;
    refreshConversations();
    void queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.conversationDetails(tenantId),
    });
    const handlers = handlersRef.current;
    const eventIds = new Set<number>();
    for (const event of refreshEvents) {
      if (event.conversationId !== undefined && event.conversationId !== null) {
        eventIds.add(Number(event.conversationId));
      }
    }
    const targetIds = eventIds.size
      ? Array.from(eventIds)
      : Array.from(handlers.keys());
    for (const conversationId of targetIds) {
      const scoped = refreshEvents.filter(
        (event) =>
          event.conversationId === undefined ||
          event.conversationId === null ||
          Number(event.conversationId) === conversationId,
      );
      if (!scoped.length) continue;
      void queryClient.invalidateQueries({
        queryKey: COLLAB_QUERY_KEYS.conversationAgents(
          tenantId,
          conversationId,
        ),
      });
      const needCatchUp = scoped.some(
        (event) => event.type === IM_STREAM_EVENT.MESSAGE_CREATED,
      );
      const needReset = scoped.some((event) =>
        IM_MESSAGE_RESET_EVENTS.has(event.type),
      );
      const recalledIds = scoped
        .filter(
          (event) =>
            event.type === IM_STREAM_EVENT.MESSAGE_RECALLED &&
            event.messageId !== undefined &&
            event.messageId !== null,
        )
        .map((event) => Number(event.messageId));
      if (needCatchUp) {
        for (const event of scoped) {
          if (
            event.type === IM_STREAM_EVENT.MESSAGE_CREATED &&
            event.senderType === IM_SENDER_TYPE.AGENT
          ) {
            finalizeAgentStream(conversationId, event.seq);
          }
        }
      }
      const handler = handlers.get(conversationId);
      if (needReset) {
        resetAgentStream(conversationId);
        if (handler) {
          handler.reset();
        } else {
          void queryClient.resetQueries({
            queryKey: COLLAB_QUERY_KEYS.messages(tenantId, conversationId),
          });
        }
        continue;
      }
      if (handler) {
        for (const messageId of recalledIds) handler.recall(messageId);
        if (needCatchUp) handler.catchUp();
      } else if (needCatchUp || recalledIds.length) {
        void queryClient.invalidateQueries({
          queryKey: COLLAB_QUERY_KEYS.messages(tenantId, conversationId),
        });
      }
    }
  }, [queryClient, refreshConversations, tenantId]);

  const scheduleRefresh = useCallback(
    (eventType: string, data: Record<string, any>) => {
      pendingEventsRef.current.push({ ...data, type: eventType });
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = undefined;
        flushEvents();
      }, TIMING.RUNTIME_REFRESH_DEBOUNCE_MS);
    },
    [flushEvents],
  );

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) window.clearTimeout(refreshTimerRef.current);
    };
  }, []);

  useImStream(user?.token, {
    onOpen: () => {
      refreshConversations();
      void queryClient.invalidateQueries({
        queryKey: COLLAB_QUERY_KEYS.conversationDetails(tenantId),
      });
      for (const handler of handlersRef.current.values()) handler.catchUp();
    },
    onEvent: (eventType, data) => {
      if (eventType === IM_STREAM_EVENT.AGENT_STREAM) {
        applyAgentStreamEvent({ ...data, type: eventType });
        return;
      }
      scheduleRefresh(eventType, data);
    },
  });

  const value = useMemo<CollabRealtimeValue>(() => ({ subscribe }), [subscribe]);

  return (
    <CollabRealtimeContext.Provider value={value}>
      {children}
    </CollabRealtimeContext.Provider>
  );
}

export function useCollabRealtime(): CollabRealtimeValue {
  const context = useContext(CollabRealtimeContext);
  if (!context) {
    throw new Error('useCollabRealtime must be used inside CollabRealtimeProvider');
  }
  return context;
}
