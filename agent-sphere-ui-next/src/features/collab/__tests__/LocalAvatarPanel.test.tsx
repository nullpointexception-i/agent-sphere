import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DesktopBridge } from '@/utils/desktopBridge';

const mockMessage = {
  success: jest.fn(),
  error: jest.fn(),
  warning: jest.fn(),
};
const mockEnsureRegistration = jest.fn();
const mockDeviceConnectionApi = {
  list: jest.fn(),
  summary: jest.fn(),
  create: jest.fn(),
};
const mockUpdateDeviceConnection = jest.fn();
let mockBridge: DesktopBridge | undefined;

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
  const App = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({ message: mockMessage });

  const Button = ({
    children,
    onClick,
    icon: _icon,
    loading: _loading,
    size: _size,
    danger: _danger,
    type: _type,
    ...rest
  }: Record<string, any>) =>
    React.createElement(
      'button',
      { ...rest, type: 'button', onClick },
      children,
    );
  const Alert = ({ message, description, action }: Record<string, any>) =>
    React.createElement('div', null, message, description, action);
  const Space = ({ children }: { children?: React.ReactNode }) =>
    React.createElement('div', null, children);
  Space.Compact = Space;
  const Input = (props: Record<string, any>) =>
    React.createElement('input', { ...props, readOnly: true });
  const Select = () => React.createElement('select');
  const Switch = () => React.createElement('input', { type: 'checkbox' });
  const Tag = ({ children }: { children?: React.ReactNode }) =>
    React.createElement('span', null, children);
  const Tooltip = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children);
  const Popover = ({ children }: { children?: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children);
  const Typography = {
    Text: ({ children }: { children?: React.ReactNode }) =>
      React.createElement('span', null, children),
  };
  const RadioContext = React.createContext(undefined);
  const Radio = ({
    value,
    children,
  }: {
    value?: string;
    children?: React.ReactNode;
  }) => {
    const onChange = React.useContext(RadioContext);
    return React.createElement(
      'button',
      {
        type: 'button',
        'data-testid': `runtime-${value}`,
        onClick: () => onChange?.(value ?? ''),
      },
      children,
    );
  };
  Radio.Group = ({
    children,
    onChange,
  }: {
    children?: React.ReactNode;
    onChange?: (event: { target: { value: string } }) => void;
  }) =>
    React.createElement(
      RadioContext.Provider,
      {
        value: (value: string) => onChange?.({ target: { value } }),
      },
      React.createElement('div', null, children),
    );

  return {
    Alert,
    App,
    Button,
    Input,
    Popover,
    Radio,
    Select,
    Space,
    Switch,
    Tag,
    Tooltip,
    Typography,
  };
});

jest.mock('@/utils/desktopBridge', () => ({
  getDesktopBridge: () => mockBridge,
}));

jest.mock('@/features/desktop/DesktopRegistrationProvider', () => ({
  useDesktopRegistration: () => ({
    registering: false,
    ensureRegistration: mockEnsureRegistration,
  }),
}));

jest.mock('@/services/agentSphere/deviceConnections', () => ({
  deviceConnectionApi: {
    list: (...args: unknown[]) => mockDeviceConnectionApi.list(...args),
    summary: (...args: unknown[]) => mockDeviceConnectionApi.summary(...args),
    create: (...args: unknown[]) => mockDeviceConnectionApi.create(...args),
  },
}));

jest.mock('@/services/agentSphere/im', () => ({
  superAgentApi: {
    updateDeviceConnection: (...args: unknown[]) =>
      mockUpdateDeviceConnection(...args),
  },
}));

const { LocalAvatarPanel } =
  require('@/features/collab/components/LocalAvatarPanel') as typeof import('@/features/collab/components/LocalAvatarPanel');

const agent = {
  id: 7,
  name: 'Local Avatar',
} as any;

describe('LocalAvatarPanel connection binding', () => {
  beforeEach(() => {
    mockMessage.success.mockReset();
    mockMessage.error.mockReset();
    mockMessage.warning.mockReset();
    mockEnsureRegistration.mockReset();
    mockEnsureRegistration.mockResolvedValue(undefined);
    mockDeviceConnectionApi.list.mockReset();
    mockDeviceConnectionApi.summary.mockReset();
    mockDeviceConnectionApi.create.mockReset();
    mockUpdateDeviceConnection.mockReset();
    mockDeviceConnectionApi.list.mockResolvedValue([]);
    mockDeviceConnectionApi.summary.mockResolvedValue([]);
    mockDeviceConnectionApi.create.mockResolvedValue({
      id: 55,
      deviceId: 12,
      token: 'connection-token',
      connectionKind: 'OPENCODE',
    });
    mockUpdateDeviceConnection.mockImplementation(
      async (_agentId: number, connectionId: number) => ({
        ...agent,
        deviceConnectionId: connectionId,
      }),
    );
  });

  it('ensures device binding before creating a CODEX connection', async () => {
    const order: string[] = [];
    mockEnsureRegistration.mockImplementation(async () => {
      order.push('register');
    });
    mockDeviceConnectionApi.create.mockImplementation(async () => {
      order.push('create');
      return {
        id: 56,
        deviceId: 12,
        token: 'codex-token',
        connectionKind: 'CODEX',
      };
    });
    const configure = jest.fn(async () => {
      order.push('configure');
      return {};
    });
    mockBridge = {
      settings: {
        get: jest.fn(async () => ({
          serverUrl: 'https://as.example.com',
          webOrigin: 'https://as.example.com',
          deviceKey: 'device-key',
          runtimeName: 'runtime',
          language: 'system',
        })),
      },
      runtime: {
        configure,
        status: jest.fn(async () => ({ state: 'ONLINE' })),
      },
      drivers: {
        detect: jest.fn(async () => [
          { kind: 'OPENCODE', state: 'READY' },
          { kind: 'CODEX', state: 'READY' },
        ]),
        models: jest.fn(async () => []),
      },
      profiles: {
        list: jest.fn(async () => []),
        save: jest.fn(async () => []),
        remove: jest.fn(async () => []),
      },
    } as unknown as DesktopBridge;
    const onUpdated = jest.fn();

    render(<LocalAvatarPanel agent={agent} onUpdated={onUpdated} />);
    await screen.findByTestId('runtime-CODEX');

    fireEvent.click(screen.getByTestId('runtime-CODEX'));

    await waitFor(() => expect(mockMessage.success).toHaveBeenCalled());
    expect(order).toEqual(['register', 'create', 'configure']);
    expect(mockDeviceConnectionApi.create).toHaveBeenCalledWith({
      name: 'Local Avatar',
      connectionKind: 'CODEX',
      deviceKey: 'device-key',
    });
    expect(mockUpdateDeviceConnection).toHaveBeenCalledWith(7, 56);
    expect(onUpdated).toHaveBeenCalledWith(
      expect.objectContaining({ deviceConnectionId: 56 }),
    );
    expect(configure).toHaveBeenCalledWith({
      serverUrl: 'https://as.example.com',
      connectionId: 56,
      connectionToken: 'codex-token',
    });
  });
});
