import { render, screen } from '@testing-library/react';

let mockIsDesktop = false;
let mockBridge: Record<string, unknown> | undefined;
const mockMessage = { info: jest.fn(), success: jest.fn(), error: jest.fn() };
const mockUseDeviceInventory = jest.fn();
const mockUseDesktopBridgeSettings = jest.fn();
const mockUseDesktopRuntimeStatus = jest.fn();

jest.mock('@umijs/max', () => ({
  useIntl: () => ({
    locale: 'en-US',
    formatMessage: ({ id }: { id: string }) => id,
  }),
}));
jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));
jest.mock('antd', () => {
  const React = require('react');
  const App = Object.assign(
    ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    {
      useApp: () => ({ message: mockMessage }),
    },
  );
  const Alert = ({ title }: { title?: React.ReactNode }) =>
    React.createElement('div', { 'data-testid': 'alert' }, title);
  const Button = ({
    children,
    onClick,
    icon: _icon,
    loading: _loading,
    ...rest
  }: Record<string, any>) =>
    React.createElement(
      'button',
      { ...rest, type: 'button', onClick },
      children,
    );
  return { Alert, App, Button };
});
jest.mock('@/utils/runtimeEnv', () => ({
  ...jest.requireActual('@/utils/runtimeEnv'),
  isDesktop: () => mockIsDesktop,
}));
jest.mock('@/utils/desktopBridge', () => ({
  getDesktopBridge: () => mockBridge,
}));
jest.mock('@/features/desktop/useLocalDevices', () => ({
  useDeviceInventory: () => mockUseDeviceInventory(),
  useDesktopBridgeSettings: () => mockUseDesktopBridgeSettings(),
  useDesktopRuntimeStatus: () => mockUseDesktopRuntimeStatus(),
}));
jest.mock('@/features/desktop/ServerSettingsModal', () => ({
  ServerSettingsModal: () => null,
}));
jest.mock('@/features/desktop/DeviceToolAuthorizationPanel', () => ({
  DeviceToolAuthorizationPanel: () => <div data-testid="auth-panel" />,
}));
jest.mock('@/features/desktop/DeviceCatalogSection', () => ({
  DeviceCatalogSection: ({ catalog }: { catalog: unknown[] }) => (
    <div data-testid="tool-catalog">{catalog.length}</div>
  ),
}));
jest.mock('@/features/desktop/RuntimeConnectionsSection', () => ({
  RuntimeConnectionsSection: ({
    connections,
  }: {
    connections: unknown[];
  }) => <div data-testid="runtime-connections">{connections.length}</div>,
}));
jest.mock('@/features/desktop/LocalToolsConfigSection', () => ({
  LocalToolsConfigSection: () => <div data-testid="local-tools-config" />,
}));
jest.mock('@/features/desktop/LocalToolRunsTable', () => ({
  LocalToolRunsTable: () => <div data-testid="local-tool-runs" />,
}));

const { LocalDevicesPage } = require(
  '@/features/desktop/LocalDevicesPage',
) as typeof import('@/features/desktop/LocalDevicesPage');

const mockDevice = {
  id: 1,
  name: 'Studio PC',
  os: 'win32',
  arch: 'x64',
  status: 'ACTIVE',
  online: true,
  toolAuthorization: 'PROMPT',
  lastSeenAt: '2026-01-01T00:00:00Z',
  connections: [
    {
      id: 11,
      deviceId: 1,
      name: 'Office',
      connectionKind: 'OPENCODE',
      status: 'ACTIVE',
      online: true,
    },
  ],
};

describe('LocalDevicesPage local section gating', () => {
  beforeEach(() => {
    mockMessage.info.mockReset();
    mockMessage.success.mockReset();
    mockMessage.error.mockReset();
    mockUseDeviceInventory.mockReturnValue({
      devices: [mockDevice],
      catalog: [
        {
          id: 1,
          name: 'shell',
          displayName: 'Shell',
          risk: 'WRITE',
          version: '1.0.0',
          enabled: true,
        },
      ],
      summaryLoading: false,
      summaryError: null,
      catalogLoading: false,
      catalogError: null,
      isFetching: false,
      refreshDevices: jest.fn(),
      refreshSummary: jest.fn(),
      refetchCatalog: jest.fn(),
    });
    mockUseDesktopBridgeSettings.mockReturnValue({
      settings: null,
      setSettings: jest.fn(),
      loading: false,
      error: null,
    });
    mockUseDesktopRuntimeStatus.mockReturnValue(undefined);
  });

  it('renders local tool configuration and runs on desktop', () => {
    mockIsDesktop = true;
    mockBridge = { settings: {} };
    mockUseDesktopRuntimeStatus.mockReturnValue({
      state: 'ONLINE',
      runningTasks: 0,
      deviceOnline: true,
      connectionOnline: true,
      connectionName: 'Office',
    });

    render(<LocalDevicesPage />);

    expect(screen.getByTestId('local-tools-config')).toBeTruthy();
    expect(screen.getByTestId('local-tool-runs')).toBeTruthy();
    expect(screen.getByText('Studio PC')).toBeTruthy();
    expect(screen.getByTestId('tool-catalog').textContent).toBe('1');
    expect(screen.getByTestId('runtime-connections').textContent).toBe('1');
    expect(screen.getByText('desktop.status.localRuntime')).toBeTruthy();
    expect(
      screen.queryByText('desktop.localDevices.desktopOnlyNotice'),
    ).toBeNull();
  });

  it('shows a desktop-only notice on web while keeping server data visible', () => {
    mockIsDesktop = false;
    mockBridge = undefined;
    mockUseDesktopRuntimeStatus.mockReturnValue(undefined);

    render(<LocalDevicesPage />);

    expect(
      screen.getByText('desktop.localDevices.desktopOnlyNotice'),
    ).toBeTruthy();
    expect(screen.queryByTestId('local-tools-config')).toBeNull();
    expect(screen.queryByTestId('local-tool-runs')).toBeNull();
    expect(screen.getByText('Studio PC')).toBeTruthy();
    expect(screen.getByTestId('tool-catalog').textContent).toBe('1');
    expect(screen.getByTestId('runtime-connections').textContent).toBe('1');
  });
});
