import {
  backgroundJobDockSummary,
  backgroundJobSummary,
  isRunningBackgroundJob,
  normalizeRunningBackgroundJobs,
  removeBackgroundJob,
} from '../backgroundJobModel';

describe('backgroundJobModel', () => {
  it('detects running jobs from status or missing status', () => {
    expect(isRunningBackgroundJob({ status: 'RUNNING' })).toBe(true);
    expect(isRunningBackgroundJob({ status: 'running' })).toBe(true);
    expect(isRunningBackgroundJob({})).toBe(true);
    expect(isRunningBackgroundJob({ status: 'CANCELLED' })).toBe(false);
    expect(isRunningBackgroundJob({ status: 'SUCCEEDED' })).toBe(false);
    expect(isRunningBackgroundJob(null)).toBe(false);
  });

  it('normalizes non-arrays and drops terminal jobs', () => {
    expect(normalizeRunningBackgroundJobs(null)).toEqual([]);
    expect(
      normalizeRunningBackgroundJobs([
        { jobId: '1', status: 'RUNNING' },
        { jobId: '2', status: 'FAILED' },
      ]),
    ).toEqual([{ jobId: '1', status: 'RUNNING' }]);
  });

  it('picks the localized summary with tool fallback', () => {
    expect(
      backgroundJobSummary({ displayNameCn: '浏览器任务', toolName: 'x' }),
    ).toBe('浏览器任务');
    expect(backgroundJobSummary({ displayNameEn: 'Browser task' })).toBe(
      'Browser task',
    );
    expect(backgroundJobSummary({ displayName: 'Legacy name' })).toBe(
      'Legacy name',
    );
    expect(backgroundJobSummary({ toolName: 'local_shell' })).toBe(
      'local_shell',
    );
    expect(backgroundJobSummary(null)).toBe('');
  });

  it('builds the dock summary from the first job or fallback', () => {
    expect(
      backgroundJobDockSummary(
        [{ displayNameCn: '任务 A' }, { displayNameCn: '任务 B' }],
        'Background task',
      ),
    ).toBe('任务 A');
    expect(
      backgroundJobDockSummary([{ toolName: '' }], 'Background task'),
    ).toBe('Background task');
    expect(backgroundJobDockSummary([], 'Background task')).toBe('');
  });

  it('removes a stopped job by jobId', () => {
    const jobs = [
      { jobId: 'a', status: 'RUNNING' },
      { jobId: 'b', status: 'RUNNING' },
    ];
    expect(removeBackgroundJob(jobs, 'a')).toEqual([
      { jobId: 'b', status: 'RUNNING' },
    ]);
  });
});
