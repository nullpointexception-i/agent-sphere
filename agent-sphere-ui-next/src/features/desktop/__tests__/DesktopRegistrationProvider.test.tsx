import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DesktopBridge } from '@/utils/desktopBridge';

const mockEnsure = jest.fn();
const mockInvalidateQueries = jest.fn();
const mockBridge = { info: jest.fn() } as unknown as DesktopBridge;

let mockAuth: {
  user: { id: number; token?: string } | null;
  loading: boolean;
  tenantEpoch: number;
} = {
  user: { id: 42, token: 'token-1' },
  loading: false,
  tenantEpoch: 0,
};

jest.mock('@tanstack/react-query', () => {
  const queryClient = { invalidateQueries: mockInvalidateQueries };
  return { useQueryClient: () => queryClient };
});

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => 1,
}));

jest.mock('@/utils/runtimeEnv', () => ({
  ...jest.requireActual('@/utils/runtimeEnv'),
  isDesktop: () => true,
}));

jest.mock('@/utils/desktopBridge', () => ({
  getDesktopBridge: () => mockBridge,
}));

jest.mock('@/features/desktop/desktopRegistration', () => ({
  ensureDesktopDeviceRegistered: (...args: unknown[]) => mockEnsure(...args),
}));

const { DesktopRegistrationProvider, useDesktopRegistration } =
  require('@/features/desktop/DesktopRegistrationProvider') as typeof import('@/features/desktop/DesktopRegistrationProvider');

function Probe() {
  const { registering, error, ensureRegistration } = useDesktopRegistration();
  return (
    <div>
      <span data-testid="registration-state">
        {error ? (error as Error).message : 'ready'}
      </span>
      <span data-testid="registration-loading">
        {registering ? 'loading' : 'idle'}
      </span>
      <button
        type="button"
        onClick={() => void ensureRegistration().catch(() => undefined)}
      >
        retry
      </button>
    </div>
  );
}

function renderProvider() {
  return render(
    <DesktopRegistrationProvider>
      <Probe />
    </DesktopRegistrationProvider>,
  );
}

describe('DesktopRegistrationProvider', () => {
  beforeEach(() => {
    mockEnsure.mockReset();
    mockInvalidateQueries.mockReset();
    mockEnsure.mockResolvedValue({ registered: true, info: {} });
    mockInvalidateQueries.mockResolvedValue(undefined);
    mockAuth = {
      user: { id: 42, token: 'token-1' },
      loading: false,
      tenantEpoch: 0,
    };
  });

  it('registers automatically once the user session is ready', async () => {
    mockAuth = { ...mockAuth, loading: true };
    const view = renderProvider();
    expect(mockEnsure).not.toHaveBeenCalled();

    mockAuth = { ...mockAuth, loading: false };
    view.rerender(
      <DesktopRegistrationProvider>
        <Probe />
      </DesktopRegistrationProvider>,
    );

    await waitFor(() => expect(mockEnsure).toHaveBeenCalledWith(mockBridge));
    await waitFor(() => expect(mockInvalidateQueries).toHaveBeenCalledTimes(1));
  });

  it('runs again when the signed-in token changes', async () => {
    const view = renderProvider();
    await waitFor(() => expect(mockEnsure).toHaveBeenCalledTimes(1));

    mockAuth = { ...mockAuth, user: { id: 42, token: 'token-2' } };
    view.rerender(
      <DesktopRegistrationProvider>
        <Probe />
      </DesktopRegistrationProvider>,
    );

    await waitFor(() => expect(mockEnsure).toHaveBeenCalledTimes(2));
  });

  it('surfaces registration failures and retries through the shared action', async () => {
    mockEnsure
      .mockRejectedValueOnce(new Error('network down'))
      .mockResolvedValueOnce({ registered: true, info: {} });
    renderProvider();

    await screen.findByText('network down');
    expect(mockEnsure).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'retry' }));

    await waitFor(() =>
      expect(screen.getByTestId('registration-state').textContent).toBe(
        'ready',
      ),
    );
    expect(mockEnsure).toHaveBeenCalledTimes(2);
  });

  it('clears a previous failure after signing out', async () => {
    mockEnsure.mockRejectedValueOnce(new Error('network down'));
    const view = renderProvider();
    await screen.findByText('network down');

    mockAuth = { ...mockAuth, user: null };
    view.rerender(
      <DesktopRegistrationProvider>
        <Probe />
      </DesktopRegistrationProvider>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('registration-state').textContent).toBe(
        'ready',
      ),
    );
  });
});
