import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { TIMING } from '@/constants/timing';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { imApi } from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import {
  applyAgentStreamEvent,
  beginAgentStream,
  finalizeAgentStream,
  resetAgentStream,
} from '../agentStreamStore';
import {
  ATTACHMENT_IMAGE_CONTENT_TYPE_PREFIX,
  COLLAB_CONVERSATION_ACTION,
  COLLAB_QUERY_KEYS,
  type CollabConversationAction,
  IM_CONVERSATION_TYPE,
  IM_MESSAGE_RESET_EVENTS,
  IM_MESSAGE_TYPE,
  IM_SENDER_TYPE,
  IM_STREAM_EVENT,
  IM_STREAM_REFRESH_EVENTS,
} from '../constants';
import { useImMessages } from '../hooks/useImMessages';
import { useImStream } from '../hooks/useImStream';
import {
  buildMentionCandidates,
  mentionsFromText,
} from '../mention/mentionModel';
import {
  buildAttachmentContent,
  conversationTitle,
  createClientMsgId,
  type ImConversationAgent,
  type ImConversationPage,
  type ImConversationSummary,
  type ImMessage,
  type ImStreamEventPayload,
  maxSeqOfMessages,
  mergeConversationPages,
} from '../model';
import { ConversationListPane } from './ConversationListPane';
import { ConversationPane } from './ConversationPane';
import { GroupCreateModal, type GroupCreateValues } from './GroupCreateModal';

interface ConversationsTabProps {
  activeConversationId?: number;
  narrow?: boolean;
  onSelect: (id: number) => void;
  onCloseConversation: () => void;
}

