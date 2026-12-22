import { useIntl } from '@umijs/max';
import { useState } from 'react';
import {
  type MessageNavTurn,
  markdownToPreviewText,
  messageNavTickWidth,
} from '@/features/chat/messageNav';

interface MessageNavigationLadderProps {
  turns: MessageNavTurn[];
  activeKey?: string;
  onJump: (key: string) => void;
}

export function MessageNavigationLadder(props: MessageNavigationLadderProps) {
  const intl = useIntl();
  const [hoveredKey, setHoveredKey] = useState<string | undefined>(undefined);
  const [focusedKey, setFocusedKey] = useState<string | undefined>(undefined);

  if (!props.turns.length) return null;

  const previewKey = hoveredKey ?? focusedKey;
  const previewTurn = previewKey
    ? props.turns.find((turn) => turn.key === previewKey)
    : undefined;
  const highlightedKey = previewKey ?? props.activeKey;
  const highlightedIndex = props.turns.findIndex(
    (turn) => turn.key === highlightedKey,
  );

  const userTextFor = (turn: MessageNavTurn) =>
    markdownToPreviewText(turn.userText) ||
    intl.formatMessage({
      id: turn.hasImages ? 'chat.navImageMessage' : 'chat.navEmptyMessage',
    });
  const replyTextFor = (turn: MessageNavTurn) =>
    markdownToPreviewText(turn.replyText) ||
    intl.formatMessage({ id: 'chat.navReplyPending' });
  const primaryTextFor = (turn: MessageNavTurn) =>
    turn.userText || turn.hasImages ? userTextFor(turn) : replyTextFor(turn);

  const hasPrimaryText =
    Boolean(previewTurn?.userText) || Boolean(previewTurn?.hasImages);
  return (
    <div
      className="chat-nav-wrap"
      onMouseLeave={() => setHoveredKey(undefined)}
    >
      <nav
        className="chat-nav-rail"
        aria-label={intl.formatMessage({ id: 'chat.messageNav' })}
      >
        {props.turns.map((turn, index) => {
          const active = turn.key === highlightedKey;
          return (
            <button
              key={turn.key}
              type="button"
              className={`chat-nav-tick ${active ? 'active' : ''}`}
              aria-label={
                primaryTextFor(turn) ||
                intl.formatMessage({ id: 'chat.navJumpToMessage' })
              }
              aria-current={
                turn.key === props.activeKey ? 'location' : undefined
              }
              onMouseEnter={() => setHoveredKey(turn.key)}
              onFocus={() => setFocusedKey(turn.key)}
              onBlur={() =>
                setFocusedKey((current) =>
                  current === turn.key ? undefined : current,
                )
              }
              onClick={(event) => {
                props.onJump(turn.key);
                setHoveredKey(undefined);
                setFocusedKey(undefined);
                event.currentTarget.blur();
              }}
            >
              <span
                style={{
                  width: messageNavTickWidth(index, highlightedIndex),
                }}
              />
            </button>
          );
        })}
      </nav>
      {previewTurn ? (
        <div className="chat-nav-card" role="tooltip">
          <div className="chat-nav-card-user">
            {hasPrimaryText
              ? userTextFor(previewTurn)
              : primaryTextFor(previewTurn)}
          </div>
          {hasPrimaryText ? (
            <div className="chat-nav-card-reply">
              {replyTextFor(previewTurn)}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
