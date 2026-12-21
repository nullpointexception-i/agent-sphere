import { fireEvent, render, screen } from '@testing-library/react';
import { PERMISSIONS } from '@/constants/permissions';
import { SHARED_RESOURCE_TAB } from '@/features/tenant-admin/tenantAdmin.constants';

let mockPermissions: string[] = [];
let mockOrgContext: any = {};

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
}));
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ permissions: mockPermissions }),
}));
jest.mock('@/hooks/useCurrentOrgContext', () => ({
  useCurrentOrgContext: () => mockOrgContext,
}));
jest.mock('@/features/tenant-admin/shared/components/SharedModelsTab', () => {
  const React = require('react');
  return {
    SharedModelsTab: () =>
      React.createElement('div', { 'data-testid': 'models-tab' }),
  };
});
jest.mock(
  '@/features/tenant-admin/shared/components/SharedInstancesTab',
  () => {
    const React = require('react');
    return {
      SharedInstancesTab: () =>
        React.createElement('div', { 'data-testid': 'instances-tab' }),
    };
  },
);
jest.mock('@/features/tenant-admin/sections/CapabilitiesSection', () => {
  const React = require('react');
  return {
    CapabilitiesSection: () =>
      React.createElement('div', { 'data-testid': 'capabilities-tab' }),
  };
});
jest.mock('@/features/completions/CompletionsSection', () => {
  const React = require('react');
  return {
    CompletionsSection: () =>
      React.createElement('div', { 'data-testid': 'completions-tab' }),
  };
});

const { SharedResourcesSection } = require(
  '@/features/tenant-admin/sections/SharedResourcesSection',
) as typeof import('@/features/tenant-admin/sections/SharedResourcesSection');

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

describe('SharedResourcesSection', () => {
  beforeEach(() => {
    mockPermissions = [...ALL_SHARED_PERMISSIONS];
    mockOrgContext = ENTERPRISE_CONTEXT;
  });

  it('renders allowed tabs and switches the active tab', () => {
    const onTabChange = jest.fn();
    render(
      <SharedResourcesSection
        tab={SHARED_RESOURCE_TAB.MODELS}
        onTabChange={onTabChange}
      />,
    );

    expect(screen.getByText('tenantAdmin.nav.sharedResources')).toBeTruthy();
    expect(screen.getByText('tenantAdmin.shared.tab.models')).toBeTruthy();
    expect(screen.getByText('tenantAdmin.shared.tab.instances')).toBeTruthy();
    expect(
      screen.getByText('tenantAdmin.shared.tab.capabilities'),
    ).toBeTruthy();
    expect(
      screen.getByText('tenantAdmin.shared.tab.completions'),
    ).toBeTruthy();
    expect(screen.getByTestId('models-tab')).toBeTruthy();
    expect(screen.queryByText('tenantAdmin.shared.inheritedHint')).toBeNull();

    fireEvent.click(screen.getByText('tenantAdmin.shared.tab.instances'));
    expect(onTabChange).toHaveBeenCalledWith(SHARED_RESOURCE_TAB.INSTANCES);
  });

  it('shows organization inheritance copy in organization contexts', () => {
    mockOrgContext = ORGANIZATION_CONTEXT;
    mockPermissions = [
      PERMISSIONS.MODEL_PROVIDER_READ,
      PERMISSIONS.INSTANCE_READ,
      PERMISSIONS.CAPABILITY_MCP_READ,
      PERMISSIONS.ADMIN_COMPLETIONS_READ,
    ];
    const onTabChange = jest.fn();
    render(
      <SharedResourcesSection
        tab={SHARED_RESOURCE_TAB.CAPABILITIES}
        onTabChange={onTabChange}
      />,
    );

    expect(
      screen.getByText('tenantAdmin.shared.inheritedDescription'),
    ).toBeTruthy();
    expect(screen.getByText('tenantAdmin.shared.inheritedHint')).toBeTruthy();
    expect(screen.getByTestId('capabilities-tab')).toBeTruthy();
  });

  it('falls back to the first permitted tab when the requested tab is not allowed', () => {
    mockPermissions = [PERMISSIONS.INSTANCE_TENANT];
    const onTabChange = jest.fn();
    render(
      <SharedResourcesSection
        tab={SHARED_RESOURCE_TAB.MODELS}
        onTabChange={onTabChange}
      />,
    );

    expect(screen.getByTestId('instances-tab')).toBeTruthy();
    expect(screen.queryByText('tenantAdmin.shared.tab.models')).toBeNull();
    expect(onTabChange).toHaveBeenCalledWith(SHARED_RESOURCE_TAB.INSTANCES);
  });

  it('shows a permission empty state when no shared tab is available', () => {
    mockPermissions = [];
    const onTabChange = jest.fn();
    render(
      <SharedResourcesSection
        tab={SHARED_RESOURCE_TAB.MODELS}
        onTabChange={onTabChange}
      />,
    );

    expect(screen.getByText('tenantAdmin.shared.noPermission')).toBeTruthy();
    expect(screen.queryByTestId('models-tab')).toBeNull();
  });
});
