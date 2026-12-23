import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PAGINATION } from '@/constants/pagination';
import { PERMISSIONS } from '@/constants/permissions';
import { RESOURCE_SCOPE } from '@/constants/status';
import { INSTANCE_ROLE } from '@/features/instances/constants';

let mockPermissions: string[] = [];
let mockOrgContext: any = {};

const mockHistoryPush = jest.fn();
const mockHistoryReplace = jest.fn();
const mockInstancePage = jest.fn();
const mockModelRoutes = jest.fn();
const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  useLocation: () => ({ search: '' }),
  history: {
    push: (...args: unknown[]) => mockHistoryPush(...args),
    replace: (...args: unknown[]) => mockHistoryReplace(...args),
  },
}));
jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('antd', () => {
  const React = require('react');
  const Input: any = (props: any) =>
    React.createElement('input', {
      value: props.value,
      onChange: props.onChange,
      placeholder: props.placeholder,
    });
  Input.Search = (props: any) =>
    React.createElement('input', { placeholder: props.placeholder });
  Input.TextArea = (props: any) =>
    React.createElement('textarea', {
      rows: props.rows,
      maxLength: props.maxLength,
      value: props.value,
      onChange: props.onChange,
    });
  const Form: any = (props: any) =>
    React.createElement('form', props, props.children);
  Form.Item = (props: any) =>
    React.createElement('div', null, props.label, props.children);
  Form.useForm = () => [
    {
      resetFields: jest.fn(),
      setFieldsValue: jest.fn(),
      validateFields: jest.fn(async () => ({})),
    },
  ];
  const Modal = (props: any) =>
    props.open
      ? React.createElement(
          'div',
          { 'data-modal': 'true' },
          props.title,
          props.children,
        )
      : null;
  const Button = (props: any) =>
    React.createElement(
      'button',
      {
        type: 'button',
        onClick: props.onClick,
        disabled: props.disabled,
      },
      props.children,
    );
  const InputNumber = (props: any) =>
    React.createElement('input', { type: 'number', ...props });
  const Select = (props: any) =>
    React.createElement(
      'select',
      props,
      (props.options || []).map((option: any) =>
        React.createElement(
          'option',
          { key: String(option.value), value: option.value },
          option.label,
        ),
      ),
    );
  const Switch = (props: any) =>
    React.createElement('input', { type: 'checkbox', ...props });
  const Spin = () => React.createElement('span');
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({
    message: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
    modal: { confirm: jest.fn() },
  });
  return { App, Button, Form, Input, InputNumber, Modal, Select, Spin, Switch };
});
jest.mock('@/components/ui/DataTable', () => {
  const React = require('react');
  return {
    DataTable: ({ dataSource = [], columns = [] }: any) =>
      React.createElement(
        'div',
        { 'data-testid': 'data-table' },
        dataSource.map((record: any) =>
          React.createElement(
            'div',
            { key: record.id, 'data-row-id': record.id },
            columns.map((column: any, index: number) =>
              React.createElement(
                'span',
                { key: `${record.id}-${index}` },
                column.render
                  ? column.render(record[column.dataIndex], record)
                  : record[column.dataIndex],
              ),
            ),
          ),
        ),
      ),
  };
});
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    permissions: mockPermissions,
    user: { username: 'alice', currentTenantId: 1 },
  }),
}));
jest.mock('@/hooks/useTenantId', () => ({ useTenantId: () => 1 }));
jest.mock('@/hooks/useCurrentOrgContext', () => ({
  useCurrentOrgContext: () => mockOrgContext,
}));
jest.mock('@/services/agentSphere/instances', () => ({
  instanceApi: {
    page: (...args: unknown[]) => mockInstancePage(...args),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    setModelRoute: jest.fn(),
    capabilitiesFull: jest.fn(),
    bindCapabilities: jest.fn(),
    unbindCapability: jest.fn(),
  },
}));
jest.mock('@/services/agentSphere/models', () => ({
  modelApi: {
    routes: (...args: unknown[]) => mockModelRoutes(...args),
  },
}));
jest.mock('@/services/agentSphere/capabilities', () => ({
  capabilityApi: {
    mcpPage: jest.fn(),
    skillPage: jest.fn(),
    cliPage: jest.fn(),
    builtinList: jest.fn(),
  },
}));
jest.mock('@/services/agentSphere/devices', () => ({
  deviceApi: { catalog: jest.fn() },
}));
jest.mock('@/features/instances/components/InstanceDetailDrawer', () => ({
  InstanceDetailDrawer: () => null,
}));

const { InstancePage } =
  require('@/features/instances/InstancePage') as typeof import('@/features/instances/InstancePage');

