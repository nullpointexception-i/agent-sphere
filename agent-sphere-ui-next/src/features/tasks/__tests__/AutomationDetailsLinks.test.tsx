import { fireEvent, render, screen } from '@testing-library/react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockHistoryPush = jest.fn();

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  history: {
    push: (...args: unknown[]) => mockHistoryPush(...args),
  },
}));

const { AutomationDetails } =
  require('@/features/chat/components/AutomationDetails') as typeof import('@/features/chat/components/AutomationDetails');

const detail = {
  id: '55',
  name: 'Daily report',
  prompt: 'Summarize',
  cron: '0 9 * * *',
  timezone: 'Asia/Shanghai',
  status: 'ACTIVE',
  fireCount: 1,
  maxRuns: 3,
  endAt: '',
  lastError: '',
  nextFireTimes: ['2026-12-24 09:00'],
};

describe('AutomationDetails task center links', () => {
  beforeEach(() => {
    mockHistoryPush.mockReset();
  });

  it('links each automation item to periodic task center and view all', () => {
    render(
      <AutomationDetails
        view={{
          action: 'LIST',
          success: true,
          message: '',
          automation: null,
          automations: [detail],
          requestedAutomationId: '',
        }}
      />,
    );

    fireEvent.click(screen.getByText('chat.automation.manage'));
    expect(mockHistoryPush).toHaveBeenLastCalledWith(
      '/tasks?tab=periodic&id=55',
    );
    fireEvent.click(screen.getByText('chat.automation.viewAll'));
    expect(mockHistoryPush).toHaveBeenLastCalledWith('/tasks?tab=periodic');
  });

  it('links a single automation detail to periodic task center', () => {
    render(
      <AutomationDetails
        view={{
          action: 'UPDATE',
          success: true,
          message: '',
          automation: detail,
          automations: [],
          requestedAutomationId: '',
        }}
      />,
    );

    fireEvent.click(screen.getByText('chat.automation.manage'));
    expect(mockHistoryPush).toHaveBeenLastCalledWith(
      '/tasks?tab=periodic&id=55',
    );
    fireEvent.click(screen.getByText('chat.automation.viewAll'));
    expect(mockHistoryPush).toHaveBeenLastCalledWith('/tasks?tab=periodic');
  });
});