export function ConversationsTab({
  activeConversationId,
  narrow = false,
  onSelect,
  onCloseConversation,
}: ConversationsTabProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const tenantId = useTenantId();

  const [selectedId, setSelectedId] = useState<number | undefined>(
    activeConversationId,
  );
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [pendingMessages, setPendingMessages] = useState<ImMessage[]>([]);
  const pendingIdRef = useRef(-1);
  const messageScrollRef = useRef<HTMLDivElement>(null);
  const forceScrollRef = useRef(false);
  const markedReadRef = useRef<{ conversationId?: number; seq?: number }>({});
  const scrollStateRef = useRef({
    conversationId: undefined as number | undefined,
    newestSeq: undefined as number | undefined,
    count: 0,
    scrollHeight: 0,
  });

  const conversationsQuery = useInfiniteQuery({
    queryKey: COLLAB_QUERY_KEYS.conversations(tenantId),
    queryFn: ({ pageParam }) =>
      imApi.conversations({
        limit: PAGINATION.IM_CONVERSATION_LIMIT,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage?.hasMore && lastPage?.nextCursor
        ? lastPage.nextCursor
        : undefined,
  });

  const conversations = useMemo(
    () =>
      mergeConversationPages(
        conversationsQuery.data?.pages as ImConversationPage[] | undefined,
      ),
    [conversationsQuery.data],
  );

  useEffect(() => {
    if (activeConversationId !== undefined) setSelectedId(activeConversationId);
  }, [activeConversationId]);

  useEffect(() => {
    if (
      !narrow &&
      activeConversationId === undefined &&
      selectedId === undefined &&
      conversations[0]?.id !== undefined
    ) {
      setSelectedId(conversations[0].id);
    }
  }, [activeConversationId, narrow, selectedId, conversations]);

  const activeId = narrow
    ? activeConversationId
    : (activeConversationId ?? selectedId ?? conversations[0]?.id);
  const activeConversation = conversations.find((item) => item.id === activeId);

  const conversationDetailQuery = useQuery({
    queryKey: COLLAB_QUERY_KEYS.conversationDetail(tenantId, activeId),
    queryFn: () => imApi.conversation(activeId as number),
    enabled: Boolean(activeId),
  });
  const conversationAgentsQuery = useQuery<ImConversationAgent[]>({
    queryKey: COLLAB_QUERY_KEYS.conversationAgents(tenantId, activeId),
    queryFn: () => imApi.agents(activeId as number),
    enabled: Boolean(activeId),
  });

  const {
    messagesQuery,
    messages,
    appendMessage,
    applyRecall,
    catchUpNewer,
    resetMessages,
  } = useImMessages(activeId);

  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;
  const pendingEventsRef = useRef<ImStreamEventPayload[]>([]);
  const refreshTimerRef = useRef<number | undefined>(undefined);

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
    const currentActiveId = activeIdRef.current;
    if (currentActiveId === undefined) return;
    void queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.conversationAgents(tenantId, currentActiveId),
    });
    let needCatchUp = false;
    let needReset = false;
    const recalledIds: number[] = [];
    for (const event of refreshEvents) {
      if (
        event.conversationId !== undefined &&
        event.conversationId !== null &&
        Number(event.conversationId) !== Number(currentActiveId)
      ) {
        continue;
      }
      if (event.type === IM_STREAM_EVENT.MESSAGE_CREATED) {
        needCatchUp = true;
        if (event.senderType === IM_SENDER_TYPE.AGENT) {
          finalizeAgentStream(Number(currentActiveId), event.seq);
        }
      } else if (IM_MESSAGE_RESET_EVENTS.has(event.type)) {
        needReset = true;
      } else if (
        event.type === IM_STREAM_EVENT.MESSAGE_RECALLED &&
        event.messageId !== undefined &&
        event.messageId !== null
      ) {
        recalledIds.push(Number(event.messageId));
      }
    }
    if (needReset) {
      resetAgentStream(Number(currentActiveId));
      resetMessages();
      return;
    }
    for (const recalledId of recalledIds) applyRecall(recalledId);
    if (needCatchUp) void catchUpNewer();
  }, [
    applyRecall,
    catchUpNewer,
    queryClient,
    refreshConversations,
    resetMessages,
    tenantId,
  ]);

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
      void catchUpNewer();
    },
    onEvent: (eventType, data) => {
      if (eventType === IM_STREAM_EVENT.AGENT_STREAM) {
        applyAgentStreamEvent({ ...data, type: eventType });
        return;
      }
      scheduleRefresh(eventType, data);
    },
  });

  const detail = (conversationDetailQuery.data || activeConversation) as
    | ImConversationSummary
    | undefined;
  const mentionCandidates = useMemo(() => {
    const avatarRows = (conversationAgentsQuery.data ?? []).map((agent) => ({
      participantType: 'AGENT',
      participantId: agent.participantId,
      displayName: agent.displayName,
      ownerUserId: agent.ownerUserId,
      status: agent.status,
    }));
    return buildMentionCandidates(
      [...(detail?.participants ?? []), ...avatarRows],
      user?.id,
    );
  }, [conversationAgentsQuery.data, detail?.participants, user?.id]);
  const activeHasAgent = Boolean(
    detail?.participants?.some(
      (participant) => participant.participantType === IM_SENDER_TYPE.AGENT,
    ),
  );
  const maxMessageSeq = useMemo(() => maxSeqOfMessages(messages), [messages]);
  const latestSeq = Math.max(Number(detail?.lastSeq ?? 0), maxMessageSeq ?? 0);
  const unread = Number(detail?.unread ?? 0);

  useEffect(() => {
    if (!activeId || latestSeq <= 0) return;
    const last = markedReadRef.current;
    const sameConversation = last.conversationId === activeId;
    if (sameConversation && (last.seq ?? 0) >= latestSeq) return;
    if (unread <= 0 && !sameConversation) return;
    markedReadRef.current = { conversationId: activeId, seq: latestSeq };
    void imApi
      .markRead(activeId, latestSeq)
      .then(() => {
        refreshConversations();
        void queryClient.invalidateQueries({
          queryKey: COLLAB_QUERY_KEYS.conversationDetail(tenantId, activeId),
        });
      })
      .catch(() => {
        if (
          markedReadRef.current.conversationId === activeId &&
          markedReadRef.current.seq === latestSeq
        ) {
          markedReadRef.current = {};
        }
      });
  }, [
    activeId,
    latestSeq,
    queryClient,
    refreshConversations,
    tenantId,
    unread,
  ]);

  const renderedCount = messages.length + pendingMessages.length;
  useEffect(() => {
    const node = messageScrollRef.current;
    if (!node) return;
    const state = scrollStateRef.current;
    const sameConversation = state.conversationId === activeId;
    if (!sameConversation || forceScrollRef.current) {
      node.scrollTop = node.scrollHeight;
      forceScrollRef.current = false;
    } else if (
      maxMessageSeq !== undefined &&
      (state.newestSeq === undefined || maxMessageSeq > state.newestSeq)
    ) {
      node.scrollTop = node.scrollHeight;
    } else if (
      maxMessageSeq === state.newestSeq &&
      renderedCount > state.count
    ) {
      const delta = node.scrollHeight - state.scrollHeight;
      if (delta > 0) node.scrollTop += delta;
    }
    state.conversationId = activeId;
    state.newestSeq = maxMessageSeq;
    state.count = renderedCount;
    state.scrollHeight = node.scrollHeight;
  }, [activeId, maxMessageSeq, messages, pendingMessages, renderedCount]);

  useEffect(() => {
    setDraft('');
    setPendingMessages([]);
  }, [activeId]);

  const invalidateActiveConversation = (conversationId: number) => {
    refreshConversations();
    void queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.conversationDetail(tenantId, conversationId),
    });
  };

  const refreshActiveConversation = async (conversationId: number) => {
    refreshConversations();
    await queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.conversationDetail(tenantId, conversationId),
    });
  };

  const acceptSentMessage = (
    conversationId: number,
    sent: ImMessage | undefined,
  ) => {
    if (sent?.id !== undefined && sent?.id !== null) {
      appendMessage(sent);
    } else {
      void queryClient.invalidateQueries({
        queryKey: COLLAB_QUERY_KEYS.messages(tenantId, conversationId),
      });
    }
    invalidateActiveConversation(conversationId);
  };

  const sendMessage = async () => {
    const text = draft.trim();
    if (!text || !activeId || sending) return;
    const conversationId = activeId;
    const clientMsgId = createClientMsgId();
    const pendingId = pendingIdRef.current;
    pendingIdRef.current -= 1;
    const pendingMessage: ImMessage = {
      id: pendingId,
      conversationId,
      senderType: IM_SENDER_TYPE.USER,
      senderId: user?.id,
      senderName: user?.displayName || user?.username,
      clientMsgId,
      type: IM_MESSAGE_TYPE.TEXT,
      content: { text },
      createdAt: new Date().toISOString(),
    };
    setDraft('');
    forceScrollRef.current = true;
    setPendingMessages((previous) => [...previous, pendingMessage]);
    setSending(true);
    if (activeHasAgent) beginAgentStream(conversationId);
    try {
      const mentions = mentionsFromText(text, mentionCandidates);
      const sent = await imApi.sendMessage(conversationId, {
        clientMsgId,
        type: IM_MESSAGE_TYPE.TEXT,
        content: { text },
        mentions: mentions.length ? mentions : undefined,
      });
      setPendingMessages((previous) =>
        previous.filter((item) => item.clientMsgId !== clientMsgId),
      );
      acceptSentMessage(conversationId, sent);
    } catch (error) {
      if (activeHasAgent) resetAgentStream(conversationId);
      setPendingMessages((previous) =>
        previous.filter((item) => item.clientMsgId !== clientMsgId),
      );
      setDraft((current) => (current ? current : text));
      message.error(
        toErrorMessage(error, intl.formatMessage({ id: 'collab.sendFailed' })),
      );
    } finally {
      setSending(false);
    }
  };

  const uploadAttachment = async (file: File) => {
    if (!activeId || uploading) return;
    const conversationId = activeId;
    setUploading(true);
    if (activeHasAgent) beginAgentStream(conversationId);
    try {
      const attachment = await imApi.uploadAttachment(conversationId, file);
      const type = attachment.contentType.startsWith(
        ATTACHMENT_IMAGE_CONTENT_TYPE_PREFIX,
      )
        ? IM_MESSAGE_TYPE.IMAGE
        : IM_MESSAGE_TYPE.FILE;
      const sent = await imApi.sendMessage(conversationId, {
        clientMsgId: createClientMsgId(),
        type,
        content: buildAttachmentContent(attachment),
      });
      forceScrollRef.current = true;
      acceptSentMessage(conversationId, sent);
    } catch (error) {
      if (activeHasAgent) resetAgentStream(conversationId);
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'collab.uploadFailed' }),
        ),
      );
    } finally {
      setUploading(false);
    }
  };

  const createGroup = async (values: GroupCreateValues) => {
    setCreatingGroup(true);
    try {
      const created = await imApi.createConversation({
        type: IM_CONVERSATION_TYPE.GROUP,
        title: values.title,
        participantUserIds: values.participantUserIds,
      });
      setGroupModalOpen(false);
      refreshConversations();
      if (created?.id) {
        const nextId = Number(created.id);
        setSelectedId(nextId);
        onSelect(nextId);
      }
      message.success(intl.formatMessage({ id: 'collab.groupCreated' }));
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'collab.createGroupFailed' }),
        ),
      );
    } finally {
      setCreatingGroup(false);
    }
  };

  const selectConversation = (id: number) => {
    setSelectedId(id);
    onSelect(id);
  };

  const closeDetail = () => {
    setSelectedId(undefined);
    onCloseConversation();
  };

  const handleConversationAction = (
    conversation: ImConversationSummary,
    action: CollabConversationAction,
  ) => {
    if (
      action === COLLAB_CONVERSATION_ACTION.PIN ||
      action === COLLAB_CONVERSATION_ACTION.UNPIN
    ) {
      const pinned = action === COLLAB_CONVERSATION_ACTION.PIN;
      void (async () => {
        try {
          await imApi.updateSetting(conversation.id, { pinned });
          refreshConversations();
          void queryClient.invalidateQueries({
            queryKey: COLLAB_QUERY_KEYS.conversationDetail(
              tenantId,
              conversation.id,
            ),
          });
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'collab.actionFailed' }),
            ),
          );
        }
      })();
      return;
    }

    if (action === COLLAB_CONVERSATION_ACTION.CLEAR_HISTORY) {
      modal.confirm({
        title: intl.formatMessage({ id: 'collab.clearHistoryTitle' }),
        content: intl.formatMessage({ id: 'collab.clearHistoryContent' }),
        okText: intl.formatMessage({ id: 'collab.clearHistory' }),
        cancelText: intl.formatMessage({ id: 'common.cancel' }),
        onOk: async () => {
          try {
            await imApi.clearHistory(conversation.id);
            if (conversation.id === activeId) {
              setPendingMessages([]);
              resetMessages();
            } else {
              await queryClient.invalidateQueries({
                queryKey: COLLAB_QUERY_KEYS.messages(tenantId, conversation.id),
              });
            }
            void queryClient.invalidateQueries({
              queryKey: COLLAB_QUERY_KEYS.conversationDetail(
                tenantId,
                conversation.id,
              ),
            });
            refreshConversations();
            message.success(intl.formatMessage({ id: 'collab.cleared' }));
          } catch (error) {
            message.error(
              toErrorMessage(
                error,
                intl.formatMessage({ id: 'collab.clearFailed' }),
              ),
            );
          }
        },
      });
      return;
    }

    if (action === COLLAB_CONVERSATION_ACTION.HIDE) {
      const name =
        conversationTitle(conversation) ||
        intl.formatMessage(
          { id: 'collab.untitledConversation' },
          { id: conversation.id },
        );
      modal.confirm({
        title: intl.formatMessage({ id: 'collab.hideTitle' }, { name }),
        content: intl.formatMessage({ id: 'collab.hideContent' }),
        okText: intl.formatMessage({ id: 'collab.hideConversation' }),
        cancelText: intl.formatMessage({ id: 'common.cancel' }),
        onOk: async () => {
          try {
            await imApi.hideConversation(conversation.id);
            const remaining = conversations.filter(
              (item) => item.id !== conversation.id,
            );
            const nextId = remaining[0]?.id;
            const wasActive = conversation.id === activeId;
            refreshConversations();
            queryClient.removeQueries({
              queryKey: COLLAB_QUERY_KEYS.messages(tenantId, conversation.id),
            });
            queryClient.removeQueries({
              queryKey: COLLAB_QUERY_KEYS.conversationDetail(
                tenantId,
                conversation.id,
              ),
            });
            if (wasActive) {
              setSelectedId(nextId);
              if (nextId !== undefined) onSelect(nextId);
              else onCloseConversation();
            }
            message.success(intl.formatMessage({ id: 'collab.hidden' }));
          } catch (error) {
            message.error(
              toErrorMessage(
                error,
                intl.formatMessage({ id: 'collab.hideFailed' }),
              ),
            );
          }
        },
      });
    }
  };

  return (
    <>
      <div
        className={`collab-chat ${narrow ? 'is-narrow' : ''} ${
          narrow && activeConversationId !== undefined ? 'is-detail' : ''
        }`.trim()}
      >
        {!narrow || activeConversationId === undefined ? (
          <ConversationListPane
            conversations={conversations}
            activeId={activeId}
            keyword={searchKeyword}
            currentUserAvatar={user?.avatar}
            loading={conversationsQuery.isLoading}
            error={conversationsQuery.isError}
            hasNextPage={Boolean(conversationsQuery.hasNextPage)}
            fetchingNextPage={conversationsQuery.isFetchingNextPage}
            onKeywordChange={setSearchKeyword}
            onRetry={() => void conversationsQuery.refetch()}
            onLoadMore={() => void conversationsQuery.fetchNextPage()}
            onSelect={selectConversation}
            onCreateGroup={() => setGroupModalOpen(true)}
            onConversationAction={handleConversationAction}
          />
        ) : null}
        {!narrow || activeConversationId !== undefined ? (
          <ConversationPane
            activeId={activeId}
            narrow={narrow}
            onBack={narrow ? closeDetail : undefined}
            conversation={detail}
            currentUser={user}
            mentionCandidates={mentionCandidates}
            messages={messages}
            pendingMessages={pendingMessages}
            messagesLoading={messagesQuery.isLoading}
            messagesError={messagesQuery.isError}
            hasEarlier={Boolean(messagesQuery.hasNextPage)}
            loadingEarlier={messagesQuery.isFetchingNextPage}
            onLoadEarlier={() => void messagesQuery.fetchNextPage()}
            onRetryMessages={() => void messagesQuery.refetch()}
            draft={draft}
            onDraftChange={setDraft}
            sending={sending}
            uploading={uploading}
            onSend={() => void sendMessage()}
            onUpload={(file) => void uploadAttachment(file)}
            scrollRef={messageScrollRef}
            onCreateGroup={() => setGroupModalOpen(true)}
            onRefreshConversation={() => {
              if (activeId !== undefined) {
                return refreshActiveConversation(activeId);
              }
              return undefined;
            }}
          />
        ) : null}
      </div>
      <GroupCreateModal
        open={groupModalOpen}
        creating={creatingGroup}
        excludeUserId={user?.id}
        onCancel={() => setGroupModalOpen(false)}
        onCreate={createGroup}
      />
    </>
  );
}
