import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

let mockFormValues: Record<string, unknown> = {};
const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockHistoryPush = jest.fn();
const mockMessageSuccess = jest.fn();
const mockMessageError = jest.fn();

const mockSinglePage = jest.fn();
const mockSingleGet = jest.fn();
const mockSingleStop = jest.fn();
const mockAutomationPage = jest.fn();
const mockAutomationGet = jest.fn();
const mockAutomationLogs = jest.fn();
const mockAutomationUpdate = jest.fn();
const mockAutomationPause = jest.fn();
const mockAutomationResume = jest.fn();
const mockAutomationCancel = jest.fn();
const mockAutomationPreview = jest.fn();
const mockAutoList = jest.fn();

const mockTasksApi = {
  singleTasks: {
    page: (...args: unknown[]) => mockSinglePage(...args),
    get: (...args: unknown[]) => mockSingleGet(...args),
    stop: (...args: unknown[]) => mockSingleStop(...args),
  },
  taskAutomations: {
    list: (...args: unknown[]) => mockAutoList(...args),
    page: (...args: unknown[]) => mockAutomationPage(...args),
    get: (...args: unknown[]) => mockAutomationGet(...args),
    logs: (...args: unknown[]) => mockAutomationLogs(...args),
    update: (...args: unknown[]) => mockAutomationUpdate(...args),
    pause: (...args: unknown[]) => mockAutomationPause(...args),
    resume: (...args: unknown[]) => mockAutomationResume(...args),
    cancel: (...args: unknown[]) => mockAutomationCancel(...args),
    preview: (...args: unknown[]) => mockAutomationPreview(...args),
  },
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  useLocation: () => ({ search: '' }),
  history: {
    replace: jest.fn(),
    push: (...args: unknown[]) => mockHistoryPush(...args),
  },
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  const formInstance = {
    resetFields: jest.fn(() => {
      mockFormValues = {};
    }),
    setFieldsValue: jest.fn((values: Record<string, unknown>) => {
      mockFormValues = { ...mockFormValues, ...values };
    }),
    validateFields: jest.fn(async (fields?: string[]) => {
      if (!fields) return { ...mockFormValues };
      const result: Record<string, unknown> = {};
      fields.forEach((field) => {
        result[field] = mockFormValues[field];
      });
      return result;
    }),
    getFieldValue: jest.fn((field: string) => mockFormValues[field]),
  };

  const Button = (props: any) => {
    const {
      children,
      onClick,
      disabled,
      loading,
      danger,
      icon: _icon,
      type: _type,
      size: _size,
      ...rest
    } = props;
    return React.createElement(
      'button',
      {
        type: 'button',
        onClick,
        disabled: Boolean(disabled) || Boolean(loading),
        'data-danger': danger ? 'true' : undefined,
        ...rest,
      },
      children,
    );
  };
  const Input: any = (props: any) => {
    const {
      value,
      onChange,
      placeholder,
      allowClear: _allowClear,
      ...rest
    } = props;
    return React.createElement('input', {
      value: value ?? '',
      onChange,
      placeholder,
      ...rest,
    });
  };
  Input.Search = (props: any) =>
    React.createElement('input', {
      placeholder: props.placeholder,
      value: props.value ?? '',
      onChange: props.onChange,
    });
  Input.TextArea = (props: any) => {
    const { value, onChange, ...rest } = props;
    return React.createElement('textarea', {
      value: value ?? '',
      onChange,
      ...rest,
    });
  };
  const Select = (props: any) =>
    React.createElement(
      'select',
      {
        value: props.value ?? '',
        onChange: (event: any) => props.onChange?.(event.target.value),
      },
      (props.options || []).map((option: any) =>
        React.createElement(
          'option',
          { key: String(option.value), value: option.value },
          option.label,
        ),
      ),
    );
  const Popconfirm = (props: any) => {
    if (!React.isValidElement(props.children)) return props.children;
    return React.cloneElement(props.children as any, {
      'data-popconfirm': props.title,
      onClick: (event: any) => {
        event?.preventDefault?.();
        props.onConfirm?.();
      },
    });
  };
  const Drawer = (props: any) => {
    if (!props.open) return null;
    return React.createElement(
      'div',
      { 'data-drawer': props.rootClassName || 'drawer' },
      React.createElement('div', null, props.title),
      props.children,
    );
  };
  const Modal = (props: any) => {
    if (!props.open) return null;
    return React.createElement(
      'div',
      { 'data-modal': 'true', className: props.className },
      React.createElement('div', null, props.title),
      props.children,
      React.createElement(
        'button',
        { type: 'button', 'data-modal-ok': 'true', onClick: props.onOk },
        props.okText || 'ok',
      ),
      React.createElement(
        'button',
        { type: 'button', onClick: props.onCancel },
        props.cancelText || 'cancel',
      ),
    );
  };
  const Form: any = (props: any) =>
    React.createElement('form', { 'data-form': 'true' }, props.children);
  Form.Item = (props: any) =>
    React.createElement(
      'div',
      { 'data-form-item': props.name },
      props.label ? React.createElement('label', null, props.label) : null,
      props.children,
    );
  Form.useForm = () => [formInstance];
  const InputNumber = (props: any) =>
    React.createElement('input', {
      type: 'number',
      value: props.value ?? '',
      placeholder: props.placeholder,
      onChange: (event: any) =>
        props.onChange?.(
          event.target.value === '' ? null : Number(event.target.value),
        ),
    });
  const DatePicker = (props: any) =>
    React.createElement('input', {
      'data-datepicker': 'true',
      placeholder: props.placeholder,
      value:
        props.value && typeof props.value.format === 'function'
          ? props.value.format('YYYY-MM-DDTHH:mm:ss')
          : '',
      onChange: () => {},
    });
  const Spin = () => React.createElement('span', { 'data-spin': 'true' });
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({
    message: {
      success: (...args: unknown[]) => mockMessageSuccess(...args),
      error: (...args: unknown[]) => mockMessageError(...args),
      warning: jest.fn(),
    },
    modal: { confirm: jest.fn() },
  });
  return {
    App,
    Button,
    DatePicker,
    Drawer,
    Form,
    Input,
    InputNumber,
    Modal,
    Popconfirm,
    Select,
    Spin,
  };
});

