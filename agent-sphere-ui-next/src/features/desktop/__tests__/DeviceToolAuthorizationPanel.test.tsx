import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';

const mockMessage = { success: jest.fn(), error: jest.fn() };
const mockConfirm = jest.fn();
const mockSetToolAuthorization = jest.fn();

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
      useApp: () => ({
        message: mockMessage,
        modal: { confirm: mockConfirm },
      }),
    },
  );
  return { App };
});
jest.mock('@/services/agentSphere/devices', () => ({
  deviceApi: {
    setToolAuthorization: (...args: unknown[]) =>
      mockSetToolAuthorization(...args),
  },
}));

const { DeviceToolAuthorizationPanel } = require(
  '@/features/desktop/DeviceToolAuthorizationPanel',
) as typeof import('@/features/desktop/DeviceToolAuthorizationPanel');

describe('DeviceToolAuthorizationPanel', () => {
  beforeEach(() => {
    mockMessage.success.mockReset();
    mockMessage.error.mockReset();
    mockConfirm.mockReset();
    mockSetToolAuthorization.mockReset();
  });

  it('confirms before enabling allow all and applies after approval', async () => {
    mockSetToolAuthorization.mockResolvedValue({});
    const onUpdated = jest.fn();

    render(
      <DeviceToolAuthorizationPanel
        device={{ id: 7, toolAuthorization: 'PROMPT' }}
        onUpdated={onUpdated}
      />,
    );

    const before = screen.getAllByRole('radio');
    expect(before[0].getAttribute('aria-checked')).toBe('true');
    expect(before[1].getAttribute('aria-checked')).toBe('false');

    fireEvent.click(before[1]);
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    expect(mockSetToolAuthorization).not.toHaveBeenCalled();

    const confirmOptions = mockConfirm.mock.calls[0][0];
    expect(confirmOptions.title).toBe(
      'desktop.localDevices.authorization.confirmTitle',
    );
    await act(async () => {
      await confirmOptions.onOk();
    });

    expect(mockSetToolAuthorization).toHaveBeenCalledWith(7, 'ALLOW_ALL');
    await waitFor(() =>
      expect(mockMessage.success).toHaveBeenCalledWith(
        'desktop.status.toolAuthorizationSaved',
      ),
    );
    expect(onUpdated).toHaveBeenCalled();
    await waitFor(() => {
      const after = screen.getAllByRole('radio');
      expect(after[1].getAttribute('aria-checked')).toBe('true');
      expect(after[0].getAttribute('aria-checked')).toBe('false');
    });
  });

  it('switches back to prompt without confirmation and keeps state on failure', async () => {
    mockSetToolAuthorization.mockRejectedValueOnce(new Error('update failed'));

    render(
      <DeviceToolAuthorizationPanel
        device={{ id: 8, toolAuthorization: 'ALLOW_ALL' }}
      />,
    );

    const promptOption = screen.getAllByRole('radio')[0];
    fireEvent.click(promptOption);
    expect(mockConfirm).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(mockMessage.error).toHaveBeenCalledWith('update failed'),
    );

    const radios = screen.getAllByRole('radio');
    expect(radios[0].getAttribute('aria-checked')).toBe('false');
    expect(radios[1].getAttribute('aria-checked')).toBe('true');
    expect(radios[0].hasAttribute('disabled')).toBe(false);
  });

  it('disables options while the request is pending', async () => {
    let resolveRequest: (value: unknown) => void = () => undefined;
    mockSetToolAuthorization.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );

    render(
      <DeviceToolAuthorizationPanel
        device={{ id: 9, toolAuthorization: 'PROMPT' }}
      />,
    );

    fireEvent.click(screen.getAllByRole('radio')[1]);
    expect(mockConfirm).toHaveBeenCalledTimes(1);
    const confirmOptions = mockConfirm.mock.calls[0][0];

    let pendingPromise: Promise<void> = Promise.resolve();
    await act(async () => {
      pendingPromise = confirmOptions.onOk();
      await Promise.resolve();
    });
    await waitFor(() => {
      const radios = screen.getAllByRole('radio');
      expect(radios.every((radio) => radio.hasAttribute('disabled'))).toBe(
        true,
      );
    });
    expect(
      screen.getByText('desktop.localDevices.authorization.updating'),
    ).toBeTruthy();

    await act(async () => {
      resolveRequest({});
      await pendingPromise;
    });
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('radio')
          .every((radio) => !radio.hasAttribute('disabled')),
      ).toBe(true),
    );
  });
});
