import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockHistory = {
  push: jest.fn(),
  replace: jest.fn(),
  location: { pathname: '/chat', search: '' },
};
const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockMessage = { success: jest.fn(), error: jest.fn() };
const mockConfirm = jest.fn();
const mockModelApi = {
  providerPage: jest.fn(),
  providers: jest.fn(),
  routes: jest.fn(),
  apiKeys: jest.fn(),
  companies: jest.fn(),
  createProvider: jest.fn(),
  updateProvider: jest.fn(),
  deleteProvider: jest.fn(),
  createRoute: jest.fn(),
  updateRoute: jest.fn(),
  deleteRoute: jest.fn(),
  setDefaultRoute: jest.fn(),
  createApiKey: jest.fn(),
  deleteApiKey: jest.fn(),
  setActiveKey: jest.fn(),
};
let mockPermissions: string[] = [];
let mockTenantId = 1;
let mockOrgContext = {
  tenantId: 1,
  tenantName: 'Enterprise A',
  tenantKind: 'ENTERPRISE',
  pathNames: ['Enterprise A'],
  isLoading: false,
  isPlatform: false,
  isEnterprise: true,
  isOrganization: false,
  sharedScope: 'ENTERPRISE',
};
let mockFormValues: Record<string, unknown> = {};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  history: mockHistory,
}));
jest.mock('@ant-design/icons', () => {
  const Icon = () => null;
  return {
    LeftOutlined: Icon,
    PlusOutlined: Icon,
    RightOutlined: Icon,
  };
});
jest.mock('antd', () => {
  const React = require('react');
  const Button = ({
    children,
    onClick,
    disabled,
    ...rest
  }: {
    children?: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
    [key: string]: unknown;
  }) => {
    const { type, size, icon, danger, htmlType, ...safe } = rest;
    void type;
    void size;
    void icon;
    void danger;
    void htmlType;
    return React.createElement(
      'button',
      { type: 'button', disabled, onClick, ...safe },
      children,
    );
  };
  const Input: any = (props: any) => {
    const { size, allowClear, maxLength, ...rest } = props;
    void size;
    void allowClear;
    return React.createElement('input', { maxLength, ...rest });
  };
  Input.Search = (props: any) => {
    const { size, allowClear, onSearch, ...rest } = props;
    void size;
    void allowClear;
    void onSearch;
    return React.createElement('input', rest);
  };
  Input.Password = (props: any) => {
    const { maxLength, ...rest } = props;
    return React.createElement('input', {
      type: 'password',
      maxLength,
      ...rest,
    });
  };
  Input.TextArea = (props: any) => {
    const { rows, maxLength, ...rest } = props;
    return React.createElement('textarea', { rows, maxLength, ...rest });
  };
  const InputNumber: any = (props: any) => {
    const { min, max, step, className, ...rest } = props;
    void min;
    void max;
    void step;
    return React.createElement('input', {
      type: 'number',
      className,
      ...rest,
    });
  };
  const Select: any = (props: any) => {
    const { options, showSearch, optionFilterProp, allowClear, mode, ...rest } =
      props;
    void showSearch;
    void optionFilterProp;
    void allowClear;
    void mode;
    return React.createElement(
      'select',
      rest,
      ((options as Array<{ value: unknown; label?: unknown }>) || []).map(
        (option) =>
          React.createElement(
            'option',
            { key: String(option.value), value: option.value },
            String(option.label ?? option.value),
          ),
      ),
    );
  };
  const Switch: any = (props: any) => {
    const { checked, ...rest } = props;
    void rest;
    return React.createElement('input', { type: 'checkbox', checked });
  };
  const Form: any = ({ children, onFinish, ...rest }: any) => {
    const { form, layout, disabled, ...safe } = rest;
    void form;
    void layout;
    void disabled;
    return React.createElement(
      'form',
      {
        ...safe,
        onSubmit: (event: { preventDefault: () => void }) => {
          event.preventDefault();
          onFinish?.();
        },
      },
      children,
    );
  };
  Form.useForm = () =>
    React.useMemo(
      () => [
        {
          validateFields: jest.fn(async () => mockFormValues),
          resetFields: jest.fn(),
          setFieldsValue: jest.fn(),
          getFieldValue: jest.fn((field: string) => mockFormValues[field]),
        },
      ],
      [],
    );
  Form.Item = ({ children, label, name }: any) => {
    const content =
      typeof children === 'function'
        ? children({
            getFieldValue: (field: string) => mockFormValues[field],
          })
        : children;
    return React.createElement(
      'div',
      { 'data-field': name },
      label ? React.createElement('span', null, label) : null,
      content,
    );
  };
  const Table = ({
    dataSource,
    columns,
    locale,
  }: {
    dataSource?: Array<Record<string, unknown>>;
    columns?: Array<Record<string, any>>;
    locale?: { emptyText?: ReactNode };
  }) => {
    const rows = dataSource || [];
    if (!rows.length) {
      return React.createElement('div', null, locale?.emptyText);
    }
    return React.createElement(
      'table',
      null,
      React.createElement(
        'tbody',
        null,
        rows.map((record, rowIndex) =>
          React.createElement(
            'tr',
            { key: String(record.id ?? rowIndex) },
            (columns || []).map((column, columnIndex) => {
              const value = column.dataIndex
                ? record[column.dataIndex as string]
                : undefined;
              const content = column.render
                ? column.render(value, record, rowIndex)
                : (value as ReactNode);
              return React.createElement(
                'td',
                { key: String(column.key ?? columnIndex) },
                content,
              );
            }),
          ),
        ),
      ),
    );
  };
  const Modal = ({
    open,
    title,
    children,
    onOk,
    onCancel,
    footer,
  }: {
    open?: boolean;
    title?: ReactNode;
    children?: ReactNode;
    onOk?: () => void;
    onCancel?: () => void;
    footer?: ReactNode;
  }) => {
    if (!open) return null;
    return React.createElement(
      'div',
      { role: 'dialog' },
      React.createElement('div', null, title),
      children,
      footer === null
        ? null
        : React.createElement(
            'div',
            null,
            React.createElement(
              'button',
              { type: 'button', 'data-testid': 'modal-ok', onClick: onOk },
              'ok',
            ),
            React.createElement(
              'button',
              { type: 'button', onClick: onCancel },
              'cancel',
            ),
          ),
    );
  };
  const App: any = ({ children }: { children?: ReactNode }) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({
    message: mockMessage,
    modal: { confirm: mockConfirm },
  });
  return {
    App,
    Button,
    Form,
    Input,
    InputNumber,
    Modal,
    Select,
    Switch,
    Table,
  };
});
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      username: 'tester',
      currentTenantId: mockTenantId,
    },
    permissions: mockPermissions,
  }),
}));
jest.mock('@/hooks/useCurrentOrgContext', () => ({
  useCurrentOrgContext: () => mockOrgContext,
  isInheritedResourceScope: (
    scope: string | null | undefined,
    context: { isOrganization?: boolean },
  ) =>
    context.isOrganization === true &&
    String(scope || '').toUpperCase() === 'ENTERPRISE',
}));
jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => mockTenantId,
}));
jest.mock('@/services/agentSphere/models', () => ({
  modelApi: mockModelApi,
}));

