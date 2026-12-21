import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { COMPLETIONS_PAGE_SIZE } from '@/features/completions/constants';
import { PERMISSIONS } from '@/constants/permissions';
import { RESOURCE_SCOPE } from '@/constants/status';

let mockPermissions: string[] = [];
let mockOrgContext: any = {};
const mockMessage = { success: jest.fn(), error: jest.fn(), warning: jest.fn() };
const mockCompletionApi = {
  page: jest.fn(),
  detail: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
  listPrompts: jest.fn(),
  addPrompt: jest.fn(),
  activatePrompt: jest.fn(),
  listCalls: jest.fn(),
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
}));

jest.mock('@ant-design/icons', () =>
  new Proxy({}, { get: () => () => null }),
);

jest.mock('antd', () => {
  const React = require('react');
  const Button = ({
    children,
    onClick,
    disabled,
  }: {
    children?: any;
    onClick?: () => void;
    disabled?: boolean;
  }) =>
    React.createElement(
      'button',
      { type: 'button', onClick, disabled },
      children,
    );
  const Input: any = (props: any) =>
    React.createElement('input', { placeholder: props.placeholder });
  Input.Search = (props: any) =>
    React.createElement('input', { placeholder: props.placeholder });
  const Space = ({ children }: { children?: any }) =>
    React.createElement('span', null, children);
  const Tag = ({ children }: { children?: any }) =>
    React.createElement('span', null, children);
  const DatePicker = {
    RangePicker: () => React.createElement('span', { 'data-testid': 'range-picker' }),
  };
  const Spin = () => React.createElement('span', { 'data-testid': 'spin' });
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({
    message: mockMessage,
    modal: { confirm: jest.fn() },
  });
  return { App, Button, DatePicker, Input, Space, Spin, Tag };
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
jest.mock('@/hooks/useCurrentOrgContext', () => ({
  useCurrentOrgContext: () => mockOrgContext,
}));
jest.mock('@/services/agentSphere/completions', () => ({
  completionApi: mockCompletionApi,
}));
jest.mock('@/services/agentSphere/models', () => ({
  modelApi: mockModelApi,
}));
jest.mock('@/features/completions/components/CompletionFormModal', () => ({
  CompletionFormModal: () => null,
}));
jest.mock('@/features/completions/components/CompletionDetailDrawer', () => ({
  CompletionDetailDrawer: () => null,
}));

const { CompletionsSection } = require(
  '@/features/completions/CompletionsSection',
) as typeof import('@/features/completions/CompletionsSection');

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
  tenantId: 5,
  tenantName: 'Org',
  pathNames: ['Platform', 'Acme', 'Org'],
  isEnterprise: false,
  isOrganization: true,
};

const ALL_COMPLETION_PERMISSIONS = [
  PERMISSIONS.ADMIN_COMPLETIONS_READ,
  PERMISSIONS.ADMIN_COMPLETIONS_CREATE,
  PERMISSIONS.ADMIN_COMPLETIONS_UPDATE,
  PERMISSIONS.ADMIN_COMPLETIONS_DELETE,
];

const completionRecord = {
  id: 7,
  name: 'Order Completion',
  description: 'Enterprise completion',
  businessType: 'order',
  modelRouteId: 5,
  activePromptVersion: 2,
  status: 'ACTIVE',
  createdBy: 'admin',
  tenantName: 'Acme',
  createdAt: '2026-12-22T10:00:00',
};
const sharedRoute = {
  id: 5,
  providerId: 1,
  providerName: 'Acme Provider',
  modelName: 'gpt-shared',
};

function renderSection() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <CompletionsSection />
    </QueryClientProvider>,
  );
}

describe('CompletionsSection shared administration', () => {
  beforeEach(() => {
    mockPermissions = [...ALL_COMPLETION_PERMISSIONS];
    mockOrgContext = ENTERPRISE_CONTEXT;
    mockMessage.success.mockReset();
    mockMessage.error.mockReset();
    for (const fn of Object.values(mockCompletionApi)) {
      fn.mockReset();
    }
    mockModelApi.routes.mockReset();
    mockCompletionApi.page.mockResolvedValue({
      records: [completionRecord],
      total: 1,
    });
    mockModelApi.routes.mockResolvedValue([sharedRoute]);
  });

  it('loads enterprise completions and enterprise shared model routes with edit actions', async () => {
    renderSection();

    expect(await screen.findByText('Order Completion')).toBeTruthy();
    expect(mockCompletionApi.page).toHaveBeenCalledWith({
      page: 1,
      size: COMPLETIONS_PAGE_SIZE,
      keyword: undefined,
      startTime: undefined,
      endTime: undefined,
    });
    expect(mockModelApi.routes).toHaveBeenCalledWith({
      scope: RESOURCE_SCOPE.ENTERPRISE,
    });
    expect(
      screen.getByText('gpt-shared (Acme Provider)'),
    ).toBeTruthy();
    expect(screen.getByText('Acme')).toBeTruthy();
    expect(screen.getByText('resources.scope.ENTERPRISE')).toBeTruthy();
    expect(
      screen.getByText('tenantAdmin.completions.create'),
    ).toBeTruthy();
    expect(screen.getByText('tenantAdmin.action.edit')).toBeTruthy();
    expect(screen.getByText('tenantAdmin.action.delete')).toBeTruthy();
    expect(
      screen.queryByText('tenantAdmin.completions.inheritedReadOnlyHint'),
    ).toBeNull();
  });

  it('disables write actions and shows inherited read-only copy in organization contexts', async () => {
    mockOrgContext = ORGANIZATION_CONTEXT;
    renderSection();

    expect(await screen.findByText('Order Completion')).toBeTruthy();
    expect(
      screen.getByText('tenantAdmin.completions.inheritedReadOnlyHint'),
    ).toBeTruthy();
    expect(screen.getByText('tenantAdmin.shared.readOnly')).toBeTruthy();
    expect(
      screen.getByText('resources.scope.readOnlyInherited'),
    ).toBeTruthy();
    expect(
      screen.queryByText('tenantAdmin.completions.create'),
    ).toBeNull();
    expect(screen.queryByText('tenantAdmin.action.edit')).toBeNull();
    expect(screen.queryByText('tenantAdmin.action.delete')).toBeNull();
    expect(mockCompletionApi.page).toHaveBeenCalled();
    expect(mockModelApi.routes).toHaveBeenCalledWith({
      scope: RESOURCE_SCOPE.ENTERPRISE,
    });
  });

  it('shows the platform hint without querying in platform context', () => {
    mockOrgContext = {
      ...ENTERPRISE_CONTEXT,
      tenantName: 'Platform',
      pathNames: ['Platform'],
      isEnterprise: false,
      isPlatform: true,
    };
    renderSection();

    expect(
      screen.getByText('tenantAdmin.completions.platformHint'),
    ).toBeTruthy();
    expect(mockCompletionApi.page).not.toHaveBeenCalled();
  });

  it('shows a permission empty state without read permission', () => {
    mockPermissions = [];
    renderSection();

    expect(
      screen.getByText('tenantAdmin.completions.noPermission'),
    ).toBeTruthy();
    expect(mockCompletionApi.page).not.toHaveBeenCalled();
  });
});
