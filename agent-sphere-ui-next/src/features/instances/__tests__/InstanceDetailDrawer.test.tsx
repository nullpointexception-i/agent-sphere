import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PAGINATION } from '@/constants/pagination';
import type { ReactNode } from 'react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockHistoryPush = jest.fn();

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  history: { push: (...args: unknown[]) => mockHistoryPush(...args) },
}));
jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('antd', () => {
  const React = require('react');
  const Drawer = ({
    open,
    children,
    title,
  }: {
    open?: boolean;
    children?: ReactNode;
    title?: ReactNode;
  }) =>
    open
      ? React.createElement(
          'div',
          { 'data-testid': 'drawer' },
          React.createElement('div', null, title),
          children,
        )
      : null;
  const Tabs = ({
    activeKey,
    items = [],
    onChange,
  }: {
    activeKey: string;
    items: Array<{ key: string; label: any; children?: any }>;
    onChange: (key: string) => void;
  }) =>
    React.createElement(
      'div',
      { 'data-testid': 'tabs' },
      React.createElement(
        'div',
        null,
        items.map((item) =>
          React.createElement(
            'button',
            {
              key: item.key,
              type: 'button',
              'data-tab': item.key,
              onClick: () => onChange(item.key),
            },
            item.label,
          ),
        ),
      ),
      React.createElement(
        'div',
        { 'data-testid': 'tab-content' },
        items.find((item) => item.key === activeKey)?.children,
      ),
    );
  const Button = ({
    children,
    onClick,
    icon,
  }: {
    children?: ReactNode;
    onClick?: () => void;
    icon?: ReactNode;
  }) =>
    React.createElement('button', { type: 'button', onClick }, icon, children);
  const Input: any = (props: any) =>
    React.createElement('input', {
      value: props.value,
      placeholder: props.placeholder,
      onChange: props.onChange,
    });
  Input.Search = (props: any) =>
    React.createElement('input', {
      placeholder: props.placeholder,
      onChange: props.onChange,
      onKeyDown: (event: any) => {
        if (event.key === 'Enter') props.onSearch?.(event.currentTarget.value);
      },
    });
  const Spin = () => React.createElement('span', { 'data-testid': 'spin' });
  const Empty = ({ description }: { description?: ReactNode }) =>
    React.createElement('div', { 'data-testid': 'empty' }, description);
  Empty.PRESENTED_IMAGE_SIMPLE = 'simple';
  return { Button, Drawer, Empty, Input, Spin, Tabs };
});

const mockInstanceApi = { get: jest.fn(), capabilitiesFull: jest.fn() };
const mockModelApi = { routes: jest.fn() };
const mockSessionApi = { pageByInstance: jest.fn() };

jest.mock('@/services/agentSphere/instances', () => ({
  instanceApi: mockInstanceApi,
}));
jest.mock('@/services/agentSphere/models', () => ({
  modelApi: mockModelApi,
}));
jest.mock('@/services/agentSphere/sessions', () => ({
  sessionApi: mockSessionApi,
}));
jest.mock('@/hooks/useTenantId', () => ({ useTenantId: () => 1 }));
jest.mock('@/features/documents/components/DocumentCollectionPanel', () => {
  const React = require('react');
  return {
    DocumentCollectionPanel: (props: any) =>
      React.createElement('div', {
        'data-testid': 'document-panel',
        'data-mode': props.mode,
        'data-target': String(props.targetId),
      }),
  };
});
jest.mock('@/features/tasks', () => {
  const React = require('react');
  return {
    SingleTaskPanel: (props: any) =>
      React.createElement('div', {
        'data-testid': 'single-task-panel',
        'data-instance': String(props.instanceId),
      }),
    PeriodicTaskPanel: (props: any) =>
      React.createElement('div', {
        'data-testid': 'periodic-task-panel',
        'data-instance': String(props.instanceId),
      }),
  };
});
jest.mock('@/features/chat/components/SessionViewerDrawer', () => {
  const React = require('react');
  return {
    SessionViewerDrawer: (props: any) =>
      props.open
        ? React.createElement('div', {
            'data-testid': 'session-viewer',
            'data-session': String(props.sessionId),
          })
        : null,
  };
});

const { InstanceDetailDrawer } = require(
  '@/features/instances/components/InstanceDetailDrawer',
) as typeof import('@/features/instances/components/InstanceDetailDrawer');

