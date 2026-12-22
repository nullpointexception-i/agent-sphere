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
import { useEffect, useRef, useState } from 'react';
import { Markdown } from '@/components/ui/Markdown';
import { FEEDBACK_VALUE } from '@/constants/status';
import { TIMING } from '@/constants/timing';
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
}

export function AssistantMessage(props: AssistantMessageProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const content = props.row?.content || {};
  const thinking = props.thinking.trim();
  const reply = props.reply.trim();
  const hasThinking = Boolean(thinking);
  const hasReply = Boolean(reply);
  const [reasoningOpen, setReasoningOpen] = useState(
    Boolean(props.streaming) && !hasReply && hasThinking,
  );
  const [feedback, setFeedback] = useState<string | undefined>(
    typeof content.feedback === 'string' ? content.feedback : undefined,
  );
  const [submittingFeedback, setSubmittingFeedback] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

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
            onClick={() => setReasoningOpen((open) => !open)}
            aria-expanded={reasoningOpen}
          >
            {reasoningOpen ? <DownOutlined /> : <RightOutlined />}
            <span>{reasoningLabel}</span>
          </button>
          {reasoningOpen ? (
            <div className="reasoning-collapse open">
              <div className="reasoning-collapse-inner">
                <pre className="reasoning-content">{thinking}</pre>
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
          <Markdown text={reply} />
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
