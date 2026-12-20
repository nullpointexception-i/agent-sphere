import {
  DownloadOutlined,
  FileOutlined,
  LoadingOutlined,
  PictureOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useState } from 'react';
import { Markdown } from '@/components/ui/Markdown';
import { downloadImAttachment } from '../attachments';
import { parseCardContent } from '../cardModel';
import {
  ATTACHMENT_IMAGE_CONTENT_TYPE_PREFIX,
  IM_CONVERSATION_TYPE,
  IM_MESSAGE_TYPE,
  IM_SENDER_TYPE,
  MESSAGE_TYPE_FALLBACK_KEYS,
} from '../constants';
import {
  formatFileSize,
  formatMessageTime,
  type ImMessage,
  isOwnMessage,
  isRecalledMessage,
  isSystemMessage,
  messageAttachment,
  messageText,
} from '../model';
import { CollabAvatar } from './CollabAvatar';
import { MessageCard } from './MessageCard';

interface MessageItemProps {
  message: ImMessage;
  conversationId?: number;
  conversationType?: string;
  currentUserId?: number;
  currentUserName?: string;
  currentUserAvatar?: string;
  pending?: boolean;
}

export function MessageItem({
  message,
  conversationId,
  conversationType,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  pending = false,
}: MessageItemProps) {
  const intl = useIntl();
  const { message: toast } = AntApp.useApp();
  const [downloading, setDownloading] = useState(false);

  if (isRecalledMessage(message)) {
    return (
      <div className="collab-system-row">
        {intl.formatMessage({ id: 'collab.recalledMessage' })}
      </div>
    );
  }

  if (isSystemMessage(message)) {
    return (
      <div className="collab-system-row">
        {messageText(message) ||
          intl.formatMessage({ id: 'collab.systemMessage' })}
      </div>
    );
  }

  const self = isOwnMessage(message, currentUserId);
  const agent = message.senderType === IM_SENDER_TYPE.AGENT;
  const ownAgent =
    agent &&
    message.ownAgent === true &&
    conversationType === IM_CONVERSATION_TYPE.GROUP;
  const attachment = messageAttachment(message);
  const rawText = messageText(message);
  const displayText =
    attachment && rawText === attachment.fileName ? '' : rawText;
  const fallbackKey = message.type
    ? MESSAGE_TYPE_FALLBACK_KEYS[message.type]
    : undefined;
  const fallbackText = fallbackKey
    ? intl.formatMessage({ id: fallbackKey })
    : intl.formatMessage({ id: 'collab.emptyMessage' });
  const bubbleText = displayText || (!attachment ? fallbackText : '');
  const card = parseCardContent(message);
  const isImageAttachment =
    message.type === IM_MESSAGE_TYPE.IMAGE ||
    (attachment?.contentType || '').startsWith(
      ATTACHMENT_IMAGE_CONTENT_TYPE_PREFIX,
    );
  const useMarkdown =
    agent &&
    !attachment &&
    !card &&
    Boolean(displayText) &&
    (message.type === IM_MESSAGE_TYPE.MARKDOWN ||
      message.type === IM_MESSAGE_TYPE.TEXT ||
      !message.type);
  const senderName =
    message.senderName ||
    (agent
      ? intl.formatMessage({ id: 'collab.agentSender' })
      : intl.formatMessage({ id: 'collab.memberSender' }));
  const senderLabel = message.senderName
    ? `${message.senderName}${
        message.senderOwnerName ? ` (${message.senderOwnerName})` : ''
      }`
    : senderName;
  const metaName = self
    ? intl.formatMessage({ id: 'collab.selfTag' })
    : senderLabel;
  const time = formatMessageTime(message.createdAt);
  const avatarName = self
    ? currentUserName || senderName
    : message.senderName || senderName;
  const avatarSrc = self ? currentUserAvatar : undefined;

  const handleDownload = async () => {
    if (!attachment || downloading) return;
    setDownloading(true);
    try {
      await downloadImAttachment(attachment);
    } catch {
      toast.error(intl.formatMessage({ id: 'collab.downloadFailed' }));
    } finally {
      setDownloading(false);
    }
  };

  const renderAttachment = () => {
    if (!attachment) return null;
    const sizeText = formatFileSize(attachment.sizeBytes);
    return (
      <button
        type="button"
        className="collab-attachment-btn"
        disabled={downloading}
        title={intl.formatMessage({ id: 'collab.downloadAttachment' })}
        aria-label={intl.formatMessage({ id: 'collab.downloadAttachment' })}
        onClick={() => void handleDownload()}
      >
        <span className="collab-attachment-icon">
          {isImageAttachment ? <PictureOutlined /> : <FileOutlined />}
        </span>
        <span className="collab-attachment-info">
          <strong title={attachment.fileName}>{attachment.fileName}</strong>
          {sizeText ? <small>{sizeText}</small> : null}
        </span>
        <span className="collab-attachment-download">
          {downloading ? <LoadingOutlined spin /> : <DownloadOutlined />}
        </span>
      </button>
    );
  };

  return (
    <div
      className={`collab-message ${self ? 'own' : ''} ${ownAgent ? 'agent-self' : ''} ${agent ? 'agent' : ''}`}
    >
      <CollabAvatar
        name={avatarName}
        src={avatarSrc}
        shape="circle"
        size="sm"
      />
      <div className="collab-message-main">
        <div className="collab-message-meta">
          <strong>{metaName}</strong>
          {time ? <span>{time}</span> : null}
        </div>
        {card ? (
          <MessageCard
            message={message}
            conversationId={conversationId ?? message.conversationId}
          />
        ) : (
          <div
            className={`collab-message-bubble ${useMarkdown ? 'is-markdown' : ''} ${attachment ? 'has-attachment' : ''}`}
          >
            {useMarkdown ? (
              <Markdown text={displayText} />
            ) : bubbleText ? (
              <div className="collab-message-text">{bubbleText}</div>
            ) : null}
            {renderAttachment()}
          </div>
        )}
        {pending ? (
          <span className="collab-message-status">
            {intl.formatMessage({ id: 'collab.sending' })}
          </span>
        ) : null}
      </div>
    </div>
  );
}
