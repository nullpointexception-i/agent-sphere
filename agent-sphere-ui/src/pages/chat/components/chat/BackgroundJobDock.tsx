import { CodeOutlined, GlobalOutlined, ToolOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useEffect, useState } from 'react';
import { useStyles } from '../../style';
import {
  type BackgroundJobLike,
  backgroundJobDockSummary,
  backgroundJobSummary,
  normalizeRunningBackgroundJobs,
} from './backgroundJobModel';

function DotsGridIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="currentColor"
      aria-hidden="true"
    >
      {[2, 7, 12].map((row) =>
        [2, 7, 12].map((col) => (
          <circle key={`${row}-${col}`} cx={col} cy={row} r="1.15" />
        )),
      )}
    </svg>
  );
}

function JobIcon({ job }: { job: BackgroundJobLike }) {
  const text = `${job.channel || ''} ${job.toolName || ''}`.toLowerCase();
  if (text.includes('browser') || text.includes('chrome')) {
    return <GlobalOutlined className="as-job-dock-icon" />;
  }
  if (
    text.includes('shell') ||
    text.includes('terminal') ||
    text.includes('cli') ||
    text.includes('local') ||
    text.includes('desktop') ||
    text.includes('device')
  ) {
    return <CodeOutlined className="as-job-dock-icon" />;
  }
  return <ToolOutlined className="as-job-dock-icon" />;
}

export interface BackgroundJobDockProps {
  jobs?: any[];
  stoppingJobIds?: Record<string, boolean>;
  onStop?: (jobId: string) => void;
  /** Height of the composer footer: the dock floats just above it, bottom-left. */
  bottomOffset?: number;
  canStop?: boolean;
}

/**
 * Floating bottom-left background task indicator:
 * collapsed pill = grid icon + "{count} 个 {summary}";
 * clicking expands the running tasks above it, each row showing a command-like
 * icon + summary + trailing Stop button.
 */
export function BackgroundJobDock({
  jobs,
  stoppingJobIds = {},
  onStop,
  bottomOffset = 0,
  canStop = true,
}: BackgroundJobDockProps) {
  const intl = useIntl();
  const { styles } = useStyles();
  const [expanded, setExpanded] = useState(false);
  const runningJobs = normalizeRunningBackgroundJobs(jobs);

  useEffect(() => {
    if (runningJobs.length === 0 && expanded) {
      setExpanded(false);
    }
  }, [runningJobs.length, expanded]);

  if (runningJobs.length === 0) {
    return null;
  }

  const fallback = intl.formatMessage({
    id: 'pages.chat.backgroundJob.title',
    defaultMessage: 'Background task',
  });
  const summary = backgroundJobDockSummary(runningJobs, fallback);
  const dockText = intl.formatMessage(
    {
      id: 'pages.chat.backgroundJob.dockSummary',
      defaultMessage: '{count} {summary}',
    },
    { count: runningJobs.length, summary },
  );

  return (
    <div
      className={styles.backgroundDock}
      style={{ bottom: bottomOffset + 12 }}
    >
      {expanded && (
        <div className={styles.backgroundDockPanel}>
          {runningJobs.map((job) => {
            const jobId = String(job.jobId || '');
            const stopping = Boolean(stoppingJobIds[jobId]);
            const label = backgroundJobSummary(job) || fallback;
            return (
              <div key={jobId} className={styles.backgroundDockRow}>
                <JobIcon job={job} />
                <span className={styles.backgroundDockRowSummary} title={label}>
                  {label}
                </span>
                {canStop && (
                  <button
                    type="button"
                    className={styles.backgroundDockStop}
                    title={intl.formatMessage({
                      id: 'pages.chat.backgroundJob.stopTask',
                      defaultMessage: 'Stop task',
                    })}
                    disabled={stopping || !jobId}
                    onClick={() => jobId && onStop?.(jobId)}
                  >
                    {intl.formatMessage({
                      id: 'pages.chat.backgroundJob.stop',
                      defaultMessage: 'Stop',
                    })}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      <button
        type="button"
        className={styles.backgroundDockPill}
        aria-expanded={expanded}
        title={summary}
        onClick={() => setExpanded((previous) => !previous)}
      >
        <DotsGridIcon />
        <span className={styles.backgroundDockSummary}>{dockText}</span>
      </button>
    </div>
  );
}
