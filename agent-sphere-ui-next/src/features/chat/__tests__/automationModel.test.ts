import {
  AUTOMATION_STATUS,
  extractAutomationView,
  formatAutomationFireTime,
  isAutomationToolContent,
} from '@/features/chat/automationModel';

describe('automation model', () => {
  it('recognizes periodic automation tool calls', () => {
    expect(isAutomationToolContent({ toolName: 'builtin_27' })).toBe(true);
    expect(
      isAutomationToolContent({ displayNameEn: 'Periodic Automation' }),
    ).toBe(true);
    expect(isAutomationToolContent({ toolName: 'builtin_3' })).toBe(false);
    expect(isAutomationToolContent(null)).toBe(false);
  });

  it('formats fire time arrays and strings', () => {
    expect(formatAutomationFireTime([2026, 12, 21, 8, 0])).toBe(
      '2026-12-21 08:00',
    );
    expect(formatAutomationFireTime('2026-12-21T08:00:00')).toBe(
      '2026-12-21 08:00',
    );
    expect(formatAutomationFireTime(null)).toBe('');
  });

  it('extracts created automation rule, prompt, and next runs', () => {
    const view = extractAutomationView({
      toolName: 'builtin_27',
      displayNameEn: 'Periodic Automation',
      args: JSON.stringify({
        action: 'CREATE',
        cron: '0 0 8 * * *',
        prompt: 'Remind me to stand up',
      }),
      artifact: JSON.stringify({
        action: 'CREATE',
        success: true,
        message: 'Automation created: id=2',
        automation: {
          id: 2,
          name: 'Morning reminder',
          prompt: 'Remind me to stand up',
          cron: '0 0 8 * * *',
          timezone: 'Asia/Shanghai',
          status: AUTOMATION_STATUS.ACTIVE,
          nextFireTimes: [
            [2026, 12, 21, 8, 0],
            [2026, 12, 22, 8, 0],
          ],
        },
      }),
    });
    expect(view).toMatchObject({
      action: 'CREATE',
      success: true,
      message: 'Automation created: id=2',
      requestedAutomationId: '',
      automation: {
        id: '2',
        name: 'Morning reminder',
        prompt: 'Remind me to stand up',
        cron: '0 0 8 * * *',
        timezone: 'Asia/Shanghai',
        status: 'ACTIVE',
        nextFireTimes: ['2026-12-21 08:00', '2026-12-22 08:00'],
      },
    });
  });

  it('keeps failed action details and requested automation id', () => {
    const view = extractAutomationView({
      toolName: 'builtin_27',
      args: JSON.stringify({ action: 'RESUME', automationId: 2 }),
      artifact: JSON.stringify({
        action: 'RESUME',
        success: false,
        message: 'only PAUSED automation can be resumed',
        automation: null,
      }),
    });
    expect(view).toMatchObject({
      action: 'RESUME',
      success: false,
      message: 'only PAUSED automation can be resumed',
      automation: null,
      requestedAutomationId: '2',
    });
  });

  it('falls back to requested args and parses list results', () => {
    const fallback = extractAutomationView({
      toolName: 'builtin_27',
      args: {
        action: 'UPDATE',
        prompt: 'Updated prompt',
        cron: '0 30 9 * * *',
      },
    });
    expect(fallback?.automation).toMatchObject({
      prompt: 'Updated prompt',
      cron: '0 30 9 * * *',
    });

    const list = extractAutomationView({
      toolName: 'builtin_27',
      args: { action: 'LIST' },
      artifact: {
        action: 'LIST',
        success: true,
        automations: [
          {
            id: 3,
            name: 'Daily report',
            cron: '0 0 9 * * *',
            status: 'ACTIVE',
          },
        ],
      },
    });
    expect(list?.automations).toHaveLength(1);
    expect(list?.automations[0]).toMatchObject({
      id: '3',
      name: 'Daily report',
    });

    expect(extractAutomationView({ toolName: 'builtin_3' })).toBeNull();
  });
});
