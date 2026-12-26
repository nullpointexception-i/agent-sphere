import type {
  DesktopBridge,
  DesktopBridgeInfo,
  DesktopBridgeSettings,
} from '@/utils/desktopBridge';

const mockRegister = jest.fn();
const mockGetStoredUser = jest.fn();
let mockBridge: DesktopBridge;

jest.mock('@/services/agentSphere/devices', () => ({
  deviceApi: {
    register: (...args: unknown[]) => mockRegister(...args),
  },
}));

jest.mock('@/services/auth', () => ({
  getStoredUser: () => mockGetStoredUser(),
}));

jest.mock('@/utils/runtimeEnv', () => ({
  ...jest.requireActual('@/utils/runtimeEnv'),
  isDesktop: () => true,
}));

jest.mock('@/utils/desktopBridge', () => ({
  getDesktopBridge: () => mockBridge,
}));

const { ensureDesktopDeviceRegistered, resetDesktopRegistrationInflight } =
  require('@/features/desktop/desktopRegistration') as typeof import('@/features/desktop/desktopRegistration');

const baseSettings: DesktopBridgeSettings = {
  serverUrl: 'https://as.example.com',
  webOrigin: 'https://as.example.com',
  deviceKey: 'device-key',
  runtimeName: 'opencode-elvina',
  language: 'system',
};

const unboundInfo: DesktopBridgeInfo = {
  appVersion: '1.0.337',
  electronVersion: '30.0.0',
  platform: 'darwin',
  arch: 'arm64',
  serverUrl: 'https://as.example.com',
  configured: false,
  deviceConfigured: false,
  connectionConfigured: false,
};

const registeredDevice = {
  deviceId: 12,
  deviceName: 'opencode-elvina',
  deviceToken: 'device-token',
  connectionId: 78,
  connectionToken: 'connection-token',
  connectionKind: 'OPENCODE',
};

function createBridge(initialInfo: DesktopBridgeInfo = unboundInfo) {
  let info = { ...initialInfo };
  const configure = jest.fn(async () => {
    info = {
      ...info,
      configured: true,
      deviceConfigured: true,
      connectionConfigured: true,
    };
    return {};
  });
  const bridge = {
    settings: { get: jest.fn(async () => ({ ...baseSettings })) },
    info: jest.fn(async () => ({ ...info })),
    runtime: { configure },
  } as unknown as DesktopBridge;
  return { bridge, configure };
}

const flushPromises = async () => {
  for (let index = 0; index < 10; index += 1) {
    await Promise.resolve();
  }
};

describe('ensureDesktopDeviceRegistered', () => {
  beforeEach(() => {
    resetDesktopRegistrationInflight();
    mockRegister.mockReset();
    mockGetStoredUser.mockReset();
    mockGetStoredUser.mockReturnValue({ id: 42, token: 'login-token' });
  });

  it('registers an unbound legacy device and configures device credentials', async () => {
    mockRegister.mockResolvedValue(registeredDevice);
    const { bridge, configure } = createBridge();
    mockBridge = bridge;

    const outcome = await ensureDesktopDeviceRegistered(bridge);

    expect(mockRegister).toHaveBeenCalledWith({
      deviceKey: 'device-key',
      name: 'opencode-elvina',
      os: 'darwin',
      arch: 'arm64',
      appVersion: '1.0.337',
    });
    expect(configure).toHaveBeenCalledWith({
      serverUrl: 'https://as.example.com',
      deviceId: 12,
      deviceToken: 'device-token',
      connectionId: 78,
      connectionToken: 'connection-token',
      ownerUserId: 42,
    });
    expect(outcome.registered).toBe(true);
    expect(outcome.info.configured).toBe(true);
  });

  it('skips registration when the device is already bound to this user', async () => {
    const { bridge, configure } = createBridge({
      ...unboundInfo,
      configured: true,
      deviceConfigured: true,
      connectionConfigured: true,
      ownerUserId: 42,
    });
    mockBridge = bridge;

    const outcome = await ensureDesktopDeviceRegistered(bridge);

    expect(outcome.registered).toBe(false);
    expect(mockRegister).not.toHaveBeenCalled();
    expect(configure).not.toHaveBeenCalled();
  });

  it('re-registers when the stored binding belongs to another user', async () => {
    mockRegister.mockResolvedValue(registeredDevice);
    const { bridge, configure } = createBridge({
      ...unboundInfo,
      configured: true,
      deviceConfigured: true,
      connectionConfigured: true,
      ownerUserId: 7,
    });
    mockBridge = bridge;

    const outcome = await ensureDesktopDeviceRegistered(bridge);

    expect(outcome.registered).toBe(true);
    expect(mockRegister).toHaveBeenCalledTimes(1);
    expect(configure).toHaveBeenCalledTimes(1);
  });

  it('coalesces concurrent registration attempts for the same server and user', async () => {
    let resolveRegister: (value: unknown) => void = () => undefined;
    mockRegister.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRegister = resolve;
        }),
    );
    const { bridge, configure } = createBridge();
    mockBridge = bridge;

    const first = ensureDesktopDeviceRegistered(bridge);
    const second = ensureDesktopDeviceRegistered(bridge);
    await flushPromises();

    expect(mockRegister).toHaveBeenCalledTimes(1);
    resolveRegister(registeredDevice);

    const outcomes = await Promise.all([first, second]);
    expect(outcomes.every((item) => item.registered)).toBe(true);
    expect(configure).toHaveBeenCalledTimes(1);
  });

  it('does not coalesce a registration after the session token changes', async () => {
    const resolvers: Array<(value: unknown) => void> = [];
    mockRegister.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvers.push(resolve);
        }),
    );
    const { bridge } = createBridge();
    mockBridge = bridge;

    const first = ensureDesktopDeviceRegistered(bridge);
    await flushPromises();

    mockGetStoredUser.mockReturnValue({ id: 42, token: 'next-token' });
    const second = ensureDesktopDeviceRegistered(bridge);
    await flushPromises();

    expect(mockRegister).toHaveBeenCalledTimes(2);
    for (const resolve of resolvers) resolve(registeredDevice);
    const outcomes = await Promise.all([first, second]);
    expect(outcomes.every((item) => item.registered)).toBe(true);
  });

  it('rejects incomplete registration responses before configuring the bridge', async () => {
    mockRegister.mockResolvedValue({ deviceId: 12 });
    const { bridge, configure } = createBridge();
    mockBridge = bridge;

    await expect(ensureDesktopDeviceRegistered(bridge)).rejects.toMatchObject({
      code: 'desktop.registration.invalidResponse',
    });
    expect(configure).not.toHaveBeenCalled();
  });

  it('requires a signed-in user session', async () => {
    mockGetStoredUser.mockReturnValue(null);
    const { bridge, configure } = createBridge();
    mockBridge = bridge;

    await expect(ensureDesktopDeviceRegistered(bridge)).rejects.toMatchObject({
      code: 'desktop.registration.sessionRequired',
    });
    expect(mockRegister).not.toHaveBeenCalled();
    expect(configure).not.toHaveBeenCalled();
  });
});
