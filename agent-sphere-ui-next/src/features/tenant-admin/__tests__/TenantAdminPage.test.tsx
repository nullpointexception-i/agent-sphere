import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PERMISSIONS } from '@/constants/permissions';

const mockHistoryReplace = jest.fn();
let mockLocationSearch = '';
let mockPermissions: string[] = [];
let mockOrgContext: any = {};

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  useLocation: () => ({ search: mockLocationSearch }),
  history: {
    replace: (...args: unknown[]) => mockHistoryReplace(...args),
    push: jest.fn(),
  },
}));

jest.mock('@ant-design/icons', () =>
  new Proxy({}, { get: () => () => null }),
);

jest.mock('@/components/ui/PageHeader', () => ({
  PageHeader: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ permissions: mockPermissions }),
}));

jest.mock('@/hooks/useCurrentOrgContext', () => ({
  useCurrentOrgContext: () => mockOrgContext,
}));

jest.mock('@/features/tenant-admin/sections/OverviewSection', () => ({
  OverviewSection: () => <div data-testid="overview-section" />,
}));
jest.mock('@/features/tenant-admin/sections/OrganizationsSection', () => ({
  OrganizationsSection: () => <div data-testid="organizations-section" />,
}));
jest.mock('@/features/tenant-admin/sections/MembersSection', () => ({
  MembersSection: () => <div data-testid="members-section" />,
}));
jest.mock('@/features/tenant-admin/sections/RolesSection', () => ({
  RolesSection: () => <div data-testid="roles-section" />,
}));
jest.mock('@/features/tenant-admin/sections/IdentityProvidersSection', () => ({
  IdentityProvidersSection: () => <div data-testid="identity-providers-section" />,
}));
jest.mock('@/features/tenant-admin/sections/AppsSection', () => ({
  AppsSection: () => <div data-testid="apps-section" />,
}));
jest.mock('@/features/tenant-admin/sections/AuditSection', () => ({
  AuditSection: () => <div data-testid="audit-section" />,
}));
jest.mock('@/features/tenant-admin/sections/SharedResourcesSection', () => {
  const React = require('react');
  return {
    SharedResourcesSection: ({
      tab,
      onTabChange,
    }: {
      tab: string;
      onTabChange: (tab: string) => void;
    }) =>
      React.createElement(
        'div',
        { 'data-testid': 'shared-resources-section', 'data-tab': tab },
        React.createElement(
          'button',
          {
            type: 'button',
            'data-testid': 'switch-shared-tab',
            onClick: () => onTabChange('completions'),
          },
          'switch-tab',
        ),
      ),
  };
});

const { TenantAdminPage } = require(
  '@/features/tenant-admin/TenantAdminPage',
) as typeof import('@/features/tenant-admin/TenantAdminPage');

const ENTERPRISE_CONTEXT = {
  tenantId: 1,
  tenantName: 'Acme',
  pathNames: ['Platform', 'Acme'],
  isLoading: false,
  isPlatform: false,
  isEnterprise: true,
  isOrganization: false,
};

const ALL_SHARED_PERMISSIONS = [
  PERMISSIONS.MODEL_PROVIDER_READ,
  PERMISSIONS.MODEL_PROVIDER_TENANT,
  PERMISSIONS.INSTANCE_READ,
  PERMISSIONS.INSTANCE_TENANT,
  PERMISSIONS.CAPABILITY_MCP_READ,
  PERMISSIONS.CAPABILITY_SKILL_READ,
  PERMISSIONS.CAPABILITY_CLI_READ,
  PERMISSIONS.ADMIN_COMPLETIONS_READ,
];

