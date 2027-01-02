import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  DownOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useEffect, useState } from 'react';
import { TIMING } from '@/constants/timing';
import { AttachmentImage } from '@/features/chat/components/AttachmentImage';
import { ToolIcon } from '@/features/chat/components/ToolIcon';
import { ToolRawPanel } from '@/features/chat/components/ToolRawPanel';
import { ToolReason } from '@/features/chat/components/ToolReason';
import { WAIT_PROGRESS_MAX } from '@/features/chat/constants';
import {
  formatWaitClock,
  formatWaitDuration,
  parseWaitView,
  prettyRaw,
  toolCallReason,
  waitPhase,
} from '@/features/chat/toolModel';
import {
  rowState,
  type TimelineImageRef,
  type TimelineRow,
} from '@/models/timeline';

interface WaitToolCardProps {
  row: TimelineRow;
  images: TimelineImageRef[];
}

export function WaitToolCard(props: WaitToolCardProps) {
  const intl = useIntl();
  const [rawOpen, setRawOpen] = useState(false);
  const content = props.row?.content || {};
  const phase = waitPhase(rowState(props.row));
  const waiting = phase === 'waiting';
  const failed = phase === 'failed';
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(
      () => setNow(Date.now()),
      TIMING.CLOCK_TICK_MS,
    );
    return () => window.clearInterval(timer);
  }, [waiting]);

  const view = parseWaitView(content);
  const reason = toolCallReason(content);
  const argsText = prettyRaw(content.args);
  const artifactText = prettyRaw(content.artifact);
  const hasRaw = Boolean(argsText || artifactText);
  const deadline =
    view.startedAtMs != null && view.waitMs != null
      ? view.startedAtMs + view.waitMs
      : null;
  const remainingMs =
    waiting && deadline != null ? Math.max(0, deadline - now) : null;
  const liveElapsedMs = waiting
    ? view.startedAtMs != null
      ? Math.max(0, now - view.startedAtMs)
      : null
    : view.elapsedMs;
  const totalMs = view.waitMs ?? view.elapsedMs;
  const progress =
    waiting && totalMs != null && totalMs > 0 && liveElapsedMs != null
      ? Math.min(1, Math.max(0, liveElapsedMs / totalMs))
      : null;

  const labelId = failed
    ? 'chat.toolWait.failed'
    : phase === 'cancelled'
      ? 'chat.toolWait.cancelled'
      : phase === 'completed'
        ? 'chat.toolWait.completed'
        : 'chat.toolWait.running';
  const statusLabel = intl.formatMessage({ id: labelId });
  const tone = failed
    ? 'red'
    : phase === 'cancelled'
      ? 'amber'
      : phase === 'completed'
        ? 'green'
        : 'blue';

  const remainingText = formatWaitDuration(remainingMs);
  const totalText = formatWaitDuration(totalMs);
  const elapsedText = formatWaitDuration(liveElapsedMs);
  let durationText = '';
  if (waiting) {
    if (remainingText && totalText) {
      durationText = intl.formatMessage(
        { id: 'chat.toolWait.remaining' },
        { remaining: remainingText, total: totalText },
      );
    } else if (totalText) {
      durationText = intl.formatMessage(
        { id: 'chat.toolWait.total' },
        { total: totalText },
      );
    } else if (elapsedText) {
      durationText = intl.formatMessage(
        { id: 'chat.toolWait.elapsed' },
        { elapsed: elapsedText },
      );
    }
  } else if (elapsedText) {
    durationText = intl.formatMessage(
      { id: 'chat.toolWait.elapsed' },
      { elapsed: elapsedText },
    );
  }

  const resumedClock =
    phase === 'completed'
      ? formatWaitClock(view.resumedAtRaw, view.resumedAtMs, intl.locale)
      : null;
  const resumedText = resumedClock
    ? intl.formatMessage(
        { id: 'chat.toolWait.resumedAt' },
        { time: resumedClock },
      )
    : '';
  const percent =
    progress != null ? Math.round(progress * WAIT_PROGRESS_MAX) : null;
  const icon =
    phase === 'completed' ? (
      <CheckCircleOutlined />
    ) : failed ? (
      <CloseCircleOutlined />
    ) : (
      <ToolIcon visual="wait" />
    );

  return (
    <div
      className={`tool-card wait-card ${tone} ${waiting ? 'is-active is-waiting' : ''}`}
    >
      <div className="tool-card-head">
        <span className="tool-card-icon wait-card-icon">{icon}</span>
        <strong className="wait-card-label">{statusLabel}</strong>
        {durationText ? (
          <span className="wait-card-detail">{durationText}</span>
        ) : null}
        {resumedText ? (
          <span className="wait-card-detail">{resumedText}</span>
        ) : null}
        {hasRaw ? (
          <span className="tool-card-meta">
            <button
              type="button"
              className="tool-card-expand"
              aria-expanded={rawOpen}
              onClick={() => setRawOpen((open) => !open)}
            >
              {intl.formatMessage({ id: 'chat.toolRawData' })}
              {rawOpen ? <DownOutlined /> : <RightOutlined />}
            </button>
          </span>
        ) : null}
      </div>
      <ToolReason reason={reason} />
      {waiting ? (
        <div
          className={`wait-progress ${progress == null ? 'indeterminate' : ''}`}
          role="progressbar"
          aria-label={statusLabel}
          aria-valuemin={0}
          aria-valuemax={WAIT_PROGRESS_MAX}
          aria-valuenow={percent ?? undefined}
        >
          <div
            className="wait-progress-fill"
            style={percent != null ? { width: `${percent}%` } : undefined}
          />
        </div>
      ) : null}
      {failed && view.error ? (
        <p className="wait-card-error">{view.error}</p>
      ) : null}
      {rawOpen && hasRaw ? (
        <ToolRawPanel argsText={argsText} artifactText={artifactText} />
      ) : null}
      {props.images.length ? (
        <div className="chat-tool-attachments">
          {props.images.map((image, index) => (
            <AttachmentImage
              key={image.fileKey || image.url || index}
              fileKey={image.fileKey}
              contentType={image.contentType}
              url={image.url}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