jest.mock('@/hooks/useTenantId', () => ({ useTenantId: () => 1 }));

jest.mock('@/components/ui/JsonTreeView', () => {
  const React = require('react');
  return {
    JsonTreeView: ({ value }: { value: unknown }) =>
      React.createElement(
        'pre',
        { 'data-json-tree': 'true' },
        JSON.stringify(value),
      ),
  };
});

jest.mock('@/features/chat/components/SessionViewerDrawer', () => {
  const React = require('react');
  return {
    SessionViewerDrawer: (props: any) =>
      props.open
        ? React.createElement('div', {
            'data-session-viewer': String(props.sessionId),
          })
        : null,
  };
});

jest.mock('@/services/agentSphere/tasks', () => ({
  tasksApi: mockTasksApi,
}));

const { PeriodicTaskPanel } =
  require('@/features/tasks/components/AutomationPanel') as typeof import('@/features/tasks/components/AutomationPanel');
const { AutomationEditorModal } =
  require('@/features/tasks/components/AutomationEditorModal') as typeof import('@/features/tasks/components/AutomationEditorModal');
const { AutomationLogsDrawer } =
  require('@/features/tasks/components/AutomationLogsDrawer') as typeof import('@/features/tasks/components/AutomationLogsDrawer');

function renderWithClient(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>,
  );
}

