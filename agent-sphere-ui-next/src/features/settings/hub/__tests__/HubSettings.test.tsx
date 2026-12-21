import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import {
  HUB_KIND,
  HUB_SCOPE_KINDS,
  RESOURCE_SCOPE,
} from '@/constants/status';
import { settingsQueryKeys } from '@/features/settings/queryKeys';
import { HUB_PAGE_SIZE, HUB_SCOPE_FILTER_ALL } from '../hub.constants';

const mockTenantId = 1;
const mockMessage = {
  success: jest.fn(),
  error: jest.fn(),
  warning: jest.fn(),
};
const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockCapabilityApi = {
  mcpHub: jest.fn(),
  skillHub: jest.fn(),
  cliHub: jest.fn(),
  mcpHubFollow: jest.fn(),
  skillHubFollow: jest.fn(),
  cliHubFollow: jest.fn(),
  mcpHubUnfollow: jest.fn(),
  skillHubUnfollow: jest.fn(),
  cliHubUnfollow: jest.fn(),
  mcpHubInstall: jest.fn(),
  skillHubInstall: jest.fn(),
  cliHubInstall: jest.fn(),
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
}));
jest.mock('@ant-design/icons', () => ({
  LeftOutlined: () => null,
  RightOutlined: () => null,
}));
jest.mock('antd', () => {
  const React = require('react');
  const Input: any = (props: Record<string, unknown>) =>
    React.createElement('input', { placeholder: props.placeholder });
  Input.Search = (props: Record<string, unknown>) =>
    React.createElement('input', {
      placeholder: props.placeholder,
      onKeyDown: (event: {
        key: string;
        currentTarget: { value: string };
      }) => {
        if (event.key === 'Enter' && typeof props.onSearch === 'function') {
          (props.onSearch as (value: string) => void)(
            event.currentTarget.value,
          );
        }
      },
    });
  const Button = ({
    children,
    disabled,
    loading,
    onClick,
    size: _size,
    type: _type,
    icon: _icon,
    danger: _danger,
    ghost: _ghost,
    ...rest
  }: Record<string, unknown>) =>
    React.createElement(
      'button',
      { ...rest, disabled, onClick },
      loading ? 'loading' : children,
    );
  const Select = ({
    value,
    onChange,
    options = [],
  }: {
    value?: string;
    onChange?: (value: string) => void;
    options?: Array<{ value: string; label: string }>;
  }) =>
    React.createElement(
      'select',
      {
        value: value ?? '',
        onChange: (event: { target: { value: string } }) =>
          onChange?.(event.target.value),
      },
      options.map((option) =>
        React.createElement(
          'option',
          { key: option.value, value: option.value },
          option.label,
        ),
      ),
    );
  const Switch = ({
    checked,
    onChange,
  }: {
    checked?: boolean;
    onChange?: (checked: boolean) => void;
  }) =>
    React.createElement('input', {
      type: 'checkbox',
      role: 'checkbox',
      checked: Boolean(checked),
      onChange: (event: { target: { checked: boolean } }) =>
        onChange?.(event.target.checked),
    });
  const Tooltip = ({
    title,
    children,
  }: {
    title?: string;
    children?: ReactNode;
  }) =>
    React.createElement(
      'span',
      { title: typeof title === 'string' ? title : undefined },
      children,
    );
  const Alert = ({
    message,
    description,
    action,
  }: {
    message?: ReactNode;
    description?: ReactNode;
    action?: ReactNode;
  }) =>
    React.createElement(
      'div',
      { role: 'alert' },
      React.createElement('div', null, message),
      description ? React.createElement('div', null, description) : null,
      action || null,
    );
  const Table = ({
    columns = [],
    dataSource = [],
    locale,
  }: {
    columns?: Array<{
      dataIndex?: string;
      render?: (value: unknown, record: any, index: number) => ReactNode;
    }>;
    dataSource?: any[];
    locale?: { emptyText?: ReactNode };
  }) =>
    React.createElement(
      'table',
      null,
      React.createElement(
        'tbody',
        null,
        dataSource.length
          ? dataSource.map((record, rowIndex) =>
              React.createElement(
                'tr',
                { key: record.id ?? rowIndex },
                columns.map((column, columnIndex) => {
                  const value = column.dataIndex
                    ? record[column.dataIndex]
                    : undefined;
                  return React.createElement(
                    'td',
                    { key: columnIndex },
                    column.render
                      ? column.render(value, record, rowIndex)
                      : value,
                  );
                }),
              ),
            )
          : React.createElement(
              'tr',
              { 'data-empty': 'true' },
              React.createElement('td', null, locale?.emptyText),
            ),
      ),
    );
  const App = {
    useApp: () => ({ message: mockMessage }),
  };
  return { Alert, App, Button, Input, Select, Switch, Table, Tooltip };
});
jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => mockTenantId,
}));
jest.mock('@/services/agentSphere/capabilities', () => ({
  capabilityApi: mockCapabilityApi,
}));

