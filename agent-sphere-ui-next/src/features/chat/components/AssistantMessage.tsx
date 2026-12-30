import {
  CheckOutlined,
  CopyOutlined,
  DislikeFilled,
  DislikeOutlined,
  DownOutlined,
  LikeFilled,
  LikeOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { App as AntApp } from 'antd';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Markdown, type MarkdownImageInfo } from '@/components/ui/Markdown';
import { FEEDBACK_VALUE } from '@/constants/status';
import { TIMING } from '@/constants/timing';
import { AttachmentImage } from '@/features/chat/components/AttachmentImage';
import { CHAT_TIMELINE_STICK_THRESHOLD } from '@/features/chat/constants';
import {
  dedupeTimelineImages,
  isExternalImageUrl,
  replyReferencesImage,
  resolveFileKeyFromUrl,
  timelineImageKey,
} from '@/features/chat/timelineImageModel';
import { DocumentRefChip } from '@/features/documents/components/DocumentRefChip';
import { useDocumentPreviewOptional } from '@/features/documents/DocumentPreviewContext';
import { splitDocumentRefs } from '@/features/documents/documentRef';
import { rowImages, type TimelineImageRef } from '@/models/timeline';
import { sessionApi } from '@/services/agentSphere/sessions';
import { toErrorMessage } from '@/services/http';
import { copyPlainText } from '@/utils/clipboard';

interface AssistantMessageProps {
  row?: Record<string, any>;
  sessionId?: number;
  assistantName: string;
  modelName?: string;
  thinking: string;
  reply: string;
  streaming?: boolean;
  readOnly?: boolean;
  images?: TimelineImageRef[];
}

