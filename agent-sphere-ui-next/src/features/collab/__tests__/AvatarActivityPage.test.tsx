import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { PAGINATION } from '@/constants/pagination';
import { PERMISSIONS } from '@/constants/permissions';

let mockPermissions: string[] = [];
const mockMessage = {
  success: jest.fn(),
  error: jest.fn(),
  warning: jest.fn(),
};
const mockHistoryPush = jest.fn();
const loadTimelineSignal = new AbortController().signal;
const mockSuperAgentApi = {
  detail: jest.fn(),
  instances: jest.fn(),
  workItemPage: jest.fn(),
  workItemTimeline: jest.fn(),
  retryWorkItem: jest.fn(),
  cancelWorkItem: jest.fn(),
  confirmWorkItem: jest.fn(),
};
const mockImApi = {
  createAgentDm: jest.fn(),
};
const mockModelApi = {
  routes: jest.fn(),
};
const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  useParams: () => ({ agentId: '7' }),
  history: { push: (...args: unknown[]) => mockHistoryPush(...args) },
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  const Button = ({
    children,
    onClick,
    disabled,
    loading,
  }: {
    children?: any;
    onClick?: () => void;
    disabled?: boolean;
    loading?: boolean;
  }) =>
    React.createElement(
      'button',
      { type: 'button', onClick, disabled },
      loading ? 'loading' : children,
    );
  const Select = ({
    value,
    options = [],
    onChange,
    'aria-label': ariaLabel,
  }: {
    value?: string;
    options?: Array<{ value: string; label?: string }>;
    onChange?: (value: string) => void;
    'aria-label'?: string;
  }) =>
    React.createElement(
      'select',
      {
        value: value ?? '',
        'aria-label': ariaLabel,
        onChange: (event: any) => onChange?.(event.target.value),
      },
      options.map((option) =>
        React.createElement(
          'option',
          { key: option.value, value: option.value },
          option.label,
        ),
      ),
    );
  const Result = ({ title, subTitle, extra }: any) =>
    React.createElement(
      'div',
      { 'data-testid': 'result' },
      React.createElement('div', null, title),
      subTitle ? React.createElement('div', null, subTitle) : null,
      extra,
    );
  const Spin = () => React.createElement('span', { 'data-testid': 'spin' });
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({ message: mockMessage });
  return { App, Button, Result, Select, Spin };
});

jest.mock('@/components/ui/DataTable', () => {
  const React = require('react');
  return {
    DataTable: ({
      dataSource = [],
      columns = [],
      locale,
    }: {
      dataSource?: any[];
      columns?: any[];
      locale?: { emptyText?: any };
    }) =>
      React.createElement(
        'div',
        { 'data-testid': 'data-table' },
        dataSource.length
          ? dataSource.map((record: any) =>
              React.createElement(
                'div',
                { key: record.id, 'data-row-id': record.id },
                columns.map((column: any, index: number) => {
                  const value = column.dataIndex
                    ? record[column.dataIndex]
                    : undefined;
                  return React.createElement(
                    'span',
                    { key: index },
                    column.render ? column.render(value, record, index) : value,
                  );
                }),
              ),
            )
          : React.createElement('span', null, locale?.emptyText),
      ),
  };
});

jest.mock('@/components/ui/BackendPagination', () => {
  const React = require('react');
  return {
    BackendPagination: ({
      page,
      total,
      onChange,
    }: {
      page: number;
      total: number;
      onChange: (page: number) => void;
    }) =>
      React.createElement(
        'div',
        {
          'data-testid': 'backend-pagination',
          'data-page': page,
          'data-total': total,
        },
        React.createElement(
          'button',
          { type: 'button', onClick: () => onChange(page + 1) },
          'next-page',
        ),
      ),
  };
});

