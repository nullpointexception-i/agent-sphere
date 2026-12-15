import { TASK_AUTOMATION_LOG_STATUS_CODE } from '@/constants/status';
import {
  logInputMessage,
  logResultView,
} from '@/pages/periodic-tasks/automationLogModel';

const baseLog = {
  id: 1,
  automationId: 2,
  sessionId: 3,
  scheduledFireAt: '2026-12-16T09:00:00',
  status: TASK_AUTOMATION_LOG_STATUS_CODE.TRIGGERED,
  input: {
    message: ' daily report ',
    noClarification: true,
    deviceConnectionId: 88,
  },
};

describe('automation log model', () => {
  it('reads the input prompt snapshot', () => {
    expect(logInputMessage(baseLog)).toBe('daily report');
  });

  it('shows a running placeholder before the run terminates', () => {
    expect(logResultView(baseLog)).toEqual({
      kind: 'running',
      text: '',
      error: '',
    });
  });

  it('shows the final reply and error for a failed run with partial output', () => {
    expect(
      logResultView({
        ...baseLog,
        status: TASK_AUTOMATION_LOG_STATUS_CODE.FAILED,
        resultText: ' partial answer ',
        errorMessage: ' upstream timeout ',
      }),
    ).toEqual({
      kind: 'text',
      text: 'partial answer',
      error: 'upstream timeout',
    });
  });

  it('falls back to the error when no reply exists', () => {
    expect(
      logResultView({
        ...baseLog,
        status: TASK_AUTOMATION_LOG_STATUS_CODE.FAILED,
        errorMessage: ' blocked ',
      }),
    ).toEqual({
      kind: 'error',
      text: 'blocked',
      error: 'blocked',
    });
  });
});
