import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  LoadingOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useEffect, useState } from 'react';
import { TIMING } from '@/constants/timing';
import {
  BACKGROUND_JOB_STATUS,
  backgroundJobCommand,
  backgroundJobElapsedMs,
  backgroundJobScreenshotImages,
  backgroundJobStatus,
  backgroundJobStatusLabelKey,
  backgroundJobStatusTone,
  formatBackgroundJobDuration,
  isRunningBackgroundJob,
} from '@/features/chat/backgroundJobModel';
import { AttachmentImage } from '@/features/chat/components/AttachmentImage';
import { dedupeTimelineImages } from '@/features/chat/timelineImageModel';
import { rowImages, type TimelineRow } from '@/models/timeline';

interface BackgroundJobCardProps {
  row: TimelineRow;
  title: string;
  stopping?: boolean;
  onStop?: (jobId: string) => Promise<void> | void;
}

function jobStatusIcon(status: string) {
  if (status === BACKGROUND_JOB_STATUS.RUNNING) {
    return <LoadingOutlined spin />;
  }
  if (status === BACKGROUND_JOB_STATUS.SUCCEEDED) {
    return <CheckCircleOutlined />;
  }
  if (status === BACKGROUND_JOB_STATUS.CANCELLED) {
    return <StopOutlined />;
  }
  return <CloseCircleOutlined />;
}

export function BackgroundJobCard(props: BackgroundJobCardProps) {
  const intl = useIntl();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const content = props.row?.content || {};
  const status = backgroundJobStatus(content);
  const running = isRunningBackgroundJob(content);
  const tone = backgroundJobStatusTone(status);
  const jobId = String(content.jobId ?? props.row?.refJobId ?? '');
  const canStop =
    running &&
    content.canStop !== false &&
    Boolean(jobId) &&
    typeof props.onStop === 'function';
  const text = typeof content.text === 'string' ? content.text.trim() : '';
  const error =
    typeof content.errorMessage === 'string' ? content.errorMessage.trim() : '';
  const command = backgroundJobCommand(content);
  const elapsed = formatBackgroundJobDuration(
    backgroundJobElapsedMs({ ...content, status }, nowMs),
  );
  const images = dedupeTimelineImages([
    ...rowImages(props.row),
    ...backgroundJobScreenshotImages(content),
  ]);
  const statusLabel = intl.formatMessage({
    id: backgroundJobStatusLabelKey(status),
  });

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(
      () => setNowMs(Date.now()),
      TIMING.CLOCK_TICK_MS,
    );
    return () => window.clearInterval(timer);
  }, [running]);

  return (
    <div
      className={`tool-card background-job-card ${tone} ${
        running ? 'is-active' : ''
      }`}
    >
      <div className="tool-card-head">
        <span className="tool-card-icon">{jobStatusIcon(status)}</span>
        <strong>{props.title}</strong>
        <span className={`timeline-state-pill ${tone}`}>{statusLabel}</span>
        {elapsed ? (
          <span className="tool-card-meta">
            <span className="tool-card-duration">{elapsed}</span>
          </span>
        ) : null}
      </div>
      {command ? (
        <div className="background-job-command" title={command}>
          <span className="background-job-command-prompt">&gt;</span>
          <code>{command}</code>
        </div>
      ) : null}
      {error ? <p className="background-job-error">{error}</p> : null}
      {text && !running && text !== error ? (
        <p className="background-job-result">{text}</p>
      ) : null}
      {images.length ? (
        <div className="chat-tool-attachments">
          {images.map((image, index) => (
            <AttachmentImage
              key={image.fileKey || image.url || index}
              fileKey={image.fileKey}
              contentType={image.contentType}
              url={image.url}
            />
          ))}
        </div>
      ) : null}
      {canStop ? (
        <div className="tool-card-actions">
          <button
            type="button"
            className="tool-card-action-btn background-job-stop-btn"
            disabled={props.stopping}
            onClick={() => void props.onStop?.(jobId)}
            title={intl.formatMessage({ id: 'chat.backgroundJob.stopTask' })}
          >
            {props.stopping ? <LoadingOutlined spin /> : <StopOutlined />}
            <span>
              {intl.formatMessage({
                id: props.stopping
                  ? 'chat.backgroundJob.stopping'
                  : 'chat.backgroundJob.stop',
              })}
            </span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