jest.mock('@/features/chat/components/SessionViewerDrawer', () => {
  const React = require('react');
  return {
    SessionViewerDrawer: (props: any) =>
      props.open
        ? React.createElement(
            'div',
            {
              'data-testid': 'session-drawer',
              'data-title': props.title,
              'data-role': props.roleLabel,
              'data-session-id': String(props.sessionId ?? ''),
              'data-has-loader': String(Boolean(props.loadTimeline)),
              'data-empty-text': props.emptyTextId ?? '',
            },
            React.createElement(
              'button',
              { type: 'button', onClick: props.onClose },
              'close-viewer',
            ),
            props.loadTimeline
              ? React.createElement(
                  'button',
                  {
                    type: 'button',
                    onClick: () =>
                      void props.loadTimeline({
                        beforeSeq: 10,
                        limit: 50,
                        signal: loadTimelineSignal,
                      }),
                  },
                  'load-timeline',
                )
              : null,
          )
        : null,
  };
});

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ permissions: mockPermissions }),
}));

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => 1,
}));

jest.mock('@/services/agentSphere/im', () => ({
  imApi: mockImApi,
  superAgentApi: mockSuperAgentApi,
}));

jest.mock('@/services/agentSphere/models', () => ({
  modelApi: mockModelApi,
}));

const { AvatarActivityPage } =
  require('@/features/collab/AvatarActivityPage') as typeof import('@/features/collab/AvatarActivityPage');

const CLOUD_AGENT = {
  id: 7,
  name: 'Ops Avatar',
  agentType: 'CLOUD',
  status: 'ACTIVE',
  positionCode: 'PM',
  positionNameCn: 'Owner',
  positionNameEn: 'Owner',
};

const INSTANCES = {
  superAgentId: 7,
  routerInstance: {
    id: 71,
    name: 'Ops Router',
    instanceRole: 'ROUTER',
    status: 'ACTIVE',
    modelRouteId: 11,
  },
  workerInstance: {
    id: 72,
    name: 'Ops Worker',
    instanceRole: 'WORKER',
    status: 'ACTIVE',
    modelRouteId: 11,
  },
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AvatarActivityPage />
    </QueryClientProvider>,
  );
}

