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
import { RESOURCE_SCOPE } from '@/constants/status';

let mockPermissions: string[] = [];
let mockOrgContext: any = {};
let mockEditorValues: Record<string, any> = {};
const mockMessage = {
  success: jest.fn(),
  error: jest.fn(),
  warning: jest.fn(),
};
const mockConfirm = jest.fn();
const mockInstanceApi = {
  page: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  setModelRoute: jest.fn(),
  capabilitiesFull: jest.fn(),
  bindCapabilities: jest.fn(),
  unbindCapability: jest.fn(),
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
  const Input: any = (props: any) =>
    React.createElement('input', { placeholder: props.placeholder });
  Input.Search = (props: any) =>
    React.createElement('input', { placeholder: props.placeholder });
  const Spin = () => React.createElement('span', { 'data-testid': 'spin' });
  const App: any = ({ children }: any) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({
    message: mockMessage,
    modal: { confirm: mockConfirm },
  });
  return { App, Button, Input, Spin };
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
jest.mock('@/services/agentSphere/instances', () => ({
  instanceApi: mockInstanceApi,
}));
jest.mock('@/services/agentSphere/models', () => ({
  modelApi: mockModelApi,
}));

jest.mock(
  '@/features/tenant-admin/shared/components/SharedInstanceEditorModal',
  () => {
    const React = require('react');
    return {
      SharedInstanceEditorModal: ({
        open,
        editing,
        onCancel,
        onSubmit,
      }: {
        open: boolean;
        editing: any;
        onCancel: () => void;
        onSubmit: (values: Record<string, any>) => void;
      }) =>
        open
          ? React.createElement(
              'div',
              {
                'data-testid': 'shared-instance-editor',
                'data-editing': editing?.id ?? '',
              },
              React.createElement(
                'button',
                { type: 'button', onClick: onCancel },
                'cancel-editor',
              ),
              React.createElement(
                'button',
                {
                  type: 'button',
                  'data-testid': 'editor-submit',
                  onClick: () => onSubmit(mockEditorValues),
                },
                'submit-editor',
              ),
            )
          : null,
    };
  },
);

jest.mock('@/features/instances/components/InstanceBindingModal', () => {
  const React = require('react');
  return {
    InstanceBindingModal: ({
      target,
      canBind,
      canUnbind,
    }: {
      target: any;
      canBind: boolean;
      canUnbind: boolean;
    }) =>
      React.createElement('div', {
        'data-testid': 'binding-modal',
        'data-target': String(target?.id),
        'data-bind': String(canBind),
        'data-unbind': String(canUnbind),
      }),
  };
});

jest.mock('@/features/instances/components/InstanceDetailDrawer', () => ({
  InstanceDetailDrawer: () => null,
}));

const { SharedInstancesTab } =
  require('@/features/tenant-admin/shared/components/SharedInstancesTab') as typeof import('@/features/tenant-admin/shared/components/SharedInstancesTab');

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

const ALL_INSTANCE_PERMISSIONS = [
  PERMISSIONS.INSTANCE_READ,
  PERMISSIONS.INSTANCE_TENANT,
  PERMISSIONS.INSTANCE_CREATE,
  PERMISSIONS.INSTANCE_UPDATE,
  PERMISSIONS.INSTANCE_DELETE,
  PERMISSIONS.INSTANCE_BIND_MODEL,
  PERMISSIONS.INSTANCE_CAPABILITY_BIND,
  PERMISSIONS.INSTANCE_CAPABILITY_UNBIND,
];

const sharedInstance = {
  id: 2,
  name: 'Shared A',
  description: 'Shared description',
  ownerScope: RESOURCE_SCOPE.ENTERPRISE,
  instanceRole: 'GROUP_ROUTER',
  modelRouteId: 22,
  status: 'ENABLED',
  businessType: 'shared_type',
};
const sharedRoute = {
  id: 22,
  providerId: 1,
  providerName: 'Shared Provider',
  modelName: 'shared-model',
};

function renderTab() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <SharedInstancesTab />
    </QueryClientProvider>,
  );
}

