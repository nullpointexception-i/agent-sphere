import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  workItemDetail: jest.fn(),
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
const mockInstanceApi = {
  get: jest.fn(),
  capabilitiesFull: jest.fn(),
};
const mockSessionApi = {
  pageByInstance: jest.fn(),
  timeline: jest.fn(),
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
    title,
    'aria-label': ariaLabel,
  }: {
    children?: any;
    onClick?: () => void;
    disabled?: boolean;
    loading?: boolean;
    title?: string;
    'aria-label'?: string;
  }) =>
    React.createElement(
      'button',
      {
        type: 'button',
        onClick,
        disabled,
        title,
        'aria-label': ariaLabel,
      },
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
  const Drawer = ({ open, children, title }: any) =>
    open
      ? React.createElement(
          'div',
          { 'data-testid': 'drawer' },
          title ? React.createElement('div', null, title) : null,
          children,
        )
      : null;
  const Empty = ({ description }: any) =>
    React.createElement('div', { 'data-testid': 'empty' }, description);
  const Tabs = ({ items = [] }: { items?: any[] }) =>
    React.createElement(
      'div',
      { 'data-testid': 'tabs' },
      items.map((item: any) =>
        React.createElement(
          'section',
          { key: item.key, 'data-tab': item.key },
          React.createElement('div', null, item.label),
          item.children,
        ),
      ),
    );
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({ message: mockMessage });
  return { App, Button, Drawer, Empty, Result, Select, Spin, Tabs };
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

jest.mock('@/services/agentSphere/instances', () => ({
  instanceApi: mockInstanceApi,
}));

jest.mock('@/services/agentSphere/sessions', () => ({
  sessionApi: mockSessionApi,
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

const INSTANCE_DETAIL = {
  id: 71,
  name: 'Ops Router',
  description: 'Built-in router',
  instanceRole: 'ROUTER',
  status: 'ACTIVE',
  ownerScope: 'USER',
  modelRouteId: 11,
  businessType: 'SUPER_AGENT',
  maxLoopCount: 6,
  completionProtocol: 'IMPLICIT_TEXT',
  activeInputMode: 'APPEND',
  allowConsoleSession: false,
  allowWidgetSession: false,
  createdBy: 'owner',
  createdAt: '2026-12-20 10:00:00',
  updatedAt: '2026-12-21 10:00:00',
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
    for (const fn of Object.values(mockInstanceApi)) fn.mockReset();
    for (const fn of Object.values(mockSessionApi)) fn.mockReset();
    mockSuperAgentApi.detail.mockResolvedValue(CLOUD_AGENT);
    mockSuperAgentApi.instances.mockResolvedValue(INSTANCES);
    mockSuperAgentApi.workItemDetail.mockResolvedValue({
      id: 101,
      superAgentId: 7,
      title: 'Plan release',
      goal: 'Plan the release',
      status: 'FAILED',
      attempt: 2,
      workerSessionId: 501,
      routerSessionId: 601,
      summary: 'failed summary',
      lastProgressAt: '2026-12-20 10:00:00',
    });
    mockModelApi.routes.mockResolvedValue([
      { id: 11, providerName: 'Acme', modelName: 'model-a' },
    ]);
    mockInstanceApi.get.mockResolvedValue(INSTANCE_DETAIL);
    mockInstanceApi.capabilitiesFull.mockResolvedValue([
      { capabilityType: 'mcp', capabilityId: 1, name: 'Example MCP' },
    ]);
    mockSessionApi.pageByInstance.mockResolvedValue({
      records: [
        {
          id: 801,
          title: 'Router session',
          status: 'ACTIVE',
          updatedAt: '2026-12-20 10:00:00',
        },
      ],
      total: 1,
      page: 1,
      pageSize: PAGINATION.COMPACT_PAGE_SIZE,
    });
    mockSessionApi.timeline.mockResolvedValue({ rows: [], hasMore: false });
    mockSuperAgentApi.workItemTimeline.mockResolvedValue({
      rows: [],
      hasMore: false,
    });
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
    expect(screen.getAllByText(/model-a/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('collab.builtin').length).toBeGreaterThan(0);
    expect(await screen.findByText('Plan release')).toBeTruthy();
    expect(mockSuperAgentApi.detail).toHaveBeenCalledWith(7);
    expect(mockSuperAgentApi.instances).toHaveBeenCalledWith(7);
    expect(mockSuperAgentApi.workItemPage).toHaveBeenCalledWith(7, {
      status: undefined,
      page: PAGINATION.DEFAULT_PAGE,
      size: PAGINATION.COMPACT_PAGE_SIZE,
    });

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

  it('opens read-only built-in instance detail with capabilities and timeline', async () => {
    mockSuperAgentApi.workItemPage.mockResolvedValue({
      records: [],
      total: 0,
      page: 1,
      pageSize: PAGINATION.COMPACT_PAGE_SIZE,
    });

    renderPage();
    await screen.findByText('Ops Router');
    const viewButtons = screen.getAllByText('collab.activity.viewDetail');
    fireEvent.click(viewButtons[0]);

    await waitFor(() => {
      expect(mockInstanceApi.get).toHaveBeenCalledWith(71);
      expect(mockInstanceApi.capabilitiesFull).toHaveBeenCalledWith(71);
      expect(mockSessionApi.pageByInstance).toHaveBeenCalledWith({
        instanceId: 71,
        page: PAGINATION.DEFAULT_PAGE,
        size: PAGINATION.COMPACT_PAGE_SIZE,
      });
    });

    expect(await screen.findByText('Example MCP')).toBeTruthy();
    expect(await screen.findByText('Router session')).toBeTruthy();
    expect(
      screen.getByText('collab.activity.instanceReadOnlyHint'),
    ).toBeTruthy();
    expect(screen.queryByText('collab.activity.retry')).toBeNull();
    expect(screen.queryByText('collab.activity.cancel')).toBeNull();
    expect(screen.queryByText('collab.activity.confirm')).toBeNull();

    fireEvent.click(screen.getByText('Router session'));
    const viewer = screen.getByTestId('session-drawer');
    expect(viewer.getAttribute('data-session-id')).toBe('801');
    expect(viewer.getAttribute('data-title')).toBe('Router session');
  });

  it('only exposes work item detail and opens read-only session viewers from it', async () => {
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
    expect(screen.queryByText('collab.activity.viewTimeline')).toBeNull();
    expect(screen.queryByText('collab.activity.viewRouterSession')).toBeNull();
    expect(screen.getAllByText('collab.activity.viewDetail')).toHaveLength(3);

    const workItemCard = document.querySelector(
      '[data-row-id="101"]',
    ) as HTMLElement;
    fireEvent.click(workItemCard.querySelector('button') as HTMLButtonElement);

    await waitFor(() => {
      expect(mockSuperAgentApi.workItemDetail).toHaveBeenCalledWith(7, 101);
    });
    expect(await screen.findByText('Plan the release')).toBeTruthy();

    fireEvent.click(screen.getByText('collab.activity.viewTimeline'));
    const workerDrawer = screen.getByTestId('session-drawer');
    expect(workerDrawer.getAttribute('data-session-id')).toBe('501');
    fireEvent.click(screen.getByText('load-timeline'));
    await waitFor(() => {
      expect(mockSuperAgentApi.workItemTimeline).toHaveBeenCalledWith(
        7,
        101,
        { beforeSeq: 10, limit: 50 },
        { signal: loadTimelineSignal },
      );
    });
    fireEvent.click(screen.getByText('close-viewer'));

    fireEvent.click(screen.getByText('collab.activity.viewRouterSession'));
    const routerDrawer = screen.getByTestId('session-drawer');
    expect(routerDrawer.getAttribute('data-session-id')).toBe('601');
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
