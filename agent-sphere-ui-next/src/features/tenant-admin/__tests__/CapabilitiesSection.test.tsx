import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PERMISSIONS } from '@/constants/permissions';
import { PAGINATION } from '@/constants/pagination';
import { RESOURCE_SCOPE } from '@/constants/status';

let mockPermissions: string[] = [];
let mockOrgContext: any = {};
const mockMessage = { success: jest.fn(), error: jest.fn(), warning: jest.fn() };
const mockConfirm = jest.fn();
const mockCapabilityApi = {
  mcpHub: jest.fn(),
  skillHub: jest.fn(),
  cliHub: jest.fn(),
  mcpHubTakedown: jest.fn(),
  skillHubTakedown: jest.fn(),
  mcpHubDetail: jest.fn(),
  skillHubDetail: jest.fn(),
  cliHubDetail: jest.fn(),
};
const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
}));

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
  const Input: any = (props: any) =>
    React.createElement('input', { placeholder: props.placeholder });
  Input.Search = (props: any) =>
    React.createElement('input', { placeholder: props.placeholder });
  const Select = ({
    value,
    onChange,
    options = [],
    ...rest
  }: {
    value?: string;
    onChange?: (value: string) => void;
    options?: Array<{ value: string; label: string }>;
    [key: string]: unknown;
  }) => {
    const { size: _size, style: _style, ...safe } = rest;
    return React.createElement(
      'select',
      {
        ...safe,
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
  };
  const Space = ({ children }: { children?: any }) =>
    React.createElement('span', null, children);
  const Modal = ({
    open,
    title,
    children,
  }: {
    open?: boolean;
    title?: any;
    children?: any;
  }) =>
    open
      ? React.createElement(
          'div',
          { role: 'dialog' },
          React.createElement('div', null, title),
          children,
        )
      : null;
  const Spin = () => React.createElement('span', { 'data-testid': 'spin' });
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({ message: mockMessage, modal: { confirm: mockConfirm } });
  return { App, Button, Input, Modal, Select, Space, Spin };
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
                    column.render
                      ? column.render(value, record, index)
                      : value,
                  );
                }),
              ),
            )
          : React.createElement('span', null, locale?.emptyText),
      ),
  };
});

jest.mock('@/components/ui/BackendPagination', () => ({
  BackendPagination: ({ page, total }: { page: number; total: number }) => {
    const React = require('react');
    return React.createElement('span', {
      'data-testid': 'backend-pagination',
      'data-page': page,
      'data-total': total,
    });
  },
}));

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ permissions: mockPermissions }),
}));
jest.mock('@/hooks/useTenantId', () => ({ useTenantId: () => 1 }));
jest.mock('@/hooks/useCurrentOrgContext', () => ({
  useCurrentOrgContext: () => mockOrgContext,
}));
jest.mock('@/services/agentSphere/capabilities', () => ({
  capabilityApi: mockCapabilityApi,
}));

const { CapabilitiesSection } = require(
  '@/features/tenant-admin/sections/CapabilitiesSection',
) as typeof import('@/features/tenant-admin/sections/CapabilitiesSection');

const ENTERPRISE_CONTEXT = {
  tenantId: 1,
  tenantName: 'Acme',
  pathNames: ['Platform', 'Acme'],
  isLoading: false,
  isPlatform: false,
  isEnterprise: true,
  isOrganization: false,
};

const ORGANIZATION_CONTEXT = {
  ...ENTERPRISE_CONTEXT,
  tenantName: 'Org',
  pathNames: ['Platform', 'Acme', 'Org'],
  isEnterprise: false,
  isOrganization: true,
};

const ALL_HUB_PERMISSIONS = [
  PERMISSIONS.CAPABILITY_MCP_READ,
  PERMISSIONS.CAPABILITY_SKILL_READ,
  PERMISSIONS.CAPABILITY_CLI_READ,
  PERMISSIONS.CAPABILITY_MCP_DELETE,
  PERMISSIONS.CAPABILITY_SKILL_DELETE,
];

const mcpEnterprise = {
  id: 11,
  name: 'MCP Enterprise',
  description: 'Enterprise MCP',
  publisherName: 'alice',
  scopeKind: RESOURCE_SCOPE.ENTERPRISE,
  version: 2,
  followCount: 1,
  installCount: 3,
  mine: false,
};
const mcpPlatform = {
  ...mcpEnterprise,
  id: 12,
  name: 'MCP Platform',
  scopeKind: RESOURCE_SCOPE.PLATFORM,
};
const skillEnterprise = {
  ...mcpEnterprise,
  id: 21,
  name: 'Skill Enterprise',
  description: 'Enterprise Skill',
};
const cliEnterprise = {
  ...mcpEnterprise,
  id: 31,
  name: 'CLI Enterprise',
  description: 'Enterprise CLI',
};

function renderSection() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <CapabilitiesSection />
      </QueryClientProvider>,
    ),
  };
}

