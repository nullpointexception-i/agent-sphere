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
import { COLLAB_UI, IM_CONVERSATION_TYPE, IM_SENDER_TYPE } from '../constants';
import {
  conversationTitle,
  type ImConversationSummary,
  type ImMessage,
} from '../model';
import { CollabAvatar } from './CollabAvatar';
import { CollabState } from './CollabState';
import { GroupSettingsPanel } from './GroupSettingsPanel';
import { MessageItem } from './MessageItem';

interface ConversationPaneProps {
  activeId?: number;
  conversation?: ImConversationSummary | null;
  currentUser?: StoredUser | null;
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

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, COLLAB_UI.COMPOSER_MAX_HEIGHT)}px`;
  }, [draft]);

  useEffect(() => {
    setSettingsOpen(false);
  }, [activeId]);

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
          <textarea
            ref={textareaRef}
            className="collab-composer-input"
            rows={1}
            value={draft}
            placeholder={intl.formatMessage({
              id: 'collab.messagePlaceholder',
            })}
            onChange={(event) => onDraftChange(event.target.value)}
            onKeyDown={(event) => {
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