const detail = {
  id: 12,
  name: 'Sourcing Agent',
  description: 'Handles sourcing tasks',
  ownerScope: 'USER',
  instanceRole: 'CHAT',
  businessType: 'sourcing',
  status: 'ENABLED',
  modelRouteId: 7,
  allowConsoleSession: false,
  allowWidgetSession: false,
  maxLoopCount: 8,
  completionProtocol: 'STRICT_FINISH',
  activeInputMode: 'APPEND',
  usageKind: 'ASSISTANT',
  createdBy: 'alice',
  createdAt: '2026-01-01 10:00:00',
  updatedAt: '2026-01-02 10:00:00',
};

function renderDrawer(
  props: Partial<
    import('@/features/instances/components/InstanceDetailDrawer').InstanceDetailDrawerProps
  > = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <InstanceDetailDrawer
        open
        instanceId={12}
        onClose={jest.fn()}
        {...props}
      />
    </QueryClientProvider>,
  );
}

describe('InstanceDetailDrawer', () => {
  beforeEach(() => {
    mockHistoryPush.mockReset();
    for (const fn of Object.values(mockInstanceApi)) fn.mockReset();
    for (const fn of Object.values(mockModelApi)) fn.mockReset();
    for (const fn of Object.values(mockSessionApi)) fn.mockReset();
    mockInstanceApi.get.mockResolvedValue(detail);
    mockModelApi.routes.mockResolvedValue([
      { id: 7, modelName: 'model-a', providerName: 'provider-a' },
    ]);
    mockInstanceApi.capabilitiesFull.mockResolvedValue([
      {
        id: 1,
        capabilityType: 'mcp',
        capabilityId: 3,
        name: 'Sourcing MCP',
      },
    ]);
    mockSessionApi.pageByInstance.mockResolvedValue({
      records: [
        {
          id: 33,
          title: 'Task session',
          sessionType: 'TASK',
          readOnly: true,
          updatedAt: '2026-01-03 10:00:00',
        },
      ],
      total: 1,
      page: 1,
      pageSize: PAGINATION.COMPACT_PAGE_SIZE,
    });
  });

  it('renders the overview and task/document integration tabs', async () => {
    renderDrawer();

    expect(await screen.findByText('Sourcing Agent')).toBeTruthy();
    expect(screen.getByText('model-a · provider-a')).toBeTruthy();
    expect(screen.getByText('instances.detail.taskType')).toBeTruthy();

    fireEvent.click(screen.getByText('instances.detail.tabs.documents'));
    const docPanel = await screen.findByTestId('document-panel');
    expect(docPanel.getAttribute('data-mode')).toBe('instance');
    expect(docPanel.getAttribute('data-target')).toBe('12');

    fireEvent.click(screen.getByText('instances.detail.tabs.tasks'));
    const singlePanel = await screen.findByTestId('single-task-panel');
    expect(singlePanel.getAttribute('data-instance')).toBe('12');
    fireEvent.click(screen.getByText('tasks.tab.periodic'));
    const periodicPanel = await screen.findByTestId('periodic-task-panel');
    expect(periodicPanel.getAttribute('data-instance')).toBe('12');
  });

  it('loads paginated sessions and capabilities on demand', async () => {
    renderDrawer();

    await screen.findByText('Sourcing Agent');
    fireEvent.click(screen.getByText('instances.detail.tabs.sessions'));

    await waitFor(() => {
      expect(mockSessionApi.pageByInstance).toHaveBeenCalledWith(
        {
          instanceId: 12,
          page: PAGINATION.DEFAULT_PAGE,
          size: PAGINATION.COMPACT_PAGE_SIZE,
          keyword: undefined,
        },
        expect.objectContaining({ signal: expect.anything() }),
      );
    });
    expect(await screen.findByText('Task session')).toBeTruthy();
    fireEvent.click(screen.getByText('Task session'));
    expect(screen.getByTestId('session-viewer').getAttribute('data-session')).toBe(
      '33',
    );

    fireEvent.click(screen.getByText('instances.detail.tabs.capabilities'));
    expect(await screen.findByText('Sourcing MCP')).toBeTruthy();
    expect(mockInstanceApi.capabilitiesFull).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  it('keeps read-only mode free of the edit action', async () => {
    renderDrawer({ readonly: true, onEdit: jest.fn() });

    await screen.findByText('Sourcing Agent');
    expect(screen.queryByText('common.edit')).toBeNull();
  });
});
