import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import { imApi } from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import { beginAgentStream, resetAgentStream } from './agentStreamStore';
import { useCollabRealtime } from './collabRealtime';
import { ConversationPane } from './components/ConversationPane';
import {
  ATTACHMENT_IMAGE_CONTENT_TYPE_PREFIX,
  COLLAB_QUERY_KEYS,
  IM_MESSAGE_TYPE,
  IM_SENDER_TYPE,
} from './constants';
import { useImMessages } from './hooks/useImMessages';
import {
  buildMentionCandidates,
  mentionsFromText,
} from './mention/mentionModel';
import {
  buildAttachmentContent,
  conversationTitle,
  createClientMsgId,
  type ImConversationAgent,
  type ImConversationPage,
  type ImConversationSummary,
  type ImMessage,
  maxSeqOfMessages,
} from './model';

export interface ConversationDetailPaneProps {
  conversationId?: number;
  narrow?: boolean;
  onBack?: () => void;
  onTitleChange?: (title: string) => void;
  onCreateGroup?: () => void;
}

export function ConversationDetailPane({
  conversationId,
  narrow = false,
  onBack,
  onTitleChange,
  onCreateGroup,
}: ConversationDetailPaneProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const tenantId = useTenantId();
  const realtime = useCollabRealtime();

  const activeId = conversationId;
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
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
  const onTitleChangeRef = useRef(onTitleChange);
  onTitleChangeRef.current = onTitleChange;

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

  const streamHandlersRef = useRef({
    catchUp: () => {},
    reset: () => {},
    recall: (_messageId: number) => {},
  });
  streamHandlersRef.current = {
    catchUp: () => void catchUpNewer(),
    reset: resetMessages,
    recall: applyRecall,
  };
  useEffect(() => {
    if (!activeId) return undefined;
    return realtime.subscribe(activeId, {
      catchUp: () => streamHandlersRef.current.catchUp(),
      reset: () => streamHandlersRef.current.reset(),
      recall: (messageId) => streamHandlersRef.current.recall(messageId),
    });
  }, [activeId, realtime]);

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

  const detail = conversationDetailQuery.data as
    | ImConversationSummary
    | undefined;

  useEffect(() => {
    const title = conversationTitle(detail);
    if (title) onTitleChangeRef.current?.(title);
  }, [detail]);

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
  }, [activeId, latestSeq, queryClient, refreshConversations, tenantId, unread]);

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

  useEffect(() => {
    if (!activeId) return;
    resetAgentStream(activeId);
  }, [activeId]);

  const invalidateActiveConversation = (id: number) => {
    refreshConversations();
    void queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.conversationDetail(tenantId, id),
    });
  };

  const refreshActiveConversation = async (id: number) => {
    refreshConversations();
    await queryClient.invalidateQueries({
      queryKey: COLLAB_QUERY_KEYS.conversationDetail(tenantId, id),
    });
  };

  const acceptSentMessage = (id: number, sent: ImMessage | undefined) => {
    if (sent?.id !== undefined && sent?.id !== null) {
      appendMessage(sent);
    } else {
      void queryClient.invalidateQueries({
        queryKey: COLLAB_QUERY_KEYS.messages(tenantId, id),
      });
    }
    invalidateActiveConversation(id);
  };

  const sendMessage = async () => {
    const text = draft.trim();
    if (!text || !activeId || sending) return;
    const id = activeId;
    const clientMsgId = createClientMsgId();
    const pendingId = pendingIdRef.current;
    pendingIdRef.current -= 1;
    const pendingMessage: ImMessage = {
      id: pendingId,
      conversationId: id,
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
    if (activeHasAgent) beginAgentStream(id);
    try {
      const mentions = mentionsFromText(text, mentionCandidates);
      const sent = await imApi.sendMessage(id, {
        clientMsgId,
        type: IM_MESSAGE_TYPE.TEXT,
        content: { text },
        mentions: mentions.length ? mentions : undefined,
      });
      setPendingMessages((previous) =>
        previous.filter((item) => item.clientMsgId !== clientMsgId),
      );
      acceptSentMessage(id, sent);
    } catch (error) {
      if (activeHasAgent) resetAgentStream(id);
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
    const id = activeId;
    setUploading(true);
    if (activeHasAgent) beginAgentStream(id);
    try {
      const attachment = await imApi.uploadAttachment(id, file);
      const type = attachment.contentType.startsWith(
        ATTACHMENT_IMAGE_CONTENT_TYPE_PREFIX,
      )
        ? IM_MESSAGE_TYPE.IMAGE
        : IM_MESSAGE_TYPE.FILE;
      const sent = await imApi.sendMessage(id, {
        clientMsgId: createClientMsgId(),
        type,
        content: buildAttachmentContent(attachment),
      });
      forceScrollRef.current = true;
      acceptSentMessage(id, sent);
    } catch (error) {
      if (activeHasAgent) resetAgentStream(id);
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

  return (
    <ConversationPane
      activeId={activeId}
      narrow={narrow}
      onBack={onBack}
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
      onCreateGroup={onCreateGroup}
      onRefreshConversation={() => {
        if (activeId !== undefined) {
          return refreshActiveConversation(activeId);
        }
        return undefined;
      }}
    />
  );
}
