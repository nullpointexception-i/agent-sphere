import {
  CloseCircleFilled,
  MessageOutlined,
  PlusOutlined,
  PushpinFilled,
  SearchOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button, Dropdown } from 'antd';
import { type UIEvent, useRef } from 'react';
import {
  COLLAB_CONVERSATION_ACTION,
  COLLAB_UI,
  type CollabConversationAction,
  IM_CONVERSATION_TYPE,
} from '../constants';
import {
  conversationPreview,
  conversationTitle,
  filterConversationsByKeyword,
  formatListTime,
  type ImConversationSummary,
} from '../model';
import { CollabAvatar } from './CollabAvatar';
import { CollabState } from './CollabState';

interface ConversationListPaneProps {
  conversations: ImConversationSummary[];
  activeId?: number;
  keyword: string;
  currentUserAvatar?: string;
  loading: boolean;
  error: boolean;
  hasNextPage: boolean;
  fetchingNextPage: boolean;
  onKeywordChange: (value: string) => void;
  onRetry: () => void;
  onLoadMore: () => void;
  onSelect: (id: number) => void;
  onCreateGroup: () => void;
  onConversationAction: (
    conversation: ImConversationSummary,
    action: CollabConversationAction,
  ) => void;
}

export function ConversationListPane({
  conversations,
  activeId,
  keyword,
  currentUserAvatar,
  loading,
  error,
  hasNextPage,
  fetchingNextPage,
  onKeywordChange,
  onRetry,
  onLoadMore,
  onSelect,
  onCreateGroup,
  onConversationAction,
}: ConversationListPaneProps) {
  const intl = useIntl();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const recalledLabel = intl.formatMessage({ id: 'collab.recalledMessage' });
  const yesterdayLabel = intl.formatMessage({ id: 'collab.yesterday' });
  const searchLabel = intl.formatMessage({
    id: 'collab.searchConversations',
  });
  const filtered = filterConversationsByKeyword(
    conversations,
    keyword,
    recalledLabel,
  );
  const hasKeyword = keyword.trim().length > 0;

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    const distanceToBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight;
    if (
      hasNextPage &&
      !fetchingNextPage &&
      !loading &&
      distanceToBottom < COLLAB_UI.LOAD_MORE_THRESHOLD
    ) {
      onLoadMore();
    }
  };

  return (
    <aside className="collab-conversation-pane">
      <div className="collab-conversation-head">
        <div className="collab-search-row">
          <div className="collab-search-box">
            <input
              ref={searchInputRef}
              type="text"
              className="collab-search-input"
              value={keyword}
              placeholder={searchLabel}
              aria-label={searchLabel}
              onChange={(event) => onKeywordChange(event.target.value)}
            />
            {keyword ? (
              <button
                type="button"
                className="collab-search-clear"
                title={intl.formatMessage({ id: 'collab.clearSearch' })}
                aria-label={intl.formatMessage({ id: 'collab.clearSearch' })}
                onClick={() => {
                  onKeywordChange('');
                  searchInputRef.current?.focus();
                }}
              >
                <CloseCircleFilled />
              </button>
            ) : null}
            <button
              type="button"
              className="collab-search-btn"
              title={searchLabel}
              aria-label={searchLabel}
              onClick={() => searchInputRef.current?.focus()}
            >
              <SearchOutlined />
            </button>
          </div>
          <button
            type="button"
            className="collab-add-btn"
            title={intl.formatMessage({ id: 'collab.createGroup' })}
            aria-label={intl.formatMessage({ id: 'collab.createGroup' })}
            onClick={onCreateGroup}
          >
            <PlusOutlined />
          </button>
        </div>
      </div>

      <div className="collab-conversation-scroll" onScroll={handleScroll}>
        {loading ? (
          <CollabState kind="loading" compact />
        ) : error && conversations.length === 0 ? (
          <CollabState kind="error" compact onRetry={onRetry} />
        ) : filtered.length === 0 ? (
          <CollabState
            kind="empty"
            compact
            icon={<MessageOutlined />}
            title={intl.formatMessage({
              id: hasKeyword
                ? 'collab.noMatchingConversations'
                : 'collab.noConversations',
            })}
            action={
              hasKeyword ? undefined : (
                <Button size="small" onClick={onCreateGroup}>
                  {intl.formatMessage({ id: 'collab.createGroup' })}
                </Button>
              )
            }
          />
        ) : (
          filtered.map((item) => {
            const title =
              conversationTitle(item) ||
              intl.formatMessage(
                { id: 'collab.untitledConversation' },
                { id: item.id },
              );
            const isGroup = item.type === IM_CONVERSATION_TYPE.GROUP;
            const preview =
              conversationPreview(item, recalledLabel) ||
              intl.formatMessage({ id: 'collab.noMessagesPreview' });
            const time = formatListTime(
              item.lastMessageAt || item.lastMessage?.createdAt,
              yesterdayLabel,
            );
            const avatarSrc =
              item.avatar || (item.selfConversation ? currentUserAvatar : '');
            const unread = Number(item.unread || 0);
            return (
              <Dropdown
                key={item.id}
                trigger={['contextMenu']}
                menu={{
                  items: [
                    {
                      key: item.pinned
                        ? COLLAB_CONVERSATION_ACTION.UNPIN
                        : COLLAB_CONVERSATION_ACTION.PIN,
                      label: intl.formatMessage({
                        id: item.pinned ? 'collab.unpin' : 'collab.pin',
                      }),
                    },
                    { type: 'divider' },
                    {
                      key: COLLAB_CONVERSATION_ACTION.CLEAR_HISTORY,
                      label: intl.formatMessage({ id: 'collab.clearHistory' }),
                    },
                    {
                      key: COLLAB_CONVERSATION_ACTION.HIDE,
                      label: intl.formatMessage({
                        id: 'collab.hideConversation',
                      }),
                    },
                  ],
                  onClick: ({ key, domEvent }) => {
                    domEvent.stopPropagation();
                    onConversationAction(item, key as CollabConversationAction);
                  },
                }}
              >
                <button
                  type="button"
                  className={`collab-conversation-item ${item.id === activeId ? 'active' : ''} ${item.pinned ? 'pinned' : ''}`}
                  onClick={() => onSelect(item.id)}
                >
                  <CollabAvatar
                    name={title}
                    src={avatarSrc || undefined}
                    shape={isGroup ? 'square' : 'circle'}
                    size="md"
                  />
                  <span className="collab-conversation-main">
                    <span className="collab-conversation-top">
                      <strong
                        className="collab-conversation-title"
                        title={title}
                      >
                        {item.pinned ? (
                          <PushpinFilled
                            className="collab-conversation-pin"
                            title={intl.formatMessage({
                              id: 'collab.pinnedConversation',
                            })}
                          />
                        ) : null}
                        <span>{title}</span>
                      </strong>
                      {time ? (
                        <span className="collab-conversation-time">{time}</span>
                      ) : null}
                    </span>
                    <span className="collab-conversation-sub">
                      <span className="collab-conversation-preview">
                        {preview}
                      </span>
                      {unread > 0 ? (
                        <span className="collab-unread-badge">
                          {unread > 99 ? '99+' : unread}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </button>
              </Dropdown>
            );
          })
        )}
        {hasNextPage && !loading ? (
          <div className="collab-load-more">
            <Button
              type="text"
              size="small"
              block
              loading={fetchingNextPage}
              onClick={onLoadMore}
            >
              {intl.formatMessage({ id: 'collab.loadMore' })}
            </Button>
          </div>
        ) : null}
      </div>
    </aside>
  );
}
