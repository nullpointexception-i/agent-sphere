import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockListApps = jest.fn();

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  history: { push: jest.fn() },
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  const Input = {
    Search: ({
      placeholder,
      value,
      onChange,
    }: {
      placeholder?: string;
      value?: string;
      onChange?: (event: unknown) => void;
    }) =>
      React.createElement('input', {
        'aria-label': placeholder,
        value,
        onChange,
      }),
  };
  const Spin = () => React.createElement('span', null, 'loading');
  return { Input, Spin };
});

jest.mock('@/components/resource/ResourceScopeBadge', () => ({
  ResourceScopeBadge: () => null,
}));

jest.mock('@/components/ui/BackendPagination', () => ({
  BackendPagination: () => null,
}));

jest.mock('@/components/ui/TagPill', () => {
  const React = require('react');
  return {
    TagPill: ({ children }: { children?: unknown }) =>
      React.createElement('span', null, children),
  };
});

jest.mock('@/features/applications/components/AppIcon', () => ({
  AppIcon: () => null,
}));

jest.mock('@/features/applications/ErrorState', () => ({
  ApplicationsErrorState: () => null,
}));

jest.mock('@/features/workspace/workspacePopout', () => ({
  openWorkspacePopout: jest.fn(() => true),
}));

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => 1,
}));

jest.mock('@/services/agentSphere/applications', () => ({
  applicationApi: {
    listApps: (...args: unknown[]) => mockListApps(...args),
  },
}));

jest.mock('@/services/http', () => ({
  toErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

const { DiscoverTab } =
  require('@/features/applications/DiscoverTab') as typeof import('@/features/applications/DiscoverTab');

function renderTab() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DiscoverTab />
    </QueryClientProvider>,
  );
}

describe('DiscoverTab app cards', () => {
  it('renders readable metadata for system and external applications', async () => {
    mockListApps.mockResolvedValue({
      records: [
        {
          id: 1,
          appKey: 'system-projects',
          name: 'Project Workspace',
          appType: 'SYSTEM',
          entryMode: 'NATIVE',
          entryKey: 'PROJECTS',
          ownerScope: 'PLATFORM',
          status: 'ACTIVE',
        },
        {
          id: 2,
          appKey: 'demo-ext',
          name: 'Demo External',
          appType: 'EXTERNAL',
          entryMode: 'NEW_TAB',
          ownerScope: 'ENTERPRISE',
          status: 'ACTIVE',
        },
      ],
      total: 2,
      page: 1,
      pageSize: 12,
    });

    const { container } = renderTab();

    expect(
      await screen.findByText('apps.type.SYSTEM · apps.systemEntry.PROJECTS'),
    ).toBeTruthy();
    expect(screen.getByText('apps.entryModeValue.NEW_TAB')).toBeTruthy();
    expect(container.textContent).not.toContain('system-projects');
    expect(container.textContent).not.toContain('apps.entryModeValue.UNKNOWN');
  });

  it('uses the other-entry fallback for unknown entry modes', async () => {
    mockListApps.mockResolvedValue({
      records: [
        {
          id: 3,
          appKey: 'demo-custom',
          name: 'Demo Custom',
          appType: 'CUSTOM',
          entryMode: 'FUTURE_MODE',
          ownerScope: 'USER',
          status: 'ACTIVE',
        },
      ],
      total: 1,
      page: 1,
      pageSize: 12,
    });

    const { container } = renderTab();

    expect(await screen.findByText('apps.entryModeValue.OTHER')).toBeTruthy();
    expect(container.textContent).not.toContain('apps.entryModeValue.UNKNOWN');
  });
});
