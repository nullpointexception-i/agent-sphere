import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PAGINATION } from '@/constants/pagination';
import { PERMISSIONS } from '@/constants/permissions';

const mockMcpPage = jest.fn();
const mockSkillPage = jest.fn();
const mockCliPage = jest.fn();
const mockBuiltinPage = jest.fn();

jest.mock('@umijs/max', () => ({
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ id }: { id: string }) => id,
  }),
}));
jest.mock('@ant-design/icons', () => ({
  PlusOutlined: () => null,
  ToolOutlined: () => null,
  WifiOutlined: () => null,
}));
jest.mock('antd', () => {
  const React = require('react');
  const App = Object.assign(
    ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    {
      useApp: () => ({
        message: { success: jest.fn(), error: jest.fn() },
        modal: { confirm: jest.fn() },
      }),
    },
  );
  const Button = ({
    children,
    ...rest
  }: {
    children?: React.ReactNode;
    [key: string]: unknown;
  }) => React.createElement('button', rest, children);
  const Input = (props: Record<string, unknown>) =>
    React.createElement('input', props);
  Input.Search = (props: Record<string, unknown>) =>
    React.createElement('input', { placeholder: props.placeholder });
  const Switch = () => null;
  return { App, Button, Input, Switch };
});
jest.mock('@/components/ui/DataTable', () => ({
  DataTable: ({
    dataSource,
    loading,
  }: {
    dataSource?: unknown[];
    loading?: boolean;
  }) => (
    <div
      data-testid="rows"
      data-count={dataSource?.length ?? 0}
      data-loading={loading ? 'true' : 'false'}
    />
  ),
}));
jest.mock('@/components/ui/BackendPagination', () => ({
  BackendPagination: ({ total }: { total: number }) => (
    <div data-testid="pagination" data-total={total} />
  ),
}));
jest.mock('@/features/settings/capabilities/CapabilityEditorModal', () => ({
  CapabilityEditorModal: () => null,
}));
jest.mock('@/features/settings/capabilities/CapabilityPublishModal', () => ({
  CapabilityPublishModal: () => null,
}));
jest.mock('@/features/settings/capabilities/McpToolsModal', () => ({
  McpToolsModal: () => null,
}));
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, username: 'alice', superAdmin: false },
    permissions: [
      PERMISSIONS.CAPABILITY_MCP_CREATE,
      PERMISSIONS.CAPABILITY_MCP_UPDATE,
      PERMISSIONS.CAPABILITY_MCP_DELETE,
      PERMISSIONS.CAPABILITY_SKILL_CREATE,
      PERMISSIONS.CAPABILITY_SKILL_PUBLISH,
      PERMISSIONS.CAPABILITY_CLI_CREATE,
      PERMISSIONS.CAPABILITY_CLI_PUBLISH,
    ],
  }),
}));
jest.mock('@/hooks/useCurrentOrgContext', () => ({
  useCurrentOrgContext: () => ({
    isPlatform: false,
    isEnterprise: true,
    isOrganization: false,
    isLoading: false,
    pathNames: [],
  }),
}));
jest.mock('@/hooks/useTenantId', () => ({ useTenantId: () => 1 }));
jest.mock('@/services/agentSphere/capabilities', () => ({
  capabilityApi: {
    mcpPage: (...args: unknown[]) => mockMcpPage(...args),
    skillPage: (...args: unknown[]) => mockSkillPage(...args),
    cliPage: (...args: unknown[]) => mockCliPage(...args),
    builtinPage: (...args: unknown[]) => mockBuiltinPage(...args),
  },
}));

const { CapabilitiesSettings } = require(
  '@/features/settings/CapabilitiesSettings',
) as typeof import('@/features/settings/CapabilitiesSettings');

function renderSettings() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CapabilitiesSettings />
    </QueryClientProvider>,
  );
}

describe('CapabilitiesSettings personal lists', () => {
  beforeEach(() => {
    mockMcpPage.mockReset();
    mockSkillPage.mockReset();
    mockCliPage.mockReset();
    mockBuiltinPage.mockReset();
    mockMcpPage.mockResolvedValue({
      records: [{ id: 1, name: 'MCP One' }],
      total: 1,
    });
    mockSkillPage.mockResolvedValue({ records: [], total: 0 });
    mockCliPage.mockResolvedValue({ records: [], total: 0 });
    mockBuiltinPage.mockResolvedValue({ records: [], total: 0 });
  });

  it('requests only personal capability pages with backend pagination params', async () => {
    renderSettings();

    await waitFor(() => expect(mockMcpPage).toHaveBeenCalled());
    expect(mockMcpPage).toHaveBeenCalledWith({
      page: PAGINATION.DEFAULT_PAGE,
      size: PAGINATION.SETTINGS_LIST_PAGE_SIZE,
      keyword: undefined,
    });
    expect(mockMcpPage.mock.calls[0][0]).not.toHaveProperty('scope');
    expect(screen.getByText('capabilities.personalScopeHint')).toBeTruthy();
    expect(screen.getByText('common.create')).toBeTruthy();
    await waitFor(() => {
      expect(
        screen.getByTestId('rows').getAttribute('data-count'),
      ).toBe('1');
    });

    fireEvent.click(screen.getByText('capabilities.skill'));
    await waitFor(() => expect(mockSkillPage).toHaveBeenCalled());
    expect(mockSkillPage).toHaveBeenCalledWith({
      page: PAGINATION.DEFAULT_PAGE,
      size: PAGINATION.SETTINGS_LIST_PAGE_SIZE,
      keyword: undefined,
    });
    expect(mockSkillPage.mock.calls[0][0]).not.toHaveProperty('scope');

    fireEvent.click(screen.getByText('capabilities.cli'));
    await waitFor(() => expect(mockCliPage).toHaveBeenCalled());
    expect(mockCliPage).toHaveBeenCalledWith({
      page: PAGINATION.DEFAULT_PAGE,
      size: PAGINATION.SETTINGS_LIST_PAGE_SIZE,
      keyword: undefined,
    });
    expect(mockCliPage.mock.calls[0][0]).not.toHaveProperty('scope');
  });

  it('keeps the Builtin tab read-only with backend pagination', async () => {
    renderSettings();
    await waitFor(() => expect(mockMcpPage).toHaveBeenCalled());

    fireEvent.click(screen.getByText('capabilities.builtin'));
    await waitFor(() => expect(mockBuiltinPage).toHaveBeenCalledWith({
      page: PAGINATION.DEFAULT_PAGE,
      size: PAGINATION.SETTINGS_LIST_PAGE_SIZE,
    }));
    expect(screen.getByText('capabilities.builtinReadOnly')).toBeTruthy();
    expect(screen.queryByText('common.create')).toBeNull();
    expect(screen.queryByText('capabilities.personalScopeHint')).toBeNull();
  });
});