export function AssistantMessage(props: AssistantMessageProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const previewContext = useDocumentPreviewOptional();
  const content = props.row?.content || {};
  const thinking = props.thinking.trim();
  const reply = props.reply.trim();
  const hasThinking = Boolean(thinking);
  const hasReply = Boolean(reply);
  const galleryImages = useMemo(() => {
    const merged = dedupeTimelineImages([
      ...rowImages(props.row),
      ...(props.images ?? []),
    ]);
    return merged.filter((image) => !replyReferencesImage(reply, image));
  }, [props.row, props.images, reply]);
  const renderInlineText = useCallback(
    (text: string) => {
      if (props.streaming || !previewContext) return text;
      const segments = splitDocumentRefs(text);
      if (segments.length === 1 && segments[0].type === 'text') return text;
      let refIndex = 0;
      return segments.map((segment) =>
        segment.type === 'documentRef' ? (
          <DocumentRefChip
            key={`doc-ref-${segment.documentId}-${refIndex++}`}
            documentRef={segment}
            onOpen={previewContext.openDocumentPreview}
          />
        ) : (
          segment.text
        ),
      );
    },
    [previewContext, props.streaming],
  );
  const renderImage = useCallback((image: MarkdownImageInfo) => {
    const fileKey = resolveFileKeyFromUrl(image.src);
    if (fileKey) return <AttachmentImage fileKey={fileKey} />;
    if (isExternalImageUrl(image.src)) {
      return <AttachmentImage url={image.src} />;
    }
    return undefined;
  }, []);
  const [reasoningOpen, setReasoningOpen] = useState(
    Boolean(props.streaming) && !hasReply && hasThinking,
  );
  const [feedback, setFeedback] = useState<string | undefined>(
    typeof content.feedback === 'string' ? content.feedback : undefined,
  );
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | undefined>(undefined);
  const reasoningContentRef = useRef<HTMLPreElement>(null);
  const reasoningStickToBottomRef = useRef(true);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleReasoningScroll = useCallback(() => {
    const node = reasoningContentRef.current;
    if (!node) return;
    reasoningStickToBottomRef.current =
      node.scrollHeight - node.scrollTop - node.clientHeight <=
      CHAT_TIMELINE_STICK_THRESHOLD;
  }, []);

  const toggleReasoning = () => {
    const next = !reasoningOpen;
    if (next) reasoningStickToBottomRef.current = true;
    setReasoningOpen(next);
  };

  useLayoutEffect(() => {
    if (!reasoningOpen || !props.streaming) return;
    if (!reasoningStickToBottomRef.current) return;
    const node = reasoningContentRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [thinking, reasoningOpen, props.streaming]);

  const copyReply = async () => {
    if (!props.reply) return;
    try {
      await copyPlainText(props.reply);
      setCopied(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
      }, TIMING.COPY_RESET_MS);
    } catch {
      message.error(intl.formatMessage({ id: 'chat.copyFailed' }));
    }
  };

  useEffect(() => {
    setFeedback(
      typeof content.feedback === 'string' ? content.feedback : undefined,
    );
  }, [content.feedback]);

  useEffect(() => {
    if (!props.streaming || hasReply) setReasoningOpen(false);
  }, [hasReply, props.streaming]);

  const durationMs = Number(content.durationMs);
  const seconds =
    Number.isFinite(durationMs) && durationMs > 0
      ? Math.max(1, Math.round(durationMs / 1000))
      : null;
  const interactionId = props.row?.refInteractionId;
  const canFeedback =
    !props.readOnly &&
    Boolean(props.sessionId) &&
    interactionId != null &&
    (hasReply || hasThinking);

  const reasoningLabel =
    !hasReply && props.streaming
      ? intl.formatMessage({ id: 'chat.reasoningThinking' })
      : seconds != null
        ? intl.formatMessage({ id: 'chat.reasoningThoughtFor' }, { seconds })
        : intl.formatMessage({ id: 'chat.reasoningThought' });

  const submitFeedback = async (value: 'LIKE' | 'DISLIKE') => {
    if (!canFeedback || submittingFeedback) return;
    const next = feedback === value ? FEEDBACK_VALUE.NONE : value;
    const previous = feedback;
    setFeedback(next === FEEDBACK_VALUE.NONE ? undefined : next);
    setSubmittingFeedback(true);
    try {
      await sessionApi.feedback(
        props.sessionId as number,
        Number(interactionId),
        props.row?.runId ?? undefined,
        next,
      );
    } catch (error) {
      setFeedback(previous);
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'chat.feedbackFailed' }),
        ),
      );
    } finally {
      setSubmittingFeedback(false);
    }
  };

  return (
    <>
      <div className="msg-meta">
        <strong>{props.assistantName}</strong>
        {props.modelName ? <span>{props.modelName}</span> : null}
      </div>
      {hasThinking ? (
        <div className="assistant-reasoning">
          <button
            type="button"
            className="reasoning-toggle"
            onClick={toggleReasoning}
            aria-expanded={reasoningOpen}
          >
            {reasoningOpen ? <DownOutlined /> : <RightOutlined />}
            <span>{reasoningLabel}</span>
          </button>
          {reasoningOpen ? (
            <div className="reasoning-collapse open">
              <div className="reasoning-collapse-inner">
                <pre
                  ref={reasoningContentRef}
                  className="reasoning-content"
                  onScroll={handleReasoningScroll}
                >
                  {thinking}
                </pre>
              </div>
            </div>
          ) : (
            <div className="reasoning-collapse" aria-hidden="true">
              <div className="reasoning-collapse-inner">
                <pre className="reasoning-content">{thinking}</pre>
              </div>
            </div>
          )}
        </div>
      ) : null}
      {hasReply ? (
        <div className="assistant-body">
          <Markdown
            text={reply}
            renderInlineText={renderInlineText}
            renderImage={renderImage}
          />
        </div>
      ) : null}
      {galleryImages.length ? (
        <div className="chat-tool-attachments assistant-attachments">
          {galleryImages.map((image, index) => (
            <AttachmentImage
              key={timelineImageKey(image) || index}
              fileKey={image.fileKey}
              contentType={image.contentType}
              url={image.url}
            />
          ))}
        </div>
      ) : null}
      {canFeedback || hasReply ? (
        <div className="assistant-feedback">
          {canFeedback ? (
            <>
              <button
                type="button"
                className={`feedback-btn ${feedback === FEEDBACK_VALUE.LIKE ? 'active like' : ''}`}
                disabled={submittingFeedback}
                aria-pressed={feedback === FEEDBACK_VALUE.LIKE}
                title={intl.formatMessage({ id: 'chat.like' })}
                aria-label={intl.formatMessage({ id: 'chat.like' })}
                onClick={() => void submitFeedback(FEEDBACK_VALUE.LIKE)}
              >
                {feedback === FEEDBACK_VALUE.LIKE ? (
                  <LikeFilled />
                ) : (
                  <LikeOutlined />
                )}
              </button>
              <button
                type="button"
                className={`feedback-btn ${feedback === FEEDBACK_VALUE.DISLIKE ? 'active dislike' : ''}`}
                disabled={submittingFeedback}
                aria-pressed={feedback === FEEDBACK_VALUE.DISLIKE}
                title={intl.formatMessage({ id: 'chat.dislike' })}
                aria-label={intl.formatMessage({ id: 'chat.dislike' })}
                onClick={() => void submitFeedback(FEEDBACK_VALUE.DISLIKE)}
              >
                {feedback === FEEDBACK_VALUE.DISLIKE ? (
                  <DislikeFilled />
                ) : (
                  <DislikeOutlined />
                )}
              </button>
            </>
          ) : null}
          {hasReply ? (
            <button
              type="button"
              className="feedback-btn"
              title={intl.formatMessage({
                id: copied ? 'chat.copied' : 'chat.copy',
              })}
              aria-label={intl.formatMessage({
                id: copied ? 'chat.copied' : 'chat.copy',
              })}
              onClick={() => void copyReply()}
            >
              {copied ? <CheckOutlined /> : <CopyOutlined />}
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