describe('tasks periodic automation panel', () => {
  beforeEach(() => {
    mockFormValues = {};
    mockHistoryPush.mockReset();
    mockMessageSuccess.mockReset();
    mockMessageError.mockReset();
    mockAutomationPage.mockReset();
    mockAutomationGet.mockReset();
    mockAutomationLogs.mockReset();
    mockAutomationUpdate.mockReset();
    mockAutomationPause.mockReset();
    mockAutomationResume.mockReset();
    mockAutomationCancel.mockReset();
    mockAutomationPreview.mockReset();

    mockAutomationPage.mockResolvedValue({
      records: [
        {
          id: 1,
          name: 'Daily report',
          status: 'ACTIVE',
          prompt: 'Summarize updates',
          cron: '0 9 * * *',
          timezone: 'Asia/Shanghai',
          fireCount: 2,
          maxRuns: 5,
          instanceId: 3,
          sessionId: 4,
          nextFireAt: '2026-12-24T09:00:00',
          nextFireTimes: ['2026-12-24T09:00:00', '2026-12-25T09:00:00'],
          lastError: 'last failure',
        },
        {
          id: 2,
          name: 'Paused job',
          status: 'PAUSED',
          cron: '0 10 * * *',
          timezone: 'UTC',
        },
      ],
      total: 2,
      page: 1,
      pageSize: 20,
    });
    mockAutomationLogs.mockResolvedValue([]);
    mockAutomationPause.mockResolvedValue({
      id: 1,
      status: 'PAUSED',
    });
    mockAutomationResume.mockResolvedValue({
      id: 2,
      status: 'ACTIVE',
    });
    mockAutomationCancel.mockResolvedValue({
      id: 1,
      status: 'CANCELLED',
    });
    mockAutomationUpdate.mockResolvedValue({
      id: 1,
      name: 'Daily report',
      status: 'ACTIVE',
    });
    mockAutomationPreview.mockResolvedValue({
      nextFireTimes: [
        '2026-12-24T09:00:00',
        '2026-12-25T09:00:00',
        '2026-12-26T09:00:00',
      ],
    });
  });

  it('renders periodic automations and runs pause, resume, cancel, and logs actions', async () => {
    renderWithClient(<PeriodicTaskPanel />);

    await waitFor(() => {
      expect(screen.getByText('Daily report')).toBeTruthy();
      expect(screen.getByText('Paused job')).toBeTruthy();
    });
    expect(screen.getByText('tasks.automation.lastError')).toBeTruthy();

    fireEvent.click(screen.getByText('tasks.actions.pause'));
    await waitFor(() => {
      expect(mockAutomationPause).toHaveBeenCalledWith(1);
    });
    await waitFor(() => {
      expect(mockMessageSuccess).toHaveBeenCalledWith(
        'tasks.automation.pauseSuccess',
      );
    });

    fireEvent.click(screen.getByText('tasks.actions.resume'));
    await waitFor(() => {
      expect(mockAutomationResume).toHaveBeenCalledWith(2);
    });

    const cancelButtons = screen
      .getAllByText('tasks.actions.cancelAutomation')
      .map((node) => node.closest('button'))
      .filter((button): button is HTMLButtonElement => button !== null);
    expect(cancelButtons.length).toBeGreaterThan(0);
    fireEvent.click(cancelButtons[0]);
    await waitFor(() => {
      expect(mockAutomationCancel).toHaveBeenCalledWith(1);
    });

    fireEvent.click(screen.getAllByText('tasks.actions.logs')[0]);
    await waitFor(() => {
      expect(mockAutomationLogs).toHaveBeenCalledWith(
        1,
        50,
        expect.any(Object),
      );
      expect(screen.getByText('tasks.logs.empty')).toBeTruthy();
    });
  });

  it('previews and saves an automation edit with cleared optional fields', async () => {
    const onSaved = jest.fn();
    renderWithClient(
      <AutomationEditorModal
        open
        automation={{
          id: 1,
          name: 'Daily report',
          prompt: 'Summarize updates',
          cron: '0 9 * * *',
          timezone: 'Asia/Shanghai',
          status: 'ACTIVE',
        }}
        onCancel={jest.fn()}
        onSaved={onSaved}
      />,
    );

    await waitFor(() => {
      expect(mockFormValues.cron).toBe('0 9 * * *');
    });

    mockFormValues = {
      name: ' Daily report ',
      prompt: ' Summarize updates ',
      cron: ' 0 9 * * * ',
      timezone: ' Asia/Shanghai ',
      maxRuns: undefined,
      endAt: undefined,
    };

    fireEvent.click(screen.getByText('tasks.editor.previewAction'));
    await waitFor(() => {
      expect(mockAutomationPreview).toHaveBeenCalledWith({
        cron: '0 9 * * *',
        timezone: 'Asia/Shanghai',
        count: 3,
      });
    });
    await waitFor(() => {
      expect(screen.getByText('2026-12-24 09:00:00')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('tasks.editor.save'));
    await waitFor(() => {
      expect(mockAutomationUpdate).toHaveBeenCalledWith(1, {
        name: 'Daily report',
        prompt: 'Summarize updates',
        cron: '0 9 * * *',
        timezone: 'Asia/Shanghai',
        clearMaxRuns: true,
        clearEndAt: true,
      });
    });
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
      expect(mockMessageSuccess).toHaveBeenCalledWith('tasks.editor.saved');
    });
  });

  it('shows logs drawer data, expands input/result, and opens session', async () => {
    const onOpenSession = jest.fn();
    mockAutomationLogs.mockResolvedValue([
      {
        id: 11,
        sessionId: 33,
        scheduledFireAt: '2026-12-24T09:00:00',
        actualFireAt: '2026-12-24T09:00:01',
        status: 'FAILED',
        runId: 5,
        durationMs: 1500,
        errorMessage: 'tool failure',
        input: { message: 'hello' },
        resultText: 'partial result',
      },
    ]);
    renderWithClient(
      <AutomationLogsDrawer
        open
        automationId={9}
        automation={{
          id: 9,
          name: 'Log automation',
          status: 'ACTIVE',
          cron: '0 9 * * *',
          timezone: 'UTC',
          sessionId: 33,
        }}
        onClose={jest.fn()}
        onOpenSession={onOpenSession}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Log automation')).toBeTruthy();
      expect(screen.getByText('tasks.logs.status.failed')).toBeTruthy();
      expect(screen.getByText('tool failure')).toBeTruthy();
    });
    expect(mockAutomationGet).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('tasks.logs.expand'));
    expect(screen.getByText('tasks.logs.input')).toBeTruthy();
    expect(screen.getByText('tasks.logs.result')).toBeTruthy();
    fireEvent.click(screen.getByText('tasks.logs.input'));
    await waitFor(() => {
      expect(screen.getByText('{"message":"hello"}')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('tasks.logs.result'));
    expect(screen.getByText('partial result')).toBeTruthy();

    fireEvent.click(screen.getByText('tasks.actions.openSession'));
    expect(onOpenSession).toHaveBeenCalledWith(33);
  });

  it('fetches automation detail for deep-linked logs and shows empty state', async () => {
    mockAutomationGet.mockResolvedValue({
      id: 55,
      name: 'Deep automation',
      status: 'PAUSED',
      cron: '0 8 * * *',
      timezone: 'Asia/Shanghai',
    });
    renderWithClient(
      <AutomationLogsDrawer open automationId={55} onClose={jest.fn()} />,
    );

    await waitFor(() => {
      expect(mockAutomationGet).toHaveBeenCalledWith(55, expect.any(Object));
      expect(screen.getByText('Deep automation')).toBeTruthy();
      expect(screen.getByText('tasks.logs.empty')).toBeTruthy();
    });
  });
});