describe('AvatarActivityPage', () => {
  beforeEach(() => {
    mockPermissions = [
      PERMISSIONS.SUPER_AGENT_READ,
      PERMISSIONS.SUPER_AGENT_UPDATE,
    ];
    mockMessage.success.mockReset();
    mockMessage.error.mockReset();
    mockMessage.warning.mockReset();
    mockHistoryPush.mockReset();
    for (const fn of Object.values(mockSuperAgentApi)) fn.mockReset();
    for (const fn of Object.values(mockImApi)) fn.mockReset();
    for (const fn of Object.values(mockModelApi)) fn.mockReset();
    mockSuperAgentApi.detail.mockResolvedValue(CLOUD_AGENT);
    mockSuperAgentApi.instances.mockResolvedValue(INSTANCES);
    mockModelApi.routes.mockResolvedValue([
      { id: 11, providerName: 'Acme', modelName: 'model-a' },
    ]);
    mockSuperAgentApi.workItemTimeline.mockResolvedValue({
      rows: [],
      hasMore: false,
    });
    mockSuperAgentApi.retryWorkItem.mockResolvedValue({ id: 101 });
    mockSuperAgentApi.cancelWorkItem.mockResolvedValue({ id: 103 });
    mockSuperAgentApi.confirmWorkItem.mockResolvedValue({ id: 104 });
    mockImApi.createAgentDm.mockResolvedValue({ id: 88 });
  });

  it('loads built-in instances and backend-paginated work items with status filtering', async () => {
    mockSuperAgentApi.workItemPage.mockResolvedValue({
      records: [
        {
          id: 101,
          superAgentId: 7,
          title: 'Plan release',
          status: 'FAILED',
          attempt: 2,
          workerSessionId: 501,
          routerSessionId: 601,
          summary: 'failed summary',
          lastProgressAt: '2026-12-20 10:00:00',
        },
      ],
      total: 25,
      page: 1,
      pageSize: PAGINATION.COMPACT_PAGE_SIZE,
    });

    renderPage();

    expect(await screen.findByText('Ops Avatar')).toBeTruthy();
    expect(await screen.findByText('Ops Router')).toBeTruthy();
    expect(await screen.findByText('Ops Worker')).toBeTruthy();
    expect(screen.getAllByText(/Acme · model-a/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('collab.builtin').length).toBeGreaterThan(0);
    expect(await screen.findByText('Plan release')).toBeTruthy();
    expect(mockSuperAgentApi.detail).toHaveBeenCalledWith(7);
    expect(mockSuperAgentApi.instances).toHaveBeenCalledWith(7);
    expect(mockSuperAgentApi.workItemPage).toHaveBeenCalledWith(7, {
      status: undefined,
      page: PAGINATION.DEFAULT_PAGE,
      size: PAGINATION.COMPACT_PAGE_SIZE,
    });
    const firstRow = document.querySelector(
      '[data-row-id="101"]',
    ) as HTMLElement;
    expect(
      within(firstRow).getByText('collab.activity.status.FAILED'),
    ).toBeTruthy();

    fireEvent.click(screen.getByText('next-page'));
    await waitFor(() => {
      expect(mockSuperAgentApi.workItemPage).toHaveBeenCalledWith(7, {
        status: undefined,
        page: 2,
        size: PAGINATION.COMPACT_PAGE_SIZE,
      });
    });

    fireEvent.change(screen.getByLabelText('collab.activity.filterLabel'), {
      target: { value: 'FAILED' },
    });
    await waitFor(() => {
      expect(mockSuperAgentApi.workItemPage).toHaveBeenCalledWith(7, {
        status: 'FAILED',
        page: PAGINATION.DEFAULT_PAGE,
        size: PAGINATION.COMPACT_PAGE_SIZE,
      });
    });
  });

  it('opens read-only worker and router viewers and triggers work item actions', async () => {
    mockSuperAgentApi.workItemPage.mockResolvedValue({
      records: [
        {
          id: 101,
          superAgentId: 7,
          title: 'Failed task',
          status: 'FAILED',
          attempt: 2,
          workerSessionId: 501,
          routerSessionId: 601,
        },
        {
          id: 103,
          superAgentId: 7,
          title: 'Running task',
          status: 'RUNNING',
          attempt: 1,
          workerSessionId: 503,
        },
        {
          id: 104,
          superAgentId: 7,
          title: 'Speculating task',
          status: 'SPECULATING',
          attempt: 1,
          workerSessionId: 504,
        },
      ],
      total: 3,
      page: 1,
      pageSize: PAGINATION.COMPACT_PAGE_SIZE,
    });

    renderPage();
    await screen.findByText('Failed task');

    fireEvent.click(screen.getByText('#501'));
    const workerDrawer = screen.getByTestId('session-drawer');
    expect(workerDrawer.getAttribute('data-title')).toBe(
      'collab.activity.workerSessionTitle',
    );
    expect(workerDrawer.getAttribute('data-session-id')).toBe('501');
    expect(workerDrawer.getAttribute('data-has-loader')).toBe('true');
    fireEvent.click(screen.getByText('load-timeline'));
    await waitFor(() => {
      expect(mockSuperAgentApi.workItemTimeline).toHaveBeenCalledWith(
        7,
        101,
        {
          beforeSeq: 10,
          limit: 50,
        },
        { signal: loadTimelineSignal },
      );
    });
    fireEvent.click(screen.getByText('close-viewer'));

    const failedRow = document.querySelector(
      '[data-row-id="101"]',
    ) as HTMLElement;
    fireEvent.click(
      within(failedRow).getByText('collab.activity.viewRouterSession'),
    );
    const routerDrawer = screen.getByTestId('session-drawer');
    expect(routerDrawer.getAttribute('data-title')).toBe(
      'collab.activity.routerSessionTitle',
    );
    expect(routerDrawer.getAttribute('data-session-id')).toBe('601');
    expect(routerDrawer.getAttribute('data-has-loader')).toBe('false');
    fireEvent.click(screen.getByText('close-viewer'));

    const callsBeforeAction = mockSuperAgentApi.workItemPage.mock.calls.length;
    fireEvent.click(within(failedRow).getByText('collab.activity.retry'));
    await waitFor(() => {
      expect(mockSuperAgentApi.retryWorkItem).toHaveBeenCalledWith(7, 101);
    });
    expect(mockMessage.success).toHaveBeenCalledWith(
      'collab.activity.retrySuccess',
    );
    await waitFor(() => {
      expect(mockSuperAgentApi.workItemPage.mock.calls.length).toBeGreaterThan(
        callsBeforeAction,
      );
    });

    const runningRow = document.querySelector(
      '[data-row-id="103"]',
    ) as HTMLElement;
    fireEvent.click(within(runningRow).getByText('collab.activity.cancel'));
    await waitFor(() => {
      expect(mockSuperAgentApi.cancelWorkItem).toHaveBeenCalledWith(7, 103);
    });
    expect(mockMessage.success).toHaveBeenCalledWith(
      'collab.activity.cancelSuccess',
    );

    const speculatingRow = document.querySelector(
      '[data-row-id="104"]',
    ) as HTMLElement;
    fireEvent.click(
      within(speculatingRow).getByText('collab.activity.confirm'),
    );
    await waitFor(() => {
      expect(mockSuperAgentApi.confirmWorkItem).toHaveBeenCalledWith(7, 104);
    });
    expect(mockMessage.success).toHaveBeenCalledWith(
      'collab.activity.confirmSuccess',
    );
  });

  it('hides mutation actions without update permission', async () => {
    mockPermissions = [PERMISSIONS.SUPER_AGENT_READ];
    mockSuperAgentApi.workItemPage.mockResolvedValue({
      records: [
        {
          id: 101,
          superAgentId: 7,
          title: 'Failed task',
          status: 'FAILED',
          workerSessionId: 501,
          routerSessionId: 601,
        },
      ],
      total: 1,
      page: 1,
      pageSize: PAGINATION.COMPACT_PAGE_SIZE,
    });

    renderPage();
    await screen.findByText('Failed task');

    expect(screen.queryByText('collab.activity.retry')).toBeNull();
    expect(screen.queryByText('collab.activity.cancel')).toBeNull();
    expect(screen.queryByText('collab.activity.confirm')).toBeNull();
    const timelineButton = screen.getByText('collab.activity.viewTimeline');
    expect(timelineButton.closest('button')?.disabled).toBe(false);
  });

  it('disables the timeline action when a work item has no worker session', async () => {
    mockSuperAgentApi.workItemPage.mockResolvedValue({
      records: [
        {
          id: 102,
          superAgentId: 7,
          title: 'Queued task',
          status: 'QUEUED',
          workerSessionId: null,
        },
      ],
      total: 1,
      page: 1,
      pageSize: PAGINATION.COMPACT_PAGE_SIZE,
    });

    renderPage();
    await screen.findByText('Queued task');

    const timelineButton = screen.getByText('collab.activity.viewTimeline');
    expect(timelineButton.closest('button')?.disabled).toBe(true);
  });

  it('offers the full work item status filter set', async () => {
    mockSuperAgentApi.workItemPage.mockResolvedValue({
      records: [],
      total: 0,
      page: 1,
      pageSize: PAGINATION.COMPACT_PAGE_SIZE,
    });

    renderPage();
    const filter = (await screen.findByLabelText(
      'collab.activity.filterLabel',
    )) as HTMLSelectElement;
    const values = Array.from(filter.options).map((option) => option.value);
    expect(values).toEqual(
      expect.arrayContaining([
        'DISPATCHING',
        'BLOCKED',
        'DONE',
        'RUNNING',
        'FAILED',
      ]),
    );
  });

  it('shows an unsupported state for local digital employees', async () => {
    mockSuperAgentApi.detail.mockResolvedValue({
      ...CLOUD_AGENT,
      agentType: 'LOCAL',
    });

    renderPage();

    expect(
      await screen.findByText('collab.activity.localUnsupported'),
    ).toBeTruthy();
    expect(mockSuperAgentApi.workItemPage).not.toHaveBeenCalled();
    expect(mockSuperAgentApi.instances).not.toHaveBeenCalled();
    expect(mockModelApi.routes).not.toHaveBeenCalled();
  });

  it('shows a permission state when the user cannot read super agents', () => {
    mockPermissions = [];

    renderPage();

    expect(screen.getByText('collab.activity.noPermission')).toBeTruthy();
    expect(mockSuperAgentApi.detail).not.toHaveBeenCalled();
    expect(mockSuperAgentApi.workItemPage).not.toHaveBeenCalled();
  });
});
