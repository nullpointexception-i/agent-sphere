import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockHistoryPush = jest.fn();
const mockMessageSuccess = jest.fn();
const mockMessageError = jest.fn();
const mockSingleGet = jest.fn();
const mockSingleStop = jest.fn();
const mockSinglePage = jest.fn();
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
  const Button = (props: any) => {
    const {
      children,
      onClick,
      disabled,
      loading,
      danger: _danger,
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
        ...rest,
      },
      children,
    );
  };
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
  return { App, Button, Drawer, Popconfirm, Spin };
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

jest.mock('@/services/agentSphere/tasks', () => ({
  tasksApi: mockTasksApi,
}));

const { SingleTaskDetailDrawer } =
  require('@/features/tasks/components/SingleTaskDetailDrawer') as typeof import('@/features/tasks/components/SingleTaskDetailDrawer');

const TASK = {
  id: 42,
  goal: 'Generate weekly report',
  status: 'RUNNING',
  instanceId: 3,
  instanceName: 'Task bot',
  sessionId: 5,
  sessionTitle: 'Weekly session',
  runId: 9,
  createdAt: '2026-12-23T10:00:00',
  updatedAt: '2026-12-23T10:01:05',
  callbackUrl: 'https://example.com/callback',
  remark: 'Working on it',
  resultJson: '{"ok":true}',
  contextJson: '{"ctx":1}',
  expectedOutputJson: '{"expect":true}',
  config: '{"a":2}',
  executionLogs: [
    {
      id: 1,
      logType: 'LLM',
      createdAt: '2026-12-23T10:00:01',
      modelName: 'gpt-test',
      success: true,
      responseBody: '{"text":"hi"}',
    },
    {
      id: 2,
      logType: 'TOOL',
      createdAt: '2026-12-23T10:00:02',
      toolName: 'search',
      displayNameCn: 'Search tool',
      status: 'SUCCEEDED',
      argumentsJson: '{"q":"x"}',
      artifact: '{"count":1}',
    },
  ],
  executionLogCount: 1,
  toolLogCount: 1,
};

function renderDrawer(
  props: Partial<
    import('@/features/tasks/components/SingleTaskDetailDrawer').SingleTaskDetailDrawerProps
  > = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(
    <SingleTaskDetailDrawer taskId={42} onClose={jest.fn()} {...props} />,
    { wrapper },
  );
}

describe('SingleTaskDetailDrawer', () => {
  beforeEach(() => {
    mockHistoryPush.mockReset();
    mockMessageSuccess.mockReset();
    mockMessageError.mockReset();
    mockSingleGet.mockReset();
    mockSingleStop.mockReset();
  });

  it('loads task detail with logs, expands JSON, and stops the task', async () => {
    let resolveTask: (value: unknown) => void = () => undefined;
    mockSingleGet.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveTask = resolve;
        }),
    );
    mockSingleStop.mockResolvedValue(undefined);
    const onOpenSession = jest.fn();
    const onOpenInstance = jest.fn();
    renderDrawer({ onOpenSession, onOpenInstance });

    expect(screen.getByText('tasks.loading')).toBeTruthy();
    resolveTask(TASK);

    await waitFor(() => {
      expect(screen.getByText('Generate weekly report')).toBeTruthy();
      expect(screen.getByText('Task bot')).toBeTruthy();
      expect(screen.getByText('Weekly session')).toBeTruthy();
    });
    expect(screen.getByText('Working on it')).toBeTruthy();
    expect(screen.getByText('gpt-test')).toBeTruthy();
    expect(screen.getByText('Search tool')).toBeTruthy();
    expect(screen.getByText('tasks.logs.execStatus.succeeded')).toBeTruthy();

    fireEvent.click(screen.getByText('tasks.actions.openSession'));
    expect(onOpenSession).toHaveBeenCalledWith(
      expect.objectContaining({ id: 42, sessionId: 5 }),
    );
    fireEvent.click(screen.getByText('tasks.actions.openInstance'));
    expect(onOpenInstance).toHaveBeenCalledWith(
      expect.objectContaining({ id: 42, instanceId: 3 }),
    );

    fireEvent.click(screen.getAllByText('tasks.detail.logsExpand')[0]);
    await waitFor(() => {
      expect(screen.getByText('tasks.logs.response')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('tasks.logs.response'));
    await waitFor(() => {
      expect(screen.getByText('{"text":"hi"}')).toBeTruthy();
    });

    fireEvent.click(screen.getAllByText('tasks.detail.logsExpand')[0]);
    await waitFor(() => {
      expect(screen.getByText('tasks.logs.arguments')).toBeTruthy();
      expect(screen.getByText('tasks.logs.artifact')).toBeTruthy();
    });
    fireEvent.click(screen.getByText('tasks.logs.arguments'));
    await waitFor(() => {
      expect(screen.getByText('{"q":"x"}')).toBeTruthy();
    });

    expect(screen.getByText('tasks.fields.context')).toBeTruthy();
    fireEvent.click(screen.getByText('tasks.fields.context'));
    await waitFor(() => {
      expect(screen.getByText('{"ctx":1}')).toBeTruthy();
    });

    mockSingleGet.mockResolvedValue({
      ...TASK,
      status: 'CANCELLED',
    });
    fireEvent.click(screen.getByText('tasks.actions.stop'));
    await waitFor(() => {
      expect(mockSingleStop).toHaveBeenCalledWith(42);
    });
    await waitFor(() => {
      expect(mockMessageSuccess).toHaveBeenCalledWith('tasks.stop.success');
    });
  });

  it('shows error state with retry when detail loading fails', async () => {
    mockSingleGet.mockRejectedValueOnce(new Error('network failed'));
    renderDrawer();

    await waitFor(() => {
      expect(screen.getByText('network failed')).toBeTruthy();
    });
    mockSingleGet.mockResolvedValueOnce(TASK);
    fireEvent.click(screen.getByText('common.retry'));
    await waitFor(() => {
      expect(screen.getByText('Generate weekly report')).toBeTruthy();
    });
  });
});
