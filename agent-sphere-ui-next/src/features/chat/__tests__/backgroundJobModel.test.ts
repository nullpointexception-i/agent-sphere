import {
  BACKGROUND_JOB_STATUS,
  backgroundJobCommand,
  backgroundJobDockSummary,
  backgroundJobElapsedMs,
  backgroundJobKind,
  backgroundJobKindLabelKey,
  backgroundJobRecordId,
  backgroundJobScreenshotImages,
  backgroundJobStatusLabelKey,
  backgroundJobStatusTone,
  backgroundJobSummary,
  formatBackgroundJobDuration,
  isRunningBackgroundJob,
  mergeBackgroundJobs,
  normalizeRunningBackgroundJobs,
  removeBackgroundJob,
  stopBackgroundJobRow,
  toBackgroundJobRow,
} from '@/features/chat/backgroundJobModel';

describe('background job model', () => {
  it('filters running jobs and summarizes them', () => {
    const jobs = [
      { jobId: 'a', status: 'RUNNING', displayNameEn: 'Browser' },
      { jobId: 'b', status: 'SUCCEEDED', displayNameEn: 'Shell' },
      { jobId: 'c', status: 'CANCELLED', displayNameEn: 'Shell' },
    ];
    expect(isRunningBackgroundJob({ status: 'running' })).toBe(true);
    expect(isRunningBackgroundJob({ status: 'CANCELLED' })).toBe(false);
    expect(
      normalizeRunningBackgroundJobs(jobs).map((job) => job.jobId),
    ).toEqual(['a']);
    expect(backgroundJobSummary({ displayNameEn: 'Browser' })).toBe('Browser');
    expect(backgroundJobDockSummary(jobs, 'Background task')).toBe('Browser');
    expect(backgroundJobDockSummary([], 'Background task')).toBe('');
  });

  it('classifies job kind, status label keys, and tones', () => {
    expect(backgroundJobKind({ channel: 'chrome' })).toBe('browser');
    expect(backgroundJobKind({ toolName: 'builtin_5' })).toBe('browser');
    expect(backgroundJobKind({ toolName: 'local_shell' })).toBe('shell');
    expect(backgroundJobKind({ toolName: 'custom' })).toBe('tool');
    expect(backgroundJobStatusLabelKey('RUNNING')).toBe(
      'chat.backgroundJob.status.running',
    );
    expect(backgroundJobStatusLabelKey('SUCCEEDED')).toBe(
      'chat.backgroundJob.status.completed',
    );
    expect(backgroundJobStatusLabelKey('CANCELLED')).toBe(
      'chat.backgroundJob.status.stopped',
    );
    expect(backgroundJobStatusLabelKey('TIMED_OUT')).toBe(
      'chat.backgroundJob.status.timedOut',
    );
    expect(backgroundJobStatusLabelKey('UNKNOWN')).toBe(
      'chat.backgroundJob.status.unknown',
    );
    expect(backgroundJobStatusTone('RUNNING')).toBe('blue');
    expect(backgroundJobStatusTone('SUCCEEDED')).toBe('green');
    expect(backgroundJobStatusTone('FAILED')).toBe('red');
    expect(backgroundJobStatusTone('CANCELLED')).toBe('amber');
  });

  it('morphs a running tool row into a background job row', () => {
    const row = {
      seq: 5,
      kind: 'tool',
      state: 'IN_PROGRESS',
      content: {
        toolName: 'local_shell',
        displayName: 'Local shell',
        callId: 'call-1',
        backgroundable: true,
      },
    };
    const morphed = toBackgroundJobRow(row, {
      jobId: 'job-1',
      status: BACKGROUND_JOB_STATUS.RUNNING,
      toolName: 'local_shell',
      displayNameCn: 'Local shell',
      callId: 'call-1',
    });
    expect(morphed).toMatchObject({
      seq: 5,
      kind: 'background_job',
      refJobId: 'job-1',
      state: 'RUNNING',
      content: {
        jobId: 'job-1',
        status: 'RUNNING',
        canStop: true,
        callId: 'call-1',
      },
    });
  });

  it('marks stopped job rows, merges, and removes jobs', () => {
    const row = {
      seq: 5,
      kind: 'background_job',
      refJobId: 'job-1',
      state: 'RUNNING',
      content: { jobId: 'job-1', status: 'RUNNING', canStop: true },
    };
    expect(stopBackgroundJobRow(row, 'job-1')).toMatchObject({
      state: 'CANCELLED',
      content: { status: 'CANCELLED', state: 'CANCELLED', canStop: false },
    });
    expect(stopBackgroundJobRow(row, 'other')).toBe(row);

    const merged = mergeBackgroundJobs(
      [{ jobId: 'a', status: 'RUNNING' }],
      [
        { jobId: 'a', status: 'SUCCEEDED' },
        { jobId: 'b', status: 'RUNNING' },
      ],
    );
    expect(merged).toHaveLength(2);
    expect(merged.map((job) => job.status)).toEqual(['SUCCEEDED', 'RUNNING']);
    expect(removeBackgroundJob(merged, 'a').map((job) => job.jobId)).toEqual([
      'b',
    ]);
  });

  it('resolves the tool call record id with callId fallback', () => {
    expect(
      backgroundJobRecordId({
        refToolCallId: 42,
        content: { callId: 'call-1' },
      }),
    ).toBe(42);
    expect(
      backgroundJobRecordId({
        content: { callId: 'call-1' },
      }),
    ).toBeNull();
    expect(
      backgroundJobRecordId({ content: { callId: 'call-1' } }, [
        { id: 7, callId: 'other' },
        { id: 9, callId: 'call-1' },
      ]),
    ).toBe(9);
  });

  it('extracts the command and live elapsed duration', () => {
    expect(
      backgroundJobCommand({
        argumentsJson: JSON.stringify({ argv: ['npm.cmd', 'run', 'dev'] }),
      }),
    ).toBe('npm.cmd run dev');
    expect(
      backgroundJobCommand({ argumentsJson: '{"command":"python app.py"}' }),
    ).toBe('python app.py');
    expect(
      backgroundJobCommand({ argumentsJson: '{"url":"https://example.com"}' }),
    ).toBe('https://example.com');
    expect(backgroundJobCommand({ argumentsJson: '{}' })).toBe('');
    expect(
      backgroundJobKindLabelKey(backgroundJobKind({ toolName: 'shell' })),
    ).toBe('chat.backgroundJob.kind.shell');
    expect(
      backgroundJobElapsedMs({ status: 'RUNNING', startedAtMs: 1_000 }, 3_000),
    ).toBe(2_000);
    expect(
      backgroundJobElapsedMs(
        { status: 'SUCCEEDED', startedAtMs: 1_000, finishedAtMs: 3_000 },
        9_999,
      ),
    ).toBe(2_000);
    expect(backgroundJobElapsedMs({ durationMs: 125_000 }, 0)).toBe(125_000);
    expect(formatBackgroundJobDuration(12_000)).toBe('12s');
    expect(formatBackgroundJobDuration(125_000)).toBe('2m');
    expect(formatBackgroundJobDuration(64_320_000)).toBe('17h 52m');
    expect(formatBackgroundJobDuration(null)).toBe('');
  });

  it('extracts screenshot references from job result artifacts', () => {
    expect(
      backgroundJobScreenshotImages({
        artifact: JSON.stringify({
          data: { screenshot: { fileKey: 'file-1', contentType: 'image/png' } },
        }),
      }),
    ).toEqual([{ fileKey: 'file-1', contentType: 'image/png' }]);
    expect(backgroundJobScreenshotImages({ artifact: 'not-json' })).toEqual([]);
    expect(backgroundJobScreenshotImages({ artifact: '{}' })).toEqual([]);
  });
});
