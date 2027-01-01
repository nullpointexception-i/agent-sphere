import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from 'antd';
import type { signingApi } from '@/services/agentSphere/applications';
import { ApiError } from '@/services/http';

jest.mock('@ant-design/icons', () => ({
  EyeInvisibleOutlined: () => null,
  EyeOutlined: () => null,
}));

jest.mock('@umijs/max', () => ({
  useIntl: () => ({ formatMessage: ({ id }: { id: string }) => id }),
}));

jest.mock('@/services/agentSphere/applications', () => ({
  signingApi: {
    get: jest.fn(),
    reveal: jest.fn(),
    save: jest.fn(),
  },
}));

const { signingApi: api } = require('@/services/agentSphere/applications') as {
  signingApi: jest.Mocked<typeof signingApi>;
};
const { ApplicationSigningSettings } =
  require('../ApplicationSigningSettings') as typeof import('../ApplicationSigningSettings');

const getComputedStyle = window.getComputedStyle.bind(window);
jest
  .spyOn(window, 'getComputedStyle')
  .mockImplementation((element) => getComputedStyle(element));

Object.defineProperty(globalThis, 'MessageChannel', {
  configurable: true,
  value: class {
    port1: { onmessage?: () => void } = {};
    port2 = {
      postMessage: () => queueMicrotask(() => this.port1.onmessage?.()),
    };
  },
});

Object.defineProperty(globalThis, 'ResizeObserver', {
  configurable: true,
  value: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
});

const CONFIGURATION = {
  serviceName: 'app-signing-2',
  tenantId: 2,
  enabled: true,
  credentialsConfigured: true,
  encryptionAvailable: true,
  revision: 1,
};

beforeEach(() => {
  jest.clearAllMocks();
});

test('generates a fresh HMAC secret in the form without saving', async () => {
  api.get.mockResolvedValue(CONFIGURATION);
  render(
    <App>
      <ApplicationSigningSettings appId={2} />
    </App>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'apps.signing.title' }));
  const generate = await screen.findByRole('button', {
    name: 'apps.signing.generateCredentials',
  });
  const secret = screen.getByLabelText(
    'apps.signing.hmacSecret',
  ) as HTMLInputElement;
  expect(screen.queryByLabelText('apps.signing.serviceToken')).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'apps.signing.authorizationTitle' }),
  ).toBeNull();
  expect(secret.value).toBe('');

  fireEvent.click(generate);
  const firstSecret = secret.value;
  expect(firstSecret).toMatch(/^[0-9a-f]{64}$/);
  expect(secret.type).toBe('password');

  fireEvent.click(generate);
  expect(secret.value).not.toBe(firstSecret);
  expect(api.save).not.toHaveBeenCalled();
});

test('shows the saved HMAC secret on demand without adding it to an ordinary save', async () => {
  api.get.mockResolvedValue(CONFIGURATION);
  api.reveal.mockResolvedValueOnce({ value: 'saved-hmac-key-for-test' });
  api.save.mockResolvedValue({ ...CONFIGURATION, revision: 2 });
  render(
    <App>
      <ApplicationSigningSettings appId={2} />
    </App>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'apps.signing.title' }));
  const showSecret = await screen.findByRole('button', {
    name: 'apps.signing.showCredential',
  });
  expect(api.reveal).not.toHaveBeenCalled();
  expect(screen.getAllByPlaceholderText('••••••••')).toHaveLength(1);

  fireEvent.click(showSecret);
  await screen.findByDisplayValue('saved-hmac-key-for-test');
  expect(api.reveal.mock.calls).toEqual([[2, 'HMAC', 1]]);
  fireEvent.click(screen.getByRole('button', { name: 'apps.signing.save' }));
  await waitFor(() => expect(api.save).toHaveBeenCalledTimes(1));
  expect(api.save.mock.calls[0][1]).toEqual({
    enabled: true,
    revision: 1,
    hmacSecret: undefined,
  });
  await waitFor(() =>
    expect(screen.queryByDisplayValue('saved-hmac-key-for-test')).toBeNull(),
  );
});

test('shows a retry message for an unavailable signing cache', async () => {
  api.get.mockResolvedValue(CONFIGURATION);
  api.save.mockRejectedValueOnce(
    new ApiError(503, 'Timed out waiting for the signing cache lock', {}),
  );
  render(
    <App>
      <ApplicationSigningSettings appId={2} />
    </App>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'apps.signing.title' }));
  await screen.findByLabelText('apps.signing.hmacSecret');
  fireEvent.click(screen.getByRole('button', { name: 'apps.signing.save' }));
  expect(await screen.findByText('apps.signing.saveUnavailable')).toBeTruthy();
  expect(screen.getByRole('dialog')).toBeTruthy();
});
