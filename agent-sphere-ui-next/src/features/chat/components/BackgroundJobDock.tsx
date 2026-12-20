import {
  AppstoreOutlined,
  CodeOutlined,
  DownOutlined,
  GlobalOutlined,
  LoadingOutlined,
  StopOutlined,
  ToolOutlined,
  UpOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useEffect, useState } from 'react';
import {
  type BackgroundJobLike,
  backgroundJobKind,
  backgroundJobSummary,
  backgroundJobToolFields,
  isRunningBackgroundJob,
  normalizeRunningBackgroundJobs,
} from '@/features/chat/backgroundJobModel';
import { localizedToolName } from '@/features/chat/model';

interface BackgroundJobDockProps {
  jobs?: BackgroundJobLike[];
  stoppingJobIds?: Record<string, boolean>;
  onStop?: (jobId: string) => Promise<void> | void;
}

function jobIcon(job: BackgroundJobLike) {
  const kind = backgroundJobKind(job);
  if (kind === 'browser') return <GlobalOutlined />;
  if (kind === 'shell') return <CodeOutlined />;
  return <ToolOutlined />;
}

export function BackgroundJobDock(props: BackgroundJobDockProps) {
  const intl = useIntl();
  const [expanded, setExpanded] = useState(false);
  const runningJobs = normalizeRunningBackgroundJobs(props.jobs);
  const fallback = intl.formatMessage({ id: 'chat.backgroundJob.title' });

  useEffect(() => {
    if (!runningJobs.length && expanded) setExpanded(false);
  }, [runningJobs.length, expanded]);

  if (!runningJobs.length) return null;

  const summary =
    localizedToolName(intl.locale, backgroundJobToolFields(runningJobs[0])) ||
    backgroundJobSummary(runningJobs[0]) ||
    fallback;
  const dockText = intl.formatMessage(
    { id: 'chat.backgroundJob.dockSummary' },
    { count: runningJobs.length, summary },
  );

  return (
    <div className={`background-job-dock ${expanded ? 'is-expanded' : ''}`}>
      {expanded ? (
        <div className="background-job-dock-panel">
          {runningJobs.map((job, index) => {
            const jobId = String(job.jobId || '');
            const stopping = Boolean(props.stoppingJobIds?.[jobId]);
            const label =
              localizedToolName(intl.locale, backgroundJobToolFields(job)) ||
              backgroundJobSummary(job) ||
              fallback;
            const canStop =
              isRunningBackgroundJob(job) &&
              job.canStop !== false &&
              Boolean(jobId) &&
              typeof props.onStop === 'function';
            return (
              <div
                className="background-job-dock-row"
                key={jobId || `job-${index}`}
              >
                <span className="background-job-dock-row-icon">
                  {jobIcon(job)}
                </span>
                <span className="background-job-dock-row-label" title={label}>
                  {label}
                </span>
                {canStop ? (
                  <button
                    type="button"
                    className="background-job-dock-stop"
                    disabled={stopping}
                    onClick={() => jobId && void props.onStop?.(jobId)}
                    title={intl.formatMessage({
                      id: 'chat.backgroundJob.stopTask',
                    })}
                  >
                    {stopping ? <LoadingOutlined spin /> : <StopOutlined />}
                    <span>
                      {intl.formatMessage({ id: 'chat.backgroundJob.stop' })}
                    </span>
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      <button
        type="button"
        className="background-job-dock-pill"
        aria-expanded={expanded}
        title={summary}
        onClick={() => setExpanded((previous) => !previous)}
      >
        <span className="background-job-dock-pill-icon">
          <AppstoreOutlined />
        </span>
        <span className="background-job-dock-pill-text">{dockText}</span>
        {expanded ? <DownOutlined /> : <UpOutlined />}
      </button>
    </div>
  );
}