const {
  ModelsSettings,
} = require('@/features/settings/ModelsSettings') as typeof import('@/features/settings/ModelsSettings');
const {
  ProviderFormModal,
} = require('@/features/settings/models/components/ProviderFormModal') as typeof import('@/features/settings/models/components/ProviderFormModal');
const {
  RouteFormModal,
} = require('@/features/settings/models/components/RouteFormModal') as typeof import('@/features/settings/models/components/RouteFormModal');
const { PERMISSIONS } = require('@/constants/permissions') as typeof import('@/constants/permissions');
const {
  REASONING_SETTING,
  RESOURCE_SCOPE,
} = require('@/constants/status') as typeof import('@/constants/status');
const { ROUTES } = require('@/constants/routes') as typeof import('@/constants/routes');
const {
  MODELS_PROVIDER_PAGE_SIZE,
  MODELS_VIEW,
} = require('@/features/settings/models/models.constants') as typeof import('@/features/settings/models/models.constants');

const ALL_MODEL_PERMISSIONS = [
  PERMISSIONS.MODEL_PROVIDER_READ,
  PERMISSIONS.MODEL_PROVIDER_CREATE,
  PERMISSIONS.MODEL_PROVIDER_UPDATE,
  PERMISSIONS.MODEL_PROVIDER_DELETE,
  PERMISSIONS.MODEL_PROVIDER_TENANT,
  PERMISSIONS.MODEL_ROUTE_CREATE,
  PERMISSIONS.MODEL_ROUTE_UPDATE,
  PERMISSIONS.MODEL_ROUTE_DELETE,
  PERMISSIONS.MODEL_API_KEY_CREATE,
  PERMISSIONS.MODEL_API_KEY_UPDATE,
  PERMISSIONS.MODEL_API_KEY_DELETE,
  PERMISSIONS.MODEL_API_KEY_SET_ACTIVE,
];