let hubModule: typeof import('@/features/settings/HubSettings');

const cliInstallable = {
  id: 11,
  name: 'CLI Installable',
  description: 'Installable CLI entry',
  publisherName: 'alice',
  scopeKind: RESOURCE_SCOPE.ENTERPRISE,
  version: 2,
  followCount: 1,
  installCount: 3,
  mine: false,
  followed: false,
  installedCliId: null,
};
const cliOwned = {
  id: 12,
  name: 'Own CLI',
  publisherName: 'me',
  scopeKind: RESOURCE_SCOPE.PLATFORM,
  version: 1,
  mine: true,
  followed: false,
  installedCliId: null,
};
const cliInstalled = {
  id: 13,
  name: 'Installed CLI',
  publisherName: 'bob',
  scopeKind: RESOURCE_SCOPE.ENTERPRISE,
  version: 4,
  mine: false,
  followed: true,
  installedCliId: 99,
};

function createQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

function renderHub(queryClient: QueryClient) {
  return render(
    <QueryClientProvider client={queryClient}>
      <hubModule.HubSettings />
    </QueryClientProvider>,
  );
}

describe('HubSettings', () => {
  beforeAll(() => {
    hubModule = require('@/features/settings/HubSettings');
  });

  beforeEach(() => {
    for (const mockFn of Object.values(mockCapabilityApi)) {
      mockFn.mockReset();
      mockFn.mockResolvedValue({ records: [], total: 0 });
    }
    mockCapabilityApi.cliHubFollow.mockResolvedValue(true);
    mockCapabilityApi.cliHubUnfollow.mockResolvedValue(true);
    mockCapabilityApi.cliHubInstall.mockResolvedValue({ id: 100 });
    mockMessage.success.mockReset();
    mockMessage.error.mockReset();
    mockMessage.warning.mockReset();
  });

  it('renders MCP, Skill, and CLI tabs with backend pagination and scoped filters', async () => {
    mockCapabilityApi.mcpHub.mockResolvedValue({
      records: [],
      total: HUB_PAGE_SIZE * 2,
    });
    mockCapabilityApi.cliHub.mockResolvedValue({
      records: [cliInstallable],
      total: 1,
    });
    const queryClient = createQueryClient();
    renderHub(queryClient);

    expect(screen.getByText('hub.kind.MCP')).toBeTruthy();
    expect(screen.getByText('hub.kind.SKILL')).toBeTruthy();
    expect(screen.getByText('hub.kind.CLI')).toBeTruthy();

    const scopeSelect = screen.getByRole('combobox') as HTMLSelectElement;
    expect(
      Array.from(scopeSelect.options).map((option) => option.value),
    ).toEqual([HUB_SCOPE_FILTER_ALL, ...HUB_SCOPE_KINDS]);

    await waitFor(() => {
      expect(mockCapabilityApi.mcpHub).toHaveBeenCalledWith({
        page: 1,
        size: HUB_PAGE_SIZE,
        keyword: undefined,
        scopeKind: undefined,
      });
    });

    await waitFor(() => {
      const nextButton = screen.getByLabelText(
        'common.nextPage',
      ) as HTMLButtonElement;
      expect(nextButton.disabled).toBe(false);
    });
    fireEvent.click(screen.getByLabelText('common.nextPage'));
    await waitFor(() => {
      expect(mockCapabilityApi.mcpHub).toHaveBeenLastCalledWith({
        page: 2,
        size: HUB_PAGE_SIZE,
        keyword: undefined,
        scopeKind: undefined,
      });
    });

    fireEvent.change(scopeSelect, {
      target: { value: RESOURCE_SCOPE.ENTERPRISE },
    });
    await waitFor(() => {
      expect(mockCapabilityApi.mcpHub).toHaveBeenLastCalledWith({
        page: 1,
        size: HUB_PAGE_SIZE,
        keyword: undefined,
        scopeKind: RESOURCE_SCOPE.ENTERPRISE,
      });
    });

    fireEvent.click(screen.getByText('hub.kind.CLI'));
    await waitFor(() => {
      expect(mockCapabilityApi.cliHub).toHaveBeenLastCalledWith({
        page: 1,
        size: HUB_PAGE_SIZE,
        keyword: undefined,
        scopeKind: RESOURCE_SCOPE.ENTERPRISE,
      });
    });
    await waitFor(() => {
      expect(screen.getByText('CLI Installable')).toBeTruthy();
    });
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.queryKey),
    ).toContainEqual(
      settingsQueryKeys.hub(
        mockTenantId,
        HUB_KIND.CLI,
        1,
        '',
        RESOURCE_SCOPE.ENTERPRISE,
      ),
    );
  });

  it('installs and follows CLI entries then refreshes capability caches', async () => {
    mockCapabilityApi.cliHub.mockResolvedValue({
      records: [cliInstallable],
      total: 1,
    });
    const queryClient = createQueryClient();
    const invalidateSpy = jest.spyOn(queryClient, 'invalidateQueries');
    renderHub(queryClient);

    fireEvent.click(screen.getByText('hub.kind.CLI'));
    await waitFor(() => {
      expect(screen.getByText('CLI Installable')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByText('common.install'));

    await waitFor(() => {
      expect(mockCapabilityApi.cliHubInstall).toHaveBeenCalledWith(
        cliInstallable.id,
        true,
      );
    });
    await waitFor(() => {
      expect(mockMessage.success).toHaveBeenCalledWith('hub.installSuccess');
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: settingsQueryKeys.capabilitiesPrefix(mockTenantId),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: settingsQueryKeys.hubPrefix(mockTenantId, HUB_KIND.CLI),
    });

    await waitFor(() => {
      const followButton = screen
        .getByText('common.follow')
        .closest('button') as HTMLButtonElement;
      expect(followButton.disabled).toBe(false);
    });
    fireEvent.click(screen.getByText('common.follow'));
    await waitFor(() => {
      expect(mockCapabilityApi.cliHubFollow).toHaveBeenCalledWith(
        cliInstallable.id,
      );
    });
    await waitFor(() => {
      expect(mockMessage.success).toHaveBeenCalledWith('hub.followSuccess');
    });
  });

  it('disables own-published installs with a hint and supports unfollow', async () => {
    mockCapabilityApi.cliHub.mockResolvedValue({
      records: [cliOwned, cliInstalled],
      total: 2,
    });
    const queryClient = createQueryClient();
    renderHub(queryClient);

    fireEvent.click(screen.getByText('hub.kind.CLI'));
    await waitFor(() => {
      expect(screen.getByText('Own CLI')).toBeTruthy();
    });

    const ownRow = screen.getByText('Own CLI').closest('tr') as HTMLElement;
    const ownInstall = within(ownRow)
      .getByText('common.install')
      .closest('button');
    expect(ownInstall?.disabled).toBe(true);
    expect(within(ownRow).getByTitle('hub.cannotInstallOwn')).toBeTruthy();

    const installedRow = screen
      .getByText('Installed CLI')
      .closest('tr') as HTMLElement;
    const installedButton = within(installedRow)
      .getByText('hub.installedLocal')
      .closest('button');
    expect(installedButton?.disabled).toBe(true);

    fireEvent.click(within(installedRow).getByText('common.unfollow'));
    await waitFor(() => {
      expect(mockCapabilityApi.cliHubUnfollow).toHaveBeenCalledWith(
        cliInstalled.id,
      );
    });
    expect(mockCapabilityApi.cliHubInstall).not.toHaveBeenCalled();
  });

  it('shows an error state with retry when the hub list fails', async () => {
    mockCapabilityApi.mcpHub
      .mockRejectedValueOnce(new Error('backend down'))
      .mockResolvedValue({ records: [], total: 0 });
    const queryClient = createQueryClient();
    renderHub(queryClient);

    await waitFor(() => {
      expect(screen.getByText('hub.loadFailed')).toBeTruthy();
    });
    expect(screen.getByText('backend down')).toBeTruthy();

    fireEvent.click(screen.getByText('common.retry'));
    await waitFor(() => {
      expect(mockCapabilityApi.mcpHub).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(screen.getByText('hub.mcpEmpty')).toBeTruthy();
    });
  });
});
