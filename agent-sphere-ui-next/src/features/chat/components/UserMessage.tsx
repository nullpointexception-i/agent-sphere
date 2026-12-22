import {
  CheckOutlined,
  CopyOutlined,
  LoadingOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { TIMING } from '@/constants/timing';
import { AttachmentImage } from '@/features/chat/components/AttachmentImage';
import { resolvePendingInputView } from '@/features/chat/pendingInputModel';
import { rowImages, rowText, type TimelineRow } from '@/models/timeline';
import { copyPlainText } from '@/utils/clipboard';

interface UserMessageProps {
  row: TimelineRow;
  onWithdrawPendingInput?: (messageId: string) => Promise<void> | void;
  readOnly?: boolean;
}

export function UserMessage(props: UserMessageProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const [copied, setCopied] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const copyTimerRef = useRef<number | undefined>(undefined);
  const text = rowText(props.row);
  const images = rowImages(props.row);
  const pending = resolvePendingInputView(props.row);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const copyText = async () => {
    if (!text) return;
    try {
      await copyPlainText(text);
      setCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, TIMING.COPY_RESET_MS);
    } catch {
      message.error(intl.formatMessage({ id: 'chat.copyFailed' }));
    }
  };

  const withdraw = async () => {
    if (!pending?.withdrawable || !pending.messageId || withdrawing) return;
    setWithdrawing(true);
    try {
      await props.onWithdrawPendingInput?.(pending.messageId);
    } finally {
      setWithdrawing(false);
    }
  };

  const copyLabel = intl.formatMessage({
    id: copied ? 'chat.copied' : 'chat.copy',
  });

  return (
    <div className="user-message-shell">
      <div className="user-bubble">
        {pending ? (
          <div className="user-bubble-meta">
            <span className="tag-pill">
              {intl.formatMessage({ id: pending.modeLabelKey })}
            </span>
            <span className={`tag-pill ${pending.statusTone}`.trim()}>
              {intl.formatMessage({ id: pending.statusLabelKey })}
            </span>
            {pending.withdrawable &&
            !props.readOnly &&
            props.onWithdrawPendingInput ? (
              <button
                type="button"
                className="user-bubble-withdraw"
                disabled={withdrawing}
                onClick={() => void withdraw()}
              >
                {withdrawing ? <LoadingOutlined spin /> : null}
                <span>
                  {intl.formatMessage({
                    id: 'chat.pendingInput.withdraw',
                  })}
                </span>
              </button>
            ) : null}
          </div>
        ) : null}
        {text ? <span>{text}</span> : null}
        {images.length ? (
          <div className="chat-user-attachments">
            {images.map((image, imageIndex) => (
              <AttachmentImage
                key={image.fileKey || imageIndex}
                fileKey={image.fileKey}
                contentType={image.contentType}
              />
            ))}
          </div>
        ) : null}
      </div>
      {text ? (
        <div className="user-message-actions">
          <button
            type="button"
            className={`user-copy-btn ${copied ? 'copied' : ''}`}
            title={copyLabel}
            aria-label={copyLabel}
            onClick={() => void copyText()}
          >
            {copied ? <CheckOutlined /> : <CopyOutlined />}
          </button>
        </div>
      ) : null}
    </div>
  );
}