const personalInstance = {
  id: 1,
  name: 'Personal Agent',
  description: 'Personal description',
  ownerScope: RESOURCE_SCOPE.USER,
  instanceRole: INSTANCE_ROLE.CHAT,
  modelRouteId: 10,
  status: 'ACTIVE',
};
const sharedInstance = {
  id: 2,
  name: 'Shared Agent',
  description: 'Shared description',
  ownerScope: RESOURCE_SCOPE.ENTERPRISE,
  instanceRole: INSTANCE_ROLE.CHAT,
  modelRouteId: 20,
  status: 'ACTIVE',
};

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <InstancePage />
    </QueryClientProvider>,
  );
}

describe('InstancePage resource ownership', () => {
  beforeEach(() => {
    mockPermissions = [];
    mockOrgContext = {
      tenantId: 1,
      tenantName: 'Acme',
      tenantKind: 'ENTERPRISE',
      pathNames: ['Platform', 'Acme'],
      isLoading: false,
      isPlatform: false,
      isEnterprise: true,
      isOrganization: false,
      sharedScope: RESOURCE_SCOPE.ENTERPRISE,
    };
    mockHistoryPush.mockReset();
    mockHistoryReplace.mockReset();
    mockInstancePage.mockReset();
    mockModelRoutes.mockReset();
    mockInstancePage.mockImplementation(async (params: any) =>
      params.scope === RESOURCE_SCOPE.ENTERPRISE
        ? { records: [sharedInstance], total: 1 }
        : { records: [personalInstance], total: 1 },
    );
    mockModelRoutes.mockImplementation(async (params: any) =>
      params?.scope === RESOURCE_SCOPE.ENTERPRISE
        ? [
            {
              id: 20,
              modelName: 'shared-model',
              providerName: 'Shared Provider',
            },
          ]
        : [
            {
              id: 10,
              modelName: 'personal-model',
              providerName: 'Personal Provider',
            },
          ],
    );
  });

  it('queries only personal CHAT instances and personal routes by default', async () => {
    mockPermissions = [PERMISSIONS.INSTANCE_READ, PERMISSIONS.INSTANCE_CREATE];
    renderPage();

    await screen.findByText('Personal Agent');
    expect(mockInstancePage.mock.calls[0][0]).toEqual(
      expect.objectContaining({
        page: PAGINATION.DEFAULT_PAGE,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        scope: RESOURCE_SCOPE.USER,
        instanceRole: INSTANCE_ROLE.CHAT,
      }),
    );
    expect(mockModelRoutes).toHaveBeenCalledWith(
      { scope: RESOURCE_SCOPE.USER },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(screen.queryByText('instances.view.shared')).toBeNull();
    expect(screen.queryByText('instances.manageSharedResources')).toBeNull();
  });

  it('shows an independent read-only shared view and tenant admin deep link for enterprise admins', async () => {
    mockPermissions = [
      PERMISSIONS.INSTANCE_READ,
      PERMISSIONS.INSTANCE_CREATE,
      PERMISSIONS.INSTANCE_TENANT,
    ];
    renderPage();

    await screen.findByText('Personal Agent');
    fireEvent.click(screen.getByText('instances.view.shared'));

    await screen.findByText('Shared Agent');
    await waitFor(() => {
      expect(
        mockInstancePage.mock.calls.some(
          (call) => call[0]?.scope === RESOURCE_SCOPE.ENTERPRISE,
        ),
      ).toBe(true);
    });
    expect(mockModelRoutes).toHaveBeenCalledWith(
      { scope: RESOURCE_SCOPE.ENTERPRISE },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(screen.getByText('resources.scope.ENTERPRISE')).toBeTruthy();
    expect(screen.getByText('instances.sharedReadOnly')).toBeTruthy();
    expect(screen.getByText('Acme')).toBeTruthy();

    fireEvent.click(screen.getByText('instances.manageSharedResources'));
    expect(mockHistoryPush).toHaveBeenCalledWith(
      '/tenant-admin?section=sharedResources&tab=instances',
    );
  });

  it('shows inherited read-only shared instances in organization context', async () => {
    mockPermissions = [PERMISSIONS.INSTANCE_READ];
    mockOrgContext = {
      ...mockOrgContext,
      tenantKind: 'ORGANIZATION',
      pathNames: ['Platform', 'Acme', 'Org'],
      tenantName: 'Org',
      isEnterprise: false,
      isOrganization: true,
    };
    renderPage();

    await screen.findByText('Personal Agent');
    fireEvent.click(screen.getByText('instances.view.shared'));

    await screen.findByText('Shared Agent');
    expect(screen.getByText('resources.scope.readOnlyInherited')).toBeTruthy();
    expect(screen.queryByText('instances.manageSharedResources')).toBeNull();
  });
});
