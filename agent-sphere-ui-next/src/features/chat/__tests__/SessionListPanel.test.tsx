import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntApp } from 'antd';
import type { ReactNode } from 'react';

let mockTenantId = 1;
const mockSessionList = jest.fn();
const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  getAllLocales: () => ['en-US'],
  getIntl: () => mockIntl,
}));
jest.mock('@ant-design/icons', () => {
  const IconStub = () => null;
  return {
    CheckOutlined: IconStub,
    CheckSquareOutlined: IconStub,
    CloseCircleOutlined: IconStub,
    CloseOutlined: IconStub,
    EditOutlined: IconStub,
    LeftOutlined: IconStub,
    MessageOutlined: IconStub,
    RightOutlined: IconStub,
    SearchOutlined: IconStub,
  };
});
jest.mock('antd', () => {
  const React = require('react');
  const Input = (props: Record<string, unknown>) => {
    const {
      variant: _variant,
      allowClear: _allowClear,
      size: _size,
      ...rest
    } = props;
    return React.createElement('input', rest);
  };
  const Spin = (props: { children?: ReactNode }) =>
    React.createElement('span', { 'data-spin': 'true' }, props.children);
  const App = Object.assign(
    ({ children }: { children?: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    { useApp: () => ({ modal: { confirm: jest.fn() } }) },
  );
  return { App, Input, Spin };
});
jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => mockTenantId,
}));
jest.mock('@/services/agentSphere/sessions', () => ({
  sessionApi: {
    list: (...args: unknown[]) => mockSessionList(...args),
  },
}));

const sessionRows = Array.from({ length: 12 }, (_, index) => ({
  id: index + 1,
  title: `Session ${index + 1}`,
  agentInstanceId: 1,
  updatedAt: '2026-01-01T00:00:00Z',
}));

let panelModule: typeof import('@/features/chat/components/SessionListPanel');

function renderPanel(
  queryClient: QueryClient,
  props: Partial<
    import('@/features/chat/components/SessionListPanel').SessionListPanelProps
  > = {},
) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AntApp>{children}</AntApp>
    </QueryClientProvider>
  );
  const panelProps = {
    open: true,
    instances: [{ id: 1, name: 'Agent 1' }],
    activeInstanceId: 1,
    activeSessionId: 1,
    onSelectSession: jest.fn(),
    ...props,
  };
  return {
    ...render(<panelModule.SessionListPanel {...panelProps} />, { wrapper }),
    panelProps,
  };
}

describe('SessionListPanel tenant isolation', () => {
  beforeAll(() => {
    panelModule = require('@/features/chat/components/SessionListPanel');
  });

  beforeEach(() => {
    mockTenantId = 1;
    mockSessionList.mockReset();
    mockSessionList.mockImplementation(
      async (params: { offset: number; limit: number }) =>
        sessionRows.slice(params.offset, params.offset + params.limit),
    );
  });

  it('uses tenant scoped query keys and resets panel state on tenant change', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const { rerender } = renderPanel(queryClient);

    await waitFor(() => {
      expect(screen.getByText('Session 1')).toBeTruthy();
    });
    const initialKeys = queryClient
      .getQueryCache()
      .getAll()
      .map((query) => query.queryKey);
    expect(initialKeys).toContainEqual([
      'tenant',
      1,
      'session-search',
      1,
      '',
      1,
    ]);

    const searchInput = screen.getByPlaceholderText('chat.searchSessions');
    fireEvent.change(searchInput, { target: { value: 'alpha' } });
    await waitFor(() => {
      expect(
        mockSessionList.mock.calls.some((call) => call[0]?.keyword === 'alpha'),
      ).toBe(true);
    });

    fireEvent.click(screen.getByText('chat.batchOperation'));
    expect(screen.getByText('chat.batchClose')).toBeTruthy();

    mockTenantId = 2;
    rerender(
      <QueryClientProvider client={queryClient}>
        <AntApp>
          <panelModule.SessionListPanel
            open
            instances={[{ id: 1, name: 'Agent 1' }]}
            activeInstanceId={1}
            activeSessionId={1}
            onSelectSession={jest.fn()}
          />
        </AntApp>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(
        (screen.getByPlaceholderText('chat.searchSessions') as HTMLInputElement)
          .value,
      ).toBe('');
    });
    await waitFor(() => {
      expect(screen.getByText('chat.batchOperation')).toBeTruthy();
    });
    expect(screen.queryByText('chat.batchClose')).toBeNull();

    await waitFor(() => {
      const keys = queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.queryKey);
      expect(keys).toContainEqual(['tenant', 2, 'session-search', 1, '', 1]);
    });
  });

  it('shows an error state instead of stale rows when loading fails', async () => {
    mockSessionList.mockRejectedValue(new Error('network failed'));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderPanel(queryClient);

    await waitFor(() => {
      expect(screen.getByText('chat.sessionListLoadFailed')).toBeTruthy();
    });
    expect(screen.queryByText('Session 1')).toBeNull();
  });
});
