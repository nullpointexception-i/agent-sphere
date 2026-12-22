import {
  LoadingOutlined,
  MessageOutlined,
  PaperClipOutlined,
  PlusOutlined,
  SendOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { UPLOAD_ACCEPT } from '@/constants/ui';
import type { StoredUser } from '@/services/auth';
import { getDesktopBridge } from '@/utils/desktopBridge';
import {
  appendLocalChunk,
  beginAgentStream,
  failAgentStream,
  finalizeAgentStream,
  peekAgentStream,
  resetAgentStream,
  useAgentStream,
} from '../agentStreamStore';
import {
  AGENT_STREAM_LIMITS,
  AGENT_STREAM_TERMINAL_TASK_STATUSES,
  AGENT_STREAM_TIMING,
  COLLAB_UI,
  IM_CONVERSATION_TYPE,
  IM_SENDER_TYPE,
  TASK_STATUS,
} from '../constants';
import {
  conversationTitle,
  type ImConversationSummary,
  type ImMessage,
} from '../model';
import type { MentionCandidate } from '../mention/mentionModel';
import { MentionSuggest } from '../mention/MentionSuggest';
import { useMentionSuggest } from '../mention/useMentionSuggest';
import { AgentStreamBubble } from './AgentStreamBubble';
import { CollabAvatar } from './CollabAvatar';
import { CollabState } from './CollabState';
import { GroupSettingsPanel } from './GroupSettingsPanel';
import { MessageItem } from './MessageItem';

interface ConversationPaneProps {
  activeId?: number;
  conversation?: ImConversationSummary | null;
  currentUser?: StoredUser | null;
  mentionCandidates: MentionCandidate[];
  messages: ImMessage[];
  pendingMessages: ImMessage[];
  messagesLoading: boolean;
  messagesError: boolean;
  hasEarlier: boolean;
  loadingEarlier: boolean;
  onLoadEarlier: () => void;
  onRetryMessages: () => void;
  draft: string;
  onDraftChange: (value: string) => void;
  sending: boolean;
  uploading: boolean;
  onSend: () => void;
  onUpload: (file: File) => void;
  scrollRef: RefObject<HTMLDivElement | null>;
  onCreateGroup?: () => void;
  onRefreshConversation: () => Promise<void> | void;
}

export function ConversationPane({
  activeId,
  conversation,
  currentUser,
  mentionCandidates,
  messages,
  pendingMessages,
  messagesLoading,
  messagesError,
  hasEarlier,
  loadingEarlier,
  onLoadEarlier,
  onRetryMessages,
  draft,
  onDraftChange,
  sending,
  uploading,
  onSend,
  onUpload,
  scrollRef,
  onCreateGroup,
  onRefreshConversation,
}: ConversationPaneProps) {
  const intl = useIntl();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const agentStream = useAgentStream(activeId);
  const mention = useMentionSuggest({
    textareaRef,
    value: draft,
    candidates: mentionCandidates,
    onChange: (nextText, caret) => {
      onDraftChange(nextText);
      window.requestAnimationFrame(() => {
        const element = textareaRef.current;
        if (!element) return;
        element.focus();
        element.setSelectionRange(caret, caret);
        element.style.height = 'auto';
        element.style.height = `${Math.min(
          element.scrollHeight,
          COLLAB_UI.COMPOSER_MAX_HEIGHT,
        )}px`;
      });
    },
  });

  useEffect(() => {
    if (!activeId) return;
    resetAgentStream(activeId);
  }, [activeId]);

  useEffect(() => {
    const bridge = getDesktopBridge();
    const threadId = conversation?.threadId;
    if (!bridge || !activeId || !threadId) return undefined;
    const finishedTasks = new Set<number>();
    const timers = new Set<number>();
    const rememberFinished = (taskId: number) => {
      finishedTasks.add(taskId);
      if (finishedTasks.size > AGENT_STREAM_LIMITS.FINISHED_TASK_MEMORY) {
        const oldest = finishedTasks.values().next().value;
        if (oldest !== undefined) finishedTasks.delete(oldest);
      }
    };
    const unsubscribeChunk = bridge.events.onChunk((chunk) => {
      if (chunk.threadId !== threadId || finishedTasks.has(chunk.taskId)) {
        return;
      }
      appendLocalChunk(activeId, {
        taskId: chunk.taskId,
        agentId: chunk.agentId,
        phase: chunk.phase,
        delta: chunk.delta,
      });
    });
    const unsubscribeTask = bridge.events.onTask((task) => {
      if (task.threadId !== threadId) return;
      if (!AGENT_STREAM_TERMINAL_TASK_STATUSES.has(task.status)) return;
      rememberFinished(task.taskId);
      if (task.status === TASK_STATUS.FAILED) {
        if (!peekAgentStream(activeId)) beginAgentStream(activeId);
        const state = peekAgentStream(activeId);
        if (state?.taskId && state.taskId !== task.taskId) return;
        if (state && !state.finalized) {
          failAgentStream(
            activeId,
            task.error || intl.formatMessage({ id: 'collab.stream.failed' }),
          );
        }
        return;
      }
      if (task.status === TASK_STATUS.CANCELLED) {
        if (!peekAgentStream(activeId)) return;
        const state = peekAgentStream(activeId);
        if (state?.taskId && state.taskId !== task.taskId) return;
        if (state && !state.finalized) {
          failAgentStream(
            activeId,
            task.error || intl.formatMessage({ id: 'collab.stream.stopped' }),
          );
        }
        return;
      }
      if (task.status === TASK_STATUS.COMPLETED) {
        const timer = window.setTimeout(() => {
          timers.delete(timer);
          const state = peekAgentStream(activeId);
          if (state?.taskId && state.taskId !== task.taskId) return;
          if (state && !state.finalized) finalizeAgentStream(activeId);
        }, AGENT_STREAM_TIMING.TASK_COMPLETE_GRACE_MS);
        timers.add(timer);
      }
    });
    return () => {
      unsubscribeChunk();
      unsubscribeTask();
      for (const timer of timers) window.clearTimeout(timer);
      timers.clear();
    };
  }, [activeId, conversation?.threadId, intl]);

  useEffect(() => {
    if (!activeId || !agentStream || agentStream.finalized) return;
    const lastAgentMessage = [...messages]
      .reverse()
      .find(
        (message) =>
          message.senderType === IM_SENDER_TYPE.AGENT && message.createdAt,
      );
    if (!lastAgentMessage?.createdAt) return;
    const createdAt = new Date(lastAgentMessage.createdAt).getTime();
    if (
      Number.isFinite(createdAt) &&
      createdAt >=
        agentStream.startedAt - AGENT_STREAM_TIMING.MESSAGE_FINALIZE_SKEW_MS
    ) {
      finalizeAgentStream(activeId, lastAgentMessage.seq);
    }
  }, [activeId, messages, agentStream?.finalized, agentStream?.startedAt]);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, COLLAB_UI.COMPOSER_MAX_HEIGHT)}px`;
  }, [draft]);

  useEffect(() => {
    setSettingsOpen(false);
    mention.close();
  }, [activeId, mention.close]);

  const insertMentionTrigger = () => {
    const element = textareaRef.current;
    if (!element) return;
    const start = element.selectionStart ?? draft.length;
    const end = element.selectionEnd ?? start;
    const before = draft.slice(0, start);
    const after = draft.slice(end);
    const needsSpace = before.length > 0 && !/\s$/.test(before);
    const insertion = `${needsSpace ? ' ' : ''}@`;
    const next = `${before}${insertion}${after}`;
    const caret = before.length + insertion.length;
    onDraftChange(next);
    window.requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(caret, caret);
      mention.refresh(next, caret);
    });
  };

  if (!activeId) {
    return (
      <section className="collab-chat-pane is-empty">
        <div className="collab-chat-empty">
          <span className="collab-chat-empty-icon">
            <MessageOutlined />
          </span>
          <div className="collab-chat-empty-title">
            {intl.formatMessage({ id: 'collab.selectConversation' })}
          </div>
          <div className="collab-chat-empty-desc">
            {intl.formatMessage({ id: 'collab.selectConversationHint' })}
          </div>
          {onCreateGroup ? (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={onCreateGroup}
            >
              {intl.formatMessage({ id: 'collab.createGroup' })}
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  const title =
    conversationTitle(conversation) ||
    intl.formatMessage({ id: 'collab.untitledConversation' }, { id: activeId });
  const isGroup = conversation?.type === IM_CONVERSATION_TYPE.GROUP;
  const selfChat = conversation?.selfConversation === true;
  const hasAgentParticipant = Boolean(
    conversation?.participants?.some(
      (participant) => participant.participantType === IM_SENDER_TYPE.AGENT,
    ),
  );
  const agentParticipant = conversation?.participants?.find(
    (participant) => participant.participantType === IM_SENDER_TYPE.AGENT,
  );
  const meta = isGroup
    ? intl.formatMessage(
        { id: 'collab.groupConversationMeta' },
        {
          count:
            conversation?.participantCount ??
            conversation?.participants?.length ??
            0,
        },
      )
    : selfChat
      ? intl.formatMessage({ id: 'collab.selfConversationMeta' })
      : intl.formatMessage({ id: 'collab.directChat' });
  const avatarSrc =
    conversation?.avatar || (selfChat ? currentUser?.avatar : undefined);
  const currentUserName =
    currentUser?.displayName || currentUser?.username || '';
  const emptyMessages = messages.length === 0 && pendingMessages.length === 0;

  return (
    <section className="collab-chat-pane">
      <div className="collab-chat-head">
        <CollabAvatar
          name={title}
          src={avatarSrc || undefined}
          shape={isGroup ? 'square' : 'circle'}
          size="md"
        />
        <div className="collab-chat-head-main">
          <div className="collab-chat-title-row">
            <span className="collab-chat-title" title={title}>
              {title}
            </span>
            {selfChat ? (
              <span className="collab-chat-tag self">
                {intl.formatMessage({ id: 'collab.selfTag' })}
              </span>
            ) : null}
            {!isGroup && !selfChat && hasAgentParticipant ? (
              <span className="collab-chat-tag agent">
                {intl.formatMessage({ id: 'collab.agentTag' })}
              </span>
            ) : null}
          </div>
          <div className="collab-chat-meta">{meta}</div>
        </div>
        {isGroup ? (
          <button
            type="button"
            className="collab-chat-head-btn"
            title={intl.formatMessage({ id: 'collab.groupSettings' })}
            aria-label={intl.formatMessage({ id: 'collab.groupSettings' })}
            onClick={() => setSettingsOpen(true)}
          >
            <SettingOutlined />
          </button>
        ) : null}
      </div>

      <div className="collab-messages" ref={scrollRef}>
        <div className="collab-messages-inner">
          {hasEarlier ? (
            <div className="collab-load-earlier">
              <Button
                size="small"
                loading={loadingEarlier}
                onClick={onLoadEarlier}
              >
                {intl.formatMessage({ id: 'collab.loadEarlier' })}
              </Button>
            </div>
          ) : null}
          {messagesLoading ? (
            <CollabState kind="loading" />
          ) : messagesError && emptyMessages ? (
            <CollabState kind="error" onRetry={onRetryMessages} />
          ) : emptyMessages ? (
            <CollabState
              kind="empty"
              icon={<MessageOutlined />}
              title={intl.formatMessage({ id: 'collab.noMessages' })}
            />
          ) : (
            <>
              {messages.map((item) => (
                <MessageItem
                  key={item.id ?? `seq-${item.seq ?? item.createdAt ?? ''}`}
                  message={item}
                  conversationId={activeId}
                  conversationType={conversation?.type}
                  currentUserId={currentUser?.id}
                  currentUserName={currentUserName}
                  currentUserAvatar={currentUser?.avatar}
                />
              ))}
              {pendingMessages.map((item) => (
                <MessageItem
                  key={`pending-${item.clientMsgId ?? ''}`}
                  message={item}
                  conversationId={activeId}
                  conversationType={conversation?.type}
                  currentUserId={currentUser?.id}
                  currentUserName={currentUserName}
                  currentUserAvatar={currentUser?.avatar}
                  pending
                />
              ))}
              {agentStream && hasAgentParticipant ? (
                <AgentStreamBubble
                  state={agentStream}
                  agentName={
                    agentParticipant?.displayName ||
                    agentParticipant?.username ||
                    undefined
                  }
                  agentAvatar={agentParticipant?.avatar}
                />
              ) : null}
            </>
          )}
        </div>
      </div>

      <div className="collab-composer-dock">
        <div className="collab-composer">
          <input
            ref={fileInputRef}
            type="file"
            accept={UPLOAD_ACCEPT}
            style={{ display: 'none' }}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onUpload(file);
              event.target.value = '';
            }}
          />
          <button
            type="button"
            className="collab-composer-icon"
            disabled={uploading}
            title={intl.formatMessage({ id: 'collab.uploadAttachment' })}
            aria-label={intl.formatMessage({ id: 'collab.uploadAttachment' })}
            onClick={() => fileInputRef.current?.click()}
          >
            {uploading ? <LoadingOutlined spin /> : <PaperClipOutlined />}
          </button>
          <button
            type="button"
            className="collab-composer-icon collab-composer-mention"
            title={intl.formatMessage({ id: 'collab.mentionButton' })}
            aria-label={intl.formatMessage({ id: 'collab.mentionButton' })}
            onClick={insertMentionTrigger}
          >
            <span className="collab-composer-at" aria-hidden="true">
              @
            </span>
          </button>
          <textarea
            ref={textareaRef}
            className="collab-composer-input"
            rows={1}
            value={draft}
            placeholder={intl.formatMessage({
              id: 'collab.messagePlaceholder',
            })}
            onChange={(event) => {
              const next = event.target.value;
              onDraftChange(next);
              mention.refresh(next, event.target.selectionStart);
            }}
            onSelect={(event) =>
              mention.refresh(
                event.currentTarget.value,
                event.currentTarget.selectionStart,
              )
            }
            onKeyDown={(event) => {
              if (mention.handleKeyDown(event)) return;
              if (
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                onSend();
              }
            }}
          />
          <button
            type="button"
            className="collab-composer-send"
            disabled={!draft.trim() || sending}
            onClick={onSend}
          >
            {sending ? <LoadingOutlined spin /> : <SendOutlined />}
            <span>{intl.formatMessage({ id: 'collab.send' })}</span>
          </button>
        </div>
        <MentionSuggest
          open={mention.open}
          items={mention.items}
          activeIndex={mention.activeIndex}
          position={mention.position}
          onHover={mention.setActiveIndex}
          onSelect={mention.applyCandidate}
        />
      </div>

      {settingsOpen && isGroup ? (
        <GroupSettingsPanel
          key={`${activeId}`}
          conversationId={activeId}
          conversation={conversation}
          currentUserId={currentUser?.id}
          onClose={() => setSettingsOpen(false)}
          onRefresh={onRefreshConversation}
        />
      ) : null}
    </section>
  );
}