const PERSONAL_PERMISSIONS = ALL_MODEL_PERMISSIONS.filter(
  (item) => item !== PERMISSIONS.MODEL_PROVIDER_TENANT,
);

const personalProvider = {
  id: 1,
  name: 'Personal Provider',
  baseUrl: 'https://personal.example.com/v1',
  status: 'ACTIVE',
  ownerScope: RESOURCE_SCOPE.USER,
  apiKeyId: null,
};
const sharedProvider = {
  id: 2,
  name: 'Shared Provider',
  baseUrl: 'https://shared.example.com/v1',
  status: 'ACTIVE',
  ownerScope: RESOURCE_SCOPE.ENTERPRISE,
};
const personalRoute = {
  id: 11,
  providerId: 1,
  providerName: 'Personal Provider',
  modelName: 'personal-model',
  status: 'ACTIVE',
  isDefault: true,
  maxInputTokens: 128000,
  maxOutputTokens: 8192,
};
const sharedRoute = {
  id: 22,
  providerId: 2,
  providerName: 'Shared Provider',
  modelName: 'shared-model',
  status: 'ACTIVE',
  isDefault: true,
  maxInputTokens: 128000,
  maxOutputTokens: 8192,
};

function renderWithQuery(content: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>{content}</QueryClientProvider>,
    ),
  };
}

function cachedQueryKeys(queryClient: QueryClient) {
  return queryClient
    .getQueryCache()
    .getAll()
    .map((query) => query.queryKey);
}