describe('SharedInstancesTab enterprise shared instance management', () => {
  beforeEach(() => {
    mockPermissions = [...ALL_INSTANCE_PERMISSIONS];
    mockOrgContext = ENTERPRISE_CONTEXT;
    mockEditorValues = {};
    mockMessage.success.mockReset();
    mockMessage.error.mockReset();
    mockConfirm.mockReset();
    for (const fn of Object.values(mockInstanceApi)) {
      fn.mockReset();
    }
    for (const fn of Object.values(mockModelApi)) {
      fn.mockReset();
    }
    mockInstanceApi.page.mockResolvedValue({
      records: [sharedInstance],
      total: 1,
    });
    mockInstanceApi.create.mockResolvedValue({ id: 3 });
    mockInstanceApi.update.mockResolvedValue({ id: 2 });
    mockInstanceApi.setModelRoute.mockResolvedValue({ id: 2 });
    mockInstanceApi.delete.mockResolvedValue(undefined);
    mockModelApi.routes.mockResolvedValue([sharedRoute]);
  });

  it('queries enterprise shared instances and routes with backend pagination', async () => {
    renderTab();

    expect(await screen.findByText('Shared A')).toBeTruthy();
    expect(mockInstanceApi.page).toHaveBeenCalledWith(
      {
        page: PAGINATION.DEFAULT_PAGE,
        size: PAGINATION.COMPACT_PAGE_SIZE,
        scope: RESOURCE_SCOPE.ENTERPRISE,
        keyword: undefined,
      },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(mockModelApi.routes).toHaveBeenCalledWith(
      { scope: RESOURCE_SCOPE.ENTERPRISE },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(screen.getByText('instances.role.GROUP_ROUTER')).toBeTruthy();
    expect(
      screen.getByText('tenantAdmin.shared.instances.builtin'),
    ).toBeTruthy();
    expect(
      screen.getByText('tenantAdmin.shared.instances.builtinHint'),
    ).toBeTruthy();
    expect(screen.getByText('shared-model')).toBeTruthy();
    expect(screen.getByText('Shared Provider')).toBeTruthy();
    expect(screen.getByText('resources.scope.ENTERPRISE')).toBeTruthy();
    expect(
      screen.getByText('tenantAdmin.shared.instances.create'),
    ).toBeTruthy();
    expect(screen.queryByText('common.delete')).toBeNull();
  });

  it('creates a shared instance with fixed ENTERPRISE scope and selected role', async () => {
    renderTab();
    await screen.findByText('Shared A');

    mockEditorValues = {
      name: '  New Shared  ',
      description: 'New description',
      instanceRole: 'GROUP_ROUTER',
      modelRouteId: 22,
      maxLoopCount: 5,
      completionProtocol: 'STRICT_FINISH',
      allowConsoleSession: true,
      allowWidgetSession: false,
    };
    fireEvent.click(screen.getByText('tenantAdmin.shared.instances.create'));
    expect(screen.getByTestId('shared-instance-editor')).toBeTruthy();
    fireEvent.click(screen.getByTestId('editor-submit'));

    await waitFor(() => {
      expect(mockInstanceApi.create).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'New Shared',
          description: 'New description',
          instanceRole: 'GROUP_ROUTER',
          modelRouteId: 22,
          maxLoopCount: 5,
        }),
        RESOURCE_SCOPE.ENTERPRISE,
      );
    });
    expect(mockMessage.success).toHaveBeenCalledWith('settings.created');
  });

  it('updates a shared instance and rebinds its model route when changed', async () => {
    renderTab();
    await screen.findByText('Shared A');

    mockEditorValues = {
      name: 'Shared A',
      description: 'Updated description',
      instanceRole: 'GROUP_ROUTER',
      modelRouteId: 99,
    };
    fireEvent.click(screen.getByText('common.edit'));
    expect(
      screen.getByTestId('shared-instance-editor').getAttribute('data-editing'),
    ).toBe('2');
    fireEvent.click(screen.getByTestId('editor-submit'));

    await waitFor(() => {
      expect(mockInstanceApi.update).toHaveBeenCalledWith(
        2,
        expect.objectContaining({
          name: 'Shared A',
          description: 'Updated description',
          instanceRole: 'GROUP_ROUTER',
        }),
      );
    });
    await waitFor(() => {
      expect(mockInstanceApi.setModelRoute).toHaveBeenCalledWith(2, 99);
    });
    expect(mockMessage.success).toHaveBeenCalledWith('settings.updated');
  });

  it('deletes a shared instance after confirmation and opens capability bindings', async () => {
    mockInstanceApi.page.mockResolvedValue({
      records: [
        {
          ...sharedInstance,
          instanceRole: 'CHAT',
          name: 'Shared Chat A',
        },
      ],
      total: 1,
    });
    mockConfirm.mockImplementation((config: { onOk?: () => void }) => {
      void config.onOk?.();
    });
    renderTab();
    await screen.findByText('Shared Chat A');

    fireEvent.click(screen.getByText('common.delete'));
    expect(mockConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'tenantAdmin.shared.instances.deleteTitle',
        okButtonProps: { danger: true },
      }),
    );
    await waitFor(() => {
      expect(mockInstanceApi.delete).toHaveBeenCalledWith(2);
    });

    fireEvent.click(screen.getByText('instances.capabilities'));
    const bindingModal = screen.getByTestId('binding-modal');
    expect(bindingModal.getAttribute('data-target')).toBe('2');
    expect(bindingModal.getAttribute('data-bind')).toBe('true');
    expect(bindingModal.getAttribute('data-unbind')).toBe('true');
  });

  it('hides deletion for built-in shared instances', async () => {
    mockInstanceApi.page.mockResolvedValue({
      records: [
        sharedInstance,
        {
          ...sharedInstance,
          id: 4,
          name: 'Project Router',
          instanceRole: 'PROJECT_ROUTER',
        },
      ],
      total: 2,
    });
    renderTab();
    await screen.findByText('Shared A');

    const groupRow = document.querySelector('[data-row-id="2"]') as HTMLElement;
    const projectRow = document.querySelector(
      '[data-row-id="4"]',
    ) as HTMLElement;
    expect(within(groupRow).queryByText('common.delete')).toBeNull();
    expect(within(projectRow).queryByText('common.delete')).toBeNull();
    expect(within(groupRow).getByText('common.edit')).toBeTruthy();
    expect(within(projectRow).getByText('common.edit')).toBeTruthy();
  });

  it('renders organization-context shared instances read-only without mutation actions', async () => {
    mockOrgContext = ORGANIZATION_CONTEXT;
    renderTab();

    expect(await screen.findByText('Shared A')).toBeTruthy();
    expect(screen.getByText('resources.scope.ENTERPRISE')).toBeTruthy();
    expect(
      screen.getAllByText('resources.scope.readOnlyInherited').length,
    ).toBeGreaterThan(0);
    expect(
      screen.queryByText('tenantAdmin.shared.instances.create'),
    ).toBeNull();
    expect(screen.queryByText('common.edit')).toBeNull();
    expect(screen.queryByText('common.delete')).toBeNull();
    expect(screen.queryByText('instances.capabilities')).toBeNull();
    expect(mockInstanceApi.page).toHaveBeenCalledWith(
      expect.objectContaining({ scope: RESOURCE_SCOPE.ENTERPRISE }),
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  it('shows a permission empty state when shared instances cannot be viewed', () => {
    mockPermissions = [];
    renderTab();

    expect(screen.getByText('tenantAdmin.shared.noPermission')).toBeTruthy();
    expect(mockInstanceApi.page).not.toHaveBeenCalled();
  });
});
