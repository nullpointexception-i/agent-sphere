import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DESKTOP_TOOL_RUN_PAGE_SIZE } from '@/features/desktop/desktopConstants';

const mockMessageSuccess = jest.fn();
const mockMessageError = jest.fn();
const mockToolRunsPage = jest.fn();
const mockCancelRun = jest.fn();

jest.mock('@umijs/max', () => ({
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ id }: { id: string }) => id,
  }),
}));
jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('@/hooks/useTenantId', () => ({ useTenantId: () => 1 }));
jest.mock('antd', () => {
  const React = require('react');
  const App = Object.assign(
    ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    {
      useApp: () => ({
        message: { success: mockMessageSuccess, error: mockMessageError },
      }),
    },
  );
  const Button = ({
    children,
    onClick,
    disabled,
    loading,
    type: _type,
    size: _size,
    danger: _danger,
    icon: _icon,
    ...rest
  }: Record<string, any>) =>
    React.createElement(
      'button',
      {
        ...rest,
        type: 'button',
        onClick,
        disabled: Boolean(disabled || loading),
      },
      children,
    );
  const Alert = ({ title, description }: Record<string, any>) =>
    React.createElement(
      'div',
      { role: 'alert' },
      React.createElement('span', null, title),
      React.createElement('span', null, description),
    );
  const Space = ({ children }: { children?: React.ReactNode }) =>
    React.createElement('span', null, children);
  const Typography = Object.assign(
    ({ children }: { children?: React.ReactNode }) =>
      React.createElement('span', null, children),
    {
      Text: ({ children }: { children?: React.ReactNode }) =>
        React.createElement('span', null, children),
    },
  );
  return { Alert, App, Button, Space, Typography };
});
jest.mock('@/components/ui/DataTable', () => {
  const React = require('react');
  const DataTable = ({
    dataSource,
    columns,
    loading,
    locale,
  }: Record<string, any>) => {
    const rows = Array.isArray(dataSource) ? dataSource : [];
    return React.createElement(
      'div',
      {
        'data-testid': 'runs-table',
        'data-loading': loading ? 'true' : 'false',
      },
      rows.length === 0
        ? React.createElement(
            'div',
            { 'data-testid': 'runs-empty' },
            locale?.emptyText,
          )
        : rows.map((row: Record<string, any>) =>
            React.createElement(
              'div',
              { key: row.id, 'data-testid': `run-${row.id}` },
              (columns || []).map((column: Record<string, any>, index: number) =>
                React.createElement(
                  'span',
                  { key: index },
                  column.render
                    ? column.render(row[column.dataIndex], row)
                    : row[column.dataIndex],
                ),
              ),
            ),
          ),
    );
  };
  return { DataTable };
});
jest.mock('@/services/agentSphere/devices', () => ({
  deviceApi: {
    toolRunsPage: (...args: unknown[]) => mockToolRunsPage(...args),
    cancelRun: (...args: unknown[]) => mockCancelRun(...args),
  },
}));

const { LocalToolRunsTable } = require(
  '@/features/desktop/LocalToolRunsTable',
) as typeof import('@/features/desktop/LocalToolRunsTable');

function createClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

function renderTable(connectionId?: number, client = createClient()) {
  return render(
    <QueryClientProvider client={client}>
      <LocalToolRunsTable connectionId={connectionId} />
    </QueryClientProvider>,
  );
}

describe('LocalToolRunsTable pagination', () => {
  beforeEach(() => {
    mockMessageSuccess.mockReset();
    mockMessageError.mockReset();
    mockToolRunsPage.mockReset();
    mockCancelRun.mockReset();
    mockToolRunsPage.mockResolvedValue({
      records: [
        {
          id: 1,
          connectionId: 7,
          toolName: 'shell',
          status: 'RUNNING',
        },
      ],
      total: 25,
      page: 1,
      pageSize: DESKTOP_TOOL_RUN_PAGE_SIZE,
    });
    mockCancelRun.mockResolvedValue(undefined);
  });

  it('requests backend pages, refreshes current page, and resets on connection change', async () => {
    const client = createClient();
    const { rerender } = renderTable(7, client);

    await waitFor(() => expect(mockToolRunsPage).toHaveBeenCalled());
    expect(mockToolRunsPage).toHaveBeenCalledWith(
      { connectionId: 7, page: 1, size: DESKTOP_TOOL_RUN_PAGE_SIZE },
      expect.anything(),
    );
    await waitFor(() => expect(screen.getByText('shell')).toBeTruthy());

    fireEvent.click(screen.getByLabelText('common.nextPage'));
    await waitFor(() =>
      expect(mockToolRunsPage).toHaveBeenCalledWith(
        { connectionId: 7, page: 2, size: DESKTOP_TOOL_RUN_PAGE_SIZE },
        expect.anything(),
      ),
    );

    await waitFor(() =>
      expect(
        screen.getByTestId('runs-table').getAttribute('data-loading'),
      ).toBe('false'),
    );
    const pageTwoCallsBeforeRefresh = mockToolRunsPage.mock.calls.filter(
      (call) => call[0]?.page === 2,
    ).length;
    fireEvent.click(screen.getByText('desktop.localTools.runs.refresh'));
    await waitFor(() =>
      expect(
        mockToolRunsPage.mock.calls.filter((call) => call[0]?.page === 2)
          .length,
      ).toBeGreaterThan(pageTwoCallsBeforeRefresh),
    );

    await waitFor(() =>
      expect(
        screen.getByTestId('runs-table').getAttribute('data-loading'),
      ).toBe('false'),
    );
    const callsBeforeCancel = mockToolRunsPage.mock.calls.length;
    fireEvent.click(screen.getByText('desktop.localTools.runs.cancel'));
    await waitFor(() => expect(mockCancelRun).toHaveBeenCalledWith(1));
    await waitFor(() =>
      expect(mockToolRunsPage.mock.calls.length).toBeGreaterThan(
        callsBeforeCancel,
      ),
    );
    const lastCall =
      mockToolRunsPage.mock.calls[mockToolRunsPage.mock.calls.length - 1];
    expect(lastCall?.[0]).toEqual({
      connectionId: 7,
      page: 2,
      size: DESKTOP_TOOL_RUN_PAGE_SIZE,
    });

    mockToolRunsPage.mockResolvedValue({
      records: [],
      total: 0,
      page: 1,
      pageSize: DESKTOP_TOOL_RUN_PAGE_SIZE,
    });
    rerender(
      <QueryClientProvider client={client}>
        <LocalToolRunsTable connectionId={9} />
      </QueryClientProvider>,
    );
    await waitFor(() =>
      expect(mockToolRunsPage).toHaveBeenCalledWith(
        { connectionId: 9, page: 1, size: DESKTOP_TOOL_RUN_PAGE_SIZE },
        expect.anything(),
      ),
    );
  });

  it('shows an error alert and a no-connection empty state', async () => {
    mockToolRunsPage.mockRejectedValueOnce(new Error('load failed'));
    const { unmount } = renderTable(7);
    await waitFor(() =>
      expect(
        screen.getByText('desktop.localDevices.runs.loadFailed'),
      ).toBeTruthy(),
    );
    unmount();

    mockToolRunsPage.mockClear();
    renderTable(undefined);
    expect(
      screen.getByText('desktop.localDevices.runs.noConnection'),
    ).toBeTruthy();
    expect(mockToolRunsPage).not.toHaveBeenCalled();
  });
});