describe('CapabilitiesSection shared Hub administration', () => {
  beforeEach(() => {
    mockPermissions = [...ALL_HUB_PERMISSIONS];
    mockOrgContext = ENTERPRISE_CONTEXT;
    mockMessage.success.mockReset();
    mockMessage.error.mockReset();
    mockConfirm.mockReset();
    for (const fn of Object.values(mockCapabilityApi)) {
      fn.mockReset();
    }
    mockCapabilityApi.mcpHub.mockResolvedValue({
      records: [mcpEnterprise, mcpPlatform],
      total: 2,
    });
    mockCapabilityApi.skillHub.mockResolvedValue({
      records: [skillEnterprise],
      total: 1,
    });
    mockCapabilityApi.cliHub.mockResolvedValue({
      records: [cliEnterprise],
      total: 1,
    });
    mockCapabilityApi.mcpHubTakedown.mockResolvedValue(undefined);
    mockCapabilityApi.skillHubTakedown.mockResolvedValue(undefined);
    mockCapabilityApi.mcpHubDetail.mockResolvedValue(mcpEnterprise);
    mockCapabilityApi.skillHubDetail.mockResolvedValue(skillEnterprise);
    mockCapabilityApi.cliHubDetail.mockResolvedValue({
      ...cliEnterprise,
      commandTemplate: 'echo hello',
      workingDir: '/tmp',
      paramSchema: '{}',
    });
  });

  it('renders MCP, Skill, and CLI tabs with enterprise scope filtering and pagination', async () => {
    renderSection();

    await waitFor(() => {
      expect(mockCapabilityApi.mcpHub).toHaveBeenCalledWith({
        page: 1,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: undefined,
        scopeKind: RESOURCE_SCOPE.ENTERPRISE,
      });
    });
    expect(screen.getByText('tenantAdmin.capabilities.mcp')).toBeTruthy();
    expect(screen.getByText('tenantAdmin.capabilities.skill')).toBeTruthy();
    expect(screen.getByText('tenantAdmin.capabilities.cli')).toBeTruthy();
    expect(await screen.findByText('MCP Enterprise')).toBeTruthy();

    const scopeSelect = screen.getByRole('combobox') as HTMLSelectElement;
    expect(scopeSelect.value).toBe(RESOURCE_SCOPE.ENTERPRISE);
    expect(Array.from(scopeSelect.options).map((item) => item.value)).toEqual([
      'ALL',
      RESOURCE_SCOPE.PLATFORM,
      RESOURCE_SCOPE.ENTERPRISE,
    ]);

    fireEvent.change(scopeSelect, {
      target: { value: RESOURCE_SCOPE.PLATFORM },
    });
    await waitFor(() => {
      expect(mockCapabilityApi.mcpHub).toHaveBeenLastCalledWith({
        page: 1,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: undefined,
        scopeKind: RESOURCE_SCOPE.PLATFORM,
      });
    });
  });

  it('shows takedown only for enterprise MCP and Skill rows and calls the real takedown endpoints', async () => {
    mockConfirm.mockImplementation((config: { onOk?: () => void }) => {
      void config.onOk?.();
    });
    renderSection();

    await screen.findByText('MCP Enterprise');
    expect(screen.getByText('MCP Platform')).toBeTruthy();
    const takedownButtons = screen.getAllByText(
      'tenantAdmin.capabilities.takedown',
    );
    expect(takedownButtons).toHaveLength(1);

    fireEvent.click(takedownButtons[0]);
    await waitFor(() => {
      expect(mockCapabilityApi.mcpHubTakedown).toHaveBeenCalledWith(11);
    });
    expect(mockMessage.success).toHaveBeenCalledWith(
      'tenantAdmin.capabilities.takedownSuccess',
    );

    fireEvent.click(screen.getByText('tenantAdmin.capabilities.skill'));
    await waitFor(() => {
      expect(mockCapabilityApi.skillHub).toHaveBeenCalledWith({
        page: 1,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: undefined,
        scopeKind: RESOURCE_SCOPE.ENTERPRISE,
      });
    });
    await screen.findByText('Skill Enterprise');
    fireEvent.click(
      screen.getByText('tenantAdmin.capabilities.takedown'),
    );
    await waitFor(() => {
      expect(mockCapabilityApi.skillHubTakedown).toHaveBeenCalledWith(21);
    });
  });

  it('shows CLI entries without a fake takedown action and loads real details', async () => {
    renderSection();
    fireEvent.click(screen.getByText('tenantAdmin.capabilities.cli'));

    await waitFor(() => {
      expect(mockCapabilityApi.cliHub).toHaveBeenCalledWith({
        page: 1,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        keyword: undefined,
        scopeKind: RESOURCE_SCOPE.ENTERPRISE,
      });
    });
    expect(await screen.findByText('CLI Enterprise')).toBeTruthy();
    expect(
      screen.getByText('tenantAdmin.capabilities.cliGovernanceHint'),
    ).toBeTruthy();
    expect(
      screen.queryByText('tenantAdmin.capabilities.takedown'),
    ).toBeNull();

    fireEvent.click(screen.getByText('tenantAdmin.action.viewDetail'));
    await waitFor(() => {
      expect(mockCapabilityApi.cliHubDetail).toHaveBeenCalledWith(31);
    });
    expect(await screen.findByText('echo hello')).toBeTruthy();
  });

  it('keeps organization contexts read-only even when write permissions exist', async () => {
    mockOrgContext = ORGANIZATION_CONTEXT;
    renderSection();

    expect(await screen.findByText('MCP Enterprise')).toBeTruthy();
    expect(
      screen.queryByText('tenantAdmin.capabilities.takedown'),
    ).toBeNull();
    expect(screen.getAllByText('resources.scope.readOnlyInherited').length).toBeGreaterThan(0);
  });

  it('shows a permission empty state when no capability read permission exists', () => {
    mockPermissions = [];
    renderSection();

    expect(
      screen.getByText('tenantAdmin.capabilities.noPermission'),
    ).toBeTruthy();
    expect(mockCapabilityApi.mcpHub).not.toHaveBeenCalled();
  });
});
