import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

let mockSearch = '';
let mockFormValues: Record<string, unknown> = {};
const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockHistoryReplace = jest.fn();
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
  useLocation: () => ({ search: mockSearch }),
  history: {
    replace: (...args: unknown[]) => mockHistoryReplace(...args),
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
      onKeyDown: (event: any) => {
        if (event.key === 'Enter') {
          props.onSearch?.(event.currentTarget.value);
        }
      },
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
        { type: 'button', onClick: props.onOk },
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

const { TasksPage } =
  require('@/features/tasks/TasksPage') as typeof import('@/features/tasks/TasksPage');

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<TasksPage />, { wrapper });
}

describe('TasksPage', () => {
  beforeEach(() => {
    mockSearch = '';
    mockFormValues = {};
    mockHistoryReplace.mockReset();
    mockHistoryPush.mockReset();
    mockMessageSuccess.mockReset();
    mockMessageError.mockReset();
    mockSinglePage.mockReset();
    mockSingleGet.mockReset();
    mockSingleStop.mockReset();
    mockAutomationPage.mockReset();
    mockAutomationGet.mockReset();
    mockAutomationLogs.mockReset();
    mockAutomationUpdate.mockReset();
    mockAutomationPause.mockReset();
    mockAutomationResume.mockReset();
    mockAutomationCancel.mockReset();
    mockAutomationPreview.mockReset();

    mockSinglePage.mockResolvedValue({
      records: [],
      total: 0,
      page: 1,
      pageSize: 20,
    });
    mockSingleGet.mockResolvedValue({
      id: 42,
      goal: 'Deep linked task',
      status: 'RUNNING',
      executionLogs: [],
    });
    mockSingleStop.mockResolvedValue(undefined);
    mockAutomationPage.mockResolvedValue({
      records: [],
      total: 0,
      page: 1,
      pageSize: 20,
    });
    mockAutomationGet.mockResolvedValue({
      id: 55,
      name: 'Automation 55',
      status: 'ACTIVE',
      cron: '0 9 * * *',
      timezone: 'Asia/Shanghai',
      sessionId: 22,
    });
    mockAutomationLogs.mockResolvedValue([]);
  });

  it('reads deep-link tab/filter/automation query and clears filters', async () => {
    mockSearch = '?tab=periodic&instanceId=9&id=55';
    renderPage();

    await waitFor(() => {
      expect(mockAutomationPage).toHaveBeenCalledWith(
        expect.objectContaining({
          page: 1,
          size: 20,
          instanceId: 9,
        }),
        expect.any(Object),
      );
    });
    expect(
      screen
        .getByRole('tab', { name: 'tasks.tab.periodic' })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(screen.getByText('tasks.chips.instance')).toBeTruthy();
    expect(screen.getByText('tasks.chips.automation')).toBeTruthy();

    await waitFor(() => {
      expect(mockAutomationGet).toHaveBeenCalledWith(55, expect.any(Object));
      expect(mockAutomationLogs).toHaveBeenCalledWith(
        55,
        50,
        expect.any(Object),
      );
    });

    fireEvent.click(screen.getByLabelText('tasks.chips.clearInstance'));
    expect(mockHistoryReplace).toHaveBeenCalledWith(
      '/tasks?tab=periodic&id=55',
    );

    fireEvent.click(screen.getByRole('tab', { name: 'tasks.tab.single' }));
    expect(mockHistoryReplace).toHaveBeenCalledWith(
      '/tasks?tab=single&instanceId=9',
    );
    expect(screen.getByTestId('single-task-panel')).toBeTruthy();
  });

  it('shows loading then empty state for single tasks', async () => {
    let resolvePage: (value: unknown) => void = () => undefined;
    mockSinglePage.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolvePage = resolve;
        }),
    );
    renderPage();

    expect(screen.getByTestId('tasks-loading')).toBeTruthy();
    resolvePage({ records: [], total: 0, page: 1, pageSize: 20 });

    await waitFor(() => {
      expect(screen.getByText('tasks.empty.singleTitle')).toBeTruthy();
    });
    expect(screen.getByText('tasks.empty.singleDesc')).toBeTruthy();
  });

  it('opens a deep-linked task detail from the taskId query', async () => {
    mockSearch = '?tab=single&taskId=42';
    renderPage();

    await waitFor(() => {
      expect(mockSingleGet).toHaveBeenCalledWith(42, {}, expect.any(Object));
    });
    await waitFor(() => {
      expect(screen.getByText('Deep linked task')).toBeTruthy();
      expect(screen.getByText('tasks.chips.task')).toBeTruthy();
    });
  });

  it('stops a running task from the list with confirm', async () => {
    mockSinglePage.mockResolvedValue({
      records: [
        {
          id: 7,
          goal: 'Build report',
          status: 'RUNNING',
          instanceId: 3,
          instanceName: 'Task instance',
          sessionId: 5,
          sessionTitle: 'Session five',
          runId: 11,
          createdAt: '2026-12-23T10:00:00',
          updatedAt: '2026-12-23T10:01:00',
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Build report')).toBeTruthy();
    });
    const stopButton = screen.getByText('tasks.actions.stop').closest('button');
    expect(stopButton).toBeTruthy();
    expect(stopButton?.getAttribute('data-popconfirm')).toBe(
      'tasks.stop.confirmTitle',
    );
    fireEvent.click(stopButton as HTMLButtonElement);

    await waitFor(() => {
      expect(mockSingleStop).toHaveBeenCalledWith(7);
    });
    await waitFor(() => {
      expect(mockMessageSuccess).toHaveBeenCalledWith('tasks.stop.success');
    });
  });
});
