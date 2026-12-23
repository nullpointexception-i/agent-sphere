import {
  TASK_AUTOMATION_STATUS,
  TASK_CENTER_TAB,
  TASK_FILTER_ALL,
  TASK_STATUS,
} from '../constants';
import {
  automationLogStatusLabelKey,
  automationLogStatusTone,
  automationStatusLabelKey,
  automationStatusTone,
  automationToEditorValues,
  buildAutomationUpdatePayload,
  buildInstanceDetailUrl,
  buildTaskCenterUrl,
  canCancelAutomation,
  canEditAutomation,
  canPauseAutomation,
  canResumeAutomation,
  computeTaskDurationMs,
  formatDurationMs,
  formatTaskDateTime,
  formatTaskDuration,
  isTaskStopEligible,
  normalizeFireTimes,
  parseTaskCenterQuery,
  summarizeTaskResult,
  taskExecutionLogStatusLabelKey,
  taskLogTypeLabelKey,
  taskStatusLabelKey,
  taskStatusTone,
} from '../model';

describe('tasks model', () => {
  it('maps task and automation statuses to label keys and tones', () => {
    expect(taskStatusLabelKey(TASK_STATUS.RUNNING)).toBe(
      'tasks.status.running',
    );
    expect(taskStatusTone(TASK_STATUS.QUEUED)).toBe('amber');
    expect(taskStatusTone(TASK_STATUS.RUNNING)).toBe('blue');
    expect(taskStatusTone(TASK_STATUS.FAILED)).toBe('red');
    expect(taskStatusLabelKey('UNKNOWN')).toBe('tasks.status.unknown');
    expect(automationStatusLabelKey(TASK_AUTOMATION_STATUS.PAUSED)).toBe(
      'tasks.automation.status.paused',
    );
    expect(automationStatusTone(TASK_AUTOMATION_STATUS.ACTIVE)).toBe('green');
    expect(automationLogStatusLabelKey('BLOCKED')).toBe(
      'tasks.logs.status.blocked',
    );
    expect(automationLogStatusTone('BLOCKED')).toBe('purple');
    expect(taskExecutionLogStatusLabelKey('SUCCEEDED')).toBe(
      'tasks.logs.execStatus.succeeded',
    );
    expect(taskLogTypeLabelKey('TOOL')).toBe('tasks.logs.type.tool');
  });

  it('computes and formats task durations', () => {
    expect(formatDurationMs(500)).toBe('500ms');
    expect(formatDurationMs(2000)).toBe('2s');
    expect(formatDurationMs(1500)).toBe('1.5s');
    expect(formatDurationMs(65000)).toBe('1m 5s');
    expect(formatDurationMs(3720000)).toBe('1h 2m');
    expect(formatDurationMs(-1)).toBe('-');
    expect(formatDurationMs(null)).toBe('-');
    expect(
      computeTaskDurationMs('2026-12-23T10:00:00', '2026-12-23T10:00:05'),
    ).toBe(5000);
    expect(
      formatTaskDuration('2026-12-23T10:00:00', '2026-12-23T10:00:05'),
    ).toBe('5s');
    expect(formatTaskDuration('bad', 'also-bad')).toBe('-');
    expect(formatTaskDateTime('2026-12-23T10:00:00')).toBe(
      '2026-12-23 10:00:00',
    );
  });

  it('parses and builds task center deep-link queries', () => {
    const parsed = parseTaskCenterQuery(
      '?tab=periodic&instanceId=12&sessionId=7&id=3&taskId=9',
    );
    expect(parsed).toEqual({
      tab: TASK_CENTER_TAB.PERIODIC,
      instanceId: 12,
      sessionId: 7,
      id: 3,
      taskId: 9,
    });
    expect(parseTaskCenterQuery('?tab=single&instanceId=bad')).toMatchObject({
      tab: TASK_CENTER_TAB.SINGLE,
      instanceId: undefined,
    });
    expect(parseTaskCenterQuery('?tab=other&id=5').tab).toBe(
      TASK_CENTER_TAB.PERIODIC,
    );
    expect(parseTaskCenterQuery('')).toMatchObject({
      tab: TASK_CENTER_TAB.SINGLE,
    });
    expect(
      buildTaskCenterUrl({
        tab: TASK_CENTER_TAB.PERIODIC,
        instanceId: 12,
        id: '3',
        sessionId: 7,
      }),
    ).toBe('/tasks?tab=periodic&instanceId=12&sessionId=7&id=3');
    expect(buildTaskCenterUrl({ tab: TASK_CENTER_TAB.SINGLE })).toBe(
      '/tasks?tab=single',
    );
    expect(buildInstanceDetailUrl(15)).toBe('/instances?viewId=15');
  });

  it('builds automation update payload with cleared optional fields', () => {
    const cleared = buildAutomationUpdatePayload({
      name: '  Morning report  ',
      prompt: '  Summarize yesterday  ',
      cron: '  0 9 * * *  ',
      timezone: ' Asia/Shanghai ',
      maxRuns: null,
      endAt: '',
    });
    expect(cleared).toEqual({
      name: 'Morning report',
      prompt: 'Summarize yesterday',
      cron: '0 9 * * *',
      timezone: 'Asia/Shanghai',
      clearMaxRuns: true,
      clearEndAt: true,
    });

    const filled = buildAutomationUpdatePayload({
      name: ' Report ',
      prompt: ' Prompt ',
      cron: ' 0 9 * * * ',
      timezone: 'UTC',
      maxRuns: 5,
      endAt: '2026-12-31T23:59',
    });
    expect(filled).toEqual({
      name: 'Report',
      prompt: 'Prompt',
      cron: '0 9 * * *',
      timezone: 'UTC',
      maxRuns: 5,
      endAt: '2026-12-31T23:59:00',
    });
    expect(filled.clearEndAt).toBeUndefined();
    expect(filled.clearMaxRuns).toBeUndefined();

    expect(
      buildAutomationUpdatePayload({
        maxRuns: 0,
        endAt: [2026, 12, 31, 8, 30, 0],
      }),
    ).toMatchObject({
      clearMaxRuns: true,
      endAt: '2026-12-31T08:30:00',
    });

    const seed = automationToEditorValues({
      id: 2,
      name: 'Name',
      prompt: 'Prompt',
      cron: '0 8 * * *',
      timezone: 'UTC',
      maxRuns: 2,
      endAt: '2026-12-30T08:00:00',
    });
    expect(seed).toEqual({
      name: 'Name',
      prompt: 'Prompt',
      cron: '0 8 * * *',
      timezone: 'UTC',
      maxRuns: 2,
      endAt: '2026-12-30T08:00:00',
    });
  });

  it('evaluates task and automation action eligibility', () => {
    expect(isTaskStopEligible(TASK_STATUS.QUEUED)).toBe(true);
    expect(isTaskStopEligible(TASK_STATUS.RUNNING)).toBe(true);
    expect(isTaskStopEligible(TASK_STATUS.COMPLETED)).toBe(false);
    expect(canEditAutomation(TASK_AUTOMATION_STATUS.ACTIVE)).toBe(true);
    expect(canEditAutomation(TASK_AUTOMATION_STATUS.PAUSED)).toBe(true);
    expect(canEditAutomation(TASK_AUTOMATION_STATUS.CANCELLED)).toBe(false);
    expect(canPauseAutomation(TASK_AUTOMATION_STATUS.ACTIVE)).toBe(true);
    expect(canResumeAutomation(TASK_AUTOMATION_STATUS.PAUSED)).toBe(true);
    expect(canCancelAutomation(TASK_AUTOMATION_STATUS.ACTIVE)).toBe(true);
    expect(canCancelAutomation(TASK_AUTOMATION_STATUS.COMPLETED)).toBe(false);
  });

  it('normalizes fire times and summarizes task results', () => {
    expect(
      normalizeFireTimes(['2026-12-24T09:00:00', [2026, 12, 25, 9, 0], '']),
    ).toEqual(['2026-12-24 09:00:00', '2026-12-25 09:00']);
    expect(
      summarizeTaskResult({
        id: 1,
        remark: '  done  ',
        resultJson: '{"ok":true}',
      }),
    ).toBe('done');
    expect(
      summarizeTaskResult({
        id: 1,
        resultJson: '{"ok":true}',
      }),
    ).toContain('"ok": true');
    expect(TASK_FILTER_ALL).toBe('ALL');
  });
});
