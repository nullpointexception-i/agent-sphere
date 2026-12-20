import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  LoadingOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import {
  BACKGROUND_JOB_STATUS,
  backgroundJobScreenshotImages,
  backgroundJobStatus,
  backgroundJobStatusLabelKey,
  backgroundJobStatusTone,
  isRunningBackgroundJob,
} from '@/features/chat/backgroundJobModel';
import { AttachmentImage } from '@/features/chat/components/AttachmentImage';
import { formatDuration, toFiniteNumber } from '@/features/chat/toolModel';
import type { TimelineRow } from '@/models/timeline';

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
  const duration = formatDuration(toFiniteNumber(content.durationMs));
  const images = backgroundJobScreenshotImages(content);
  const statusLabel = intl.formatMessage({
    id: backgroundJobStatusLabelKey(status),
  });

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
        {duration ? (
          <span className="tool-card-meta">
            <span className="tool-card-duration">{duration}</span>
          </span>
        ) : null}
      </div>
      {error ? <p className="background-job-error">{error}</p> : null}
      {text && !running && text !== error ? (
        <p className="background-job-result">{text}</p>
      ) : null}
      {images.length ? (
        <div className="chat-tool-attachments">
          {images.map((image, index) => (
            <AttachmentImage
              key={image.fileKey || index}
              fileKey={image.fileKey}
              contentType={image.contentType}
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