describe('TenantAdminPage shared resources navigation', () => {
  beforeEach(() => {
    mockHistoryReplace.mockReset();
    mockLocationSearch = '';
    mockPermissions = [...ALL_SHARED_PERMISSIONS];
    mockOrgContext = ENTERPRISE_CONTEXT;
  });

  it('opens the shared resources section and tab from a deep link', () => {
    mockLocationSearch = '?section=sharedResources&tab=completions';
    render(<TenantAdminPage />);

    expect(
      screen
        .getByTestId('shared-resources-section')
        .getAttribute('data-tab'),
    ).toBe('completions');
    expect(screen.queryByTestId('overview-section')).toBeNull();
  });

  it('navigates to shared resources and synchronizes tab changes to the URL', () => {
    render(<TenantAdminPage />);

    expect(screen.getByTestId('overview-section')).toBeTruthy();
    fireEvent.click(screen.getByText('tenantAdmin.nav.sharedResources'));

    expect(mockHistoryReplace).toHaveBeenCalledWith(
      '/tenant-admin?section=sharedResources&tab=models',
    );
    expect(
      screen
        .getByTestId('shared-resources-section')
        .getAttribute('data-tab'),
    ).toBe('models');

    fireEvent.click(screen.getByTestId('switch-shared-tab'));
    expect(mockHistoryReplace).toHaveBeenLastCalledWith(
      '/tenant-admin?section=sharedResources&tab=completions',
    );
    expect(
      screen
        .getByTestId('shared-resources-section')
        .getAttribute('data-tab'),
    ).toBe('completions');
  });

  it('removes standalone capabilities and completions sections from navigation', () => {
    render(<TenantAdminPage />);

    expect(screen.queryByText('tenantAdmin.nav.capabilities')).toBeNull();
    expect(screen.queryByText('tenantAdmin.nav.completions')).toBeNull();
    expect(screen.getByText('tenantAdmin.nav.sharedResources')).toBeTruthy();
  });

  it('shows shared resources in organization contexts with read permissions', () => {
    mockOrgContext = {
      ...ENTERPRISE_CONTEXT,
      tenantName: 'Org',
      pathNames: ['Platform', 'Acme', 'Org'],
      isEnterprise: false,
      isOrganization: true,
    };
    mockPermissions = [
      PERMISSIONS.MODEL_PROVIDER_READ,
      PERMISSIONS.INSTANCE_READ,
      PERMISSIONS.CAPABILITY_MCP_READ,
      PERMISSIONS.ADMIN_COMPLETIONS_READ,
    ];
    render(<TenantAdminPage />);

    expect(screen.getByText('tenantAdmin.nav.sharedResources')).toBeTruthy();
  });

  it('hides shared resources without supporting permissions or outside enterprise and organization contexts', () => {
    mockPermissions = [PERMISSIONS.ADMIN_USER_READ];
    const { rerender } = render(<TenantAdminPage />);
    expect(screen.queryByText('tenantAdmin.nav.sharedResources')).toBeNull();

    mockPermissions = [...ALL_SHARED_PERMISSIONS];
    mockOrgContext = {
      ...ENTERPRISE_CONTEXT,
      isEnterprise: false,
      isPlatform: true,
      tenantName: 'Platform',
      pathNames: ['Platform'],
    };
    rerender(<TenantAdminPage />);
    expect(screen.queryByText('tenantAdmin.nav.sharedResources')).toBeNull();
  });

  it('waits for organization context loading before applying a shared resources deep link', async () => {
    mockLocationSearch = '?section=sharedResources&tab=instances';
    mockOrgContext = {
      ...ENTERPRISE_CONTEXT,
      isLoading: true,
      isEnterprise: false,
      isOrganization: false,
    };
    const { rerender } = render(<TenantAdminPage />);
    expect(screen.queryByTestId('shared-resources-section')).toBeNull();

    mockOrgContext = ENTERPRISE_CONTEXT;
    rerender(<TenantAdminPage />);

    await waitFor(() => {
      expect(
        screen
          .getByTestId('shared-resources-section')
          .getAttribute('data-tab'),
      ).toBe('instances');
    });
  });
});