describe('ModelsSettings', () => {
  beforeEach(() => {
    mockPermissions = [...ALL_MODEL_PERMISSIONS];
    mockTenantId = 1;
    mockOrgContext = {
      tenantId: 1,
      tenantName: 'Enterprise A',
      tenantKind: 'ENTERPRISE',
      pathNames: ['Enterprise A'],
      isLoading: false,
      isPlatform: false,
      isEnterprise: true,
      isOrganization: false,
      sharedScope: RESOURCE_SCOPE.ENTERPRISE,
    };
    mockFormValues = {};
    mockHistory.push.mockReset();
    mockMessage.success.mockReset();
    mockMessage.error.mockReset();
    mockConfirm.mockReset();
    for (const fn of Object.values(mockModelApi)) {
      fn.mockReset();
    }
    mockModelApi.providerPage.mockImplementation(
      async (params: { scope?: string }) =>
        params.scope === RESOURCE_SCOPE.USER
          ? { records: [personalProvider], total: 1 }
          : { records: [sharedProvider], total: 1 },
    );
    mockModelApi.companies.mockResolvedValue([]);
    mockModelApi.providers.mockImplementation(
      async (_keyword?: string, options?: { scope?: string }) =>
        options?.scope === RESOURCE_SCOPE.USER
          ? [personalProvider]
          : [sharedProvider],
    );
    mockModelApi.routes.mockImplementation(
      async (params: { scope?: string }) =>
        params?.scope === RESOURCE_SCOPE.USER
          ? [personalRoute]
          : [sharedRoute],
    );
    mockModelApi.apiKeys.mockResolvedValue([
      {
        id: 101,
        providerId: 1,
        alias: 'primary',
        keyValue: 'sk-secret-value',
        status: 'ACTIVE',
        ownerScope: RESOURCE_SCOPE.USER,
      },
    ]);
  });

  it('renders personal models only and requests personal scope for providers, options, and routes', async () => {
    const { queryClient } = renderWithQuery(<ModelsSettings />);

    await waitFor(() => {
      expect(screen.getAllByText('Personal Provider').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('personal-model')).toBeTruthy();
    expect(screen.queryByText('Shared Provider')).toBeNull();

    expect(mockModelApi.providerPage).toHaveBeenCalledWith(
      {
        page: 1,
        size: MODELS_PROVIDER_PAGE_SIZE,
        scope: RESOURCE_SCOPE.USER,
        keyword: undefined,
      },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(mockModelApi.routes).toHaveBeenCalledWith(
      { scope: RESOURCE_SCOPE.USER },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(mockModelApi.providers).toHaveBeenCalledWith(
      undefined,
      expect.objectContaining({ scope: RESOURCE_SCOPE.USER }),
    );

    const keys = cachedQueryKeys(queryClient);
    expect(keys).toContainEqual([
      'tenant',
      1,
      'settings-providers',
      RESOURCE_SCOPE.USER,
      1,
      '',
    ]);
    expect(keys).toContainEqual([
      'tenant',
      1,
      'settings-provider-options',
    ]);
    expect(keys).toContainEqual(['tenant', 1, 'settings-routes']);

    expect(screen.queryByText('models.scope.USER')).toBeNull();
    expect(screen.queryByText('models.scope.ENTERPRISE')).toBeNull();
    expect(screen.queryByText('models.scope.ORGANIZATION')).toBeNull();
    expect(screen.queryByText('models.scope.TENANT')).toBeNull();
    expect(screen.queryByText('models.scope.PLATFORM')).toBeNull();
  });

  it('shows the shared resources management link with permission and opens personal API keys only', async () => {
    renderWithQuery(<ModelsSettings />);

    await waitFor(() => {
      expect(screen.getAllByText('Personal Provider').length).toBeGreaterThan(0);
    });

    fireEvent.click(screen.getByText('settingsModels.sharedManageLink'));
    expect(mockHistory.push).toHaveBeenCalledWith(
      `${ROUTES.TENANT_ADMIN}?section=sharedResources&tab=models`,
    );

    fireEvent.click(screen.getByText('settings.apiKeys'));
    await waitFor(() => {
      expect(mockModelApi.apiKeys).toHaveBeenCalledWith(
        1,
        undefined,
        expect.objectContaining({ signal: expect.anything() }),
      );
    });
    await waitFor(() => {
      expect(screen.getByText('primary')).toBeTruthy();
    });
    expect(screen.queryByText('sk-secret-value')).toBeNull();
  });

  it('renders enterprise shared models as a separate read-only tab with inherited badge', async () => {
    mockOrgContext = {
      ...mockOrgContext,
      tenantKind: 'ORGANIZATION',
      isEnterprise: false,
      isOrganization: true,
      sharedScope: RESOURCE_SCOPE.ORGANIZATION,
    };
    const { queryClient } = renderWithQuery(<ModelsSettings />);

    await waitFor(() => {
      expect(screen.getAllByText('Personal Provider').length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByText('settingsModels.tabs.shared'));

    await waitFor(() => {
      expect(screen.getAllByText('Shared Provider').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('Personal Provider')).toBeNull();
    expect(screen.getByText('settingsModels.sharedInheritedHint')).toBeTruthy();
    expect(
      screen.getAllByText('resources.scope.readOnlyInherited').length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText('resources.scope.ENTERPRISE').length).toBeGreaterThan(
      0,
    );
    expect(screen.queryByText('common.create')).toBeNull();
    expect(screen.queryByText('common.edit')).toBeNull();
    expect(screen.queryByText('common.delete')).toBeNull();
    expect(screen.queryByText('settings.apiKeys')).toBeNull();

    expect(mockModelApi.providerPage).toHaveBeenCalledWith(
      {
        page: 1,
        size: MODELS_PROVIDER_PAGE_SIZE,
        scope: RESOURCE_SCOPE.ENTERPRISE,
        keyword: undefined,
      },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(mockModelApi.routes).toHaveBeenCalledWith(
      { scope: RESOURCE_SCOPE.ENTERPRISE },
      expect.objectContaining({ signal: expect.anything() }),
    );
    expect(
      mockModelApi.providers.mock.calls.some(
        (call) => call[1]?.scope === RESOURCE_SCOPE.ENTERPRISE,
      ),
    ).toBe(false);

    const keys = cachedQueryKeys(queryClient);
    expect(keys).toContainEqual([
      'tenant',
      1,
      'shared-providers',
      RESOURCE_SCOPE.ENTERPRISE,
      1,
      '',
    ]);
    expect(keys).toContainEqual([
      'tenant',
      1,
      'shared-routes',
      RESOURCE_SCOPE.ENTERPRISE,
      '',
    ]);
  });

  it('hides the shared management link without model:provider:tenant permission and hides shared tab in platform context', async () => {
    mockPermissions = [...PERSONAL_PERMISSIONS];
    mockOrgContext = {
      ...mockOrgContext,
      tenantKind: 'PLATFORM',
      isEnterprise: false,
      isOrganization: false,
      isPlatform: true,
      sharedScope: RESOURCE_SCOPE.PLATFORM,
    };
    renderWithQuery(<ModelsSettings />);

    await waitFor(() => {
      expect(screen.getAllByText('Personal Provider').length).toBeGreaterThan(0);
    });
    expect(screen.queryByText('settingsModels.sharedManageLink')).toBeNull();
    expect(screen.queryByText('settingsModels.tabs.shared')).toBeNull();
  });

  it('creates a personal provider with fixed ownerScope=USER', async () => {
    mockFormValues = {
      name: 'New Provider',
      baseUrl: 'https://new.example.com/v1',
      config: '{}',
    };
    mockModelApi.createProvider.mockResolvedValue({ id: 5 });
    const onSuccess = jest.fn();
    renderWithQuery(
      <ProviderFormModal
        open
        mode={MODELS_VIEW.PERSONAL}
        scope={RESOURCE_SCOPE.USER}
        onCancel={jest.fn()}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.click(screen.getByTestId('modal-ok'));
    await waitFor(() => {
      expect(mockModelApi.createProvider).toHaveBeenCalledWith(
        {
          name: 'New Provider',
          baseUrl: 'https://new.example.com/v1',
          config: '{}',
          ownerScope: RESOURCE_SCOPE.USER,
        },
        RESOURCE_SCOPE.USER,
      );
    });
    expect(onSuccess).toHaveBeenCalled();
  });

  it('creates a route with personal provider options and normalized payload', async () => {
    mockFormValues = {
      providerId: 1,
      modelName: 'personal-model',
      weight: 100,
      fallbackIds: [],
      maxInputTokens: 128,
      maxOutputTokens: 8,
      supportsAttachment: true,
      completionProtocol: 'STRICT_FINISH',
      reasoningSetting: REASONING_SETTING.INHERIT,
      reasoningLevels: [],
      isDefault: false,
    };
    mockModelApi.createRoute.mockResolvedValue({ id: 9 });
    const onSuccess = jest.fn();
    renderWithQuery(
      <RouteFormModal
        open
        mode={MODELS_VIEW.PERSONAL}
        scope={RESOURCE_SCOPE.USER}
        providerOptions={[{ value: 1, label: 'Personal Provider' }]}
        routeOptions={[]}
        onCancel={jest.fn()}
        onSuccess={onSuccess}
      />,
    );

    fireEvent.click(screen.getByTestId('modal-ok'));
    await waitFor(() => {
      expect(mockModelApi.createRoute).toHaveBeenCalledWith({
        providerId: 1,
        modelName: 'personal-model',
        weight: 100,
        fallbackIds: undefined,
        maxInputTokens: 128000,
        maxOutputTokens: 8000,
        supportsAttachment: true,
        completionProtocol: 'STRICT_FINISH',
        reasoningSupported: null,
        reasoningMode: undefined,
        reasoningLevels: undefined,
        reasoningAnswerReserveRatio: undefined,
        isDefault: false,
      });
    });
    expect(onSuccess).toHaveBeenCalled();
  });

  it('lists backend companies and submits the selected one on edit', async () => {
    mockModelApi.companies.mockResolvedValue([
      { value: 'company-a', nameEn: 'Company A', nameCn: 'Local A' },
      { value: 'company-b', nameEn: 'Company B', nameCn: 'Company B' },
    ]);
    mockFormValues = {
      providerId: 1,
      modelName: 'personal-model',
      company: 'company-b',
      maxInputTokens: 128,
      maxOutputTokens: 8,
    };
    mockModelApi.updateRoute.mockResolvedValue({ id: 9 });
    renderWithQuery(
      <RouteFormModal
        open
        route={{ id: 9, providerId: 1, modelName: 'personal-model' }}
        mode={MODELS_VIEW.PERSONAL}
        scope={RESOURCE_SCOPE.USER}
        providerOptions={[{ value: 1, label: 'Personal Provider' }]}
        routeOptions={[]}
        onCancel={jest.fn()}
        onSuccess={jest.fn()}
      />,
    );

    expect(await screen.findByText('Company A (Local A)')).toBeTruthy();
    expect(screen.getByText('Company B')).toBeTruthy();

    fireEvent.click(screen.getByTestId('modal-ok'));
    await waitFor(() => {
      expect(mockModelApi.updateRoute).toHaveBeenCalledWith(
        9,
        expect.objectContaining({ company: 'company-b' }),
      );
    });
  });
});
