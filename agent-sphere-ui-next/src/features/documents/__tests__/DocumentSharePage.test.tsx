import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
let mockParams: { shareToken?: string } = { shareToken: 'token-1' };
const mockDocumentsApi = {
  getShared: jest.fn(),
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  useParams: () => mockParams,
}));
jest.mock(
  '@ant-design/icons',
  () =>
    new Proxy(
      { __esModule: true },
      {
        get: (target, prop) =>
          prop in target ? (target as any)[prop] : () => null,
      },
    ),
);
jest.mock('@/services/agentSphere/documents', () => ({
  documentsApi: mockDocumentsApi,
}));

let shareModule: typeof import('@/features/documents/components/DocumentSharePage');

function renderSharePage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return render(<shareModule.DocumentSharePage />, { wrapper });
}

describe('DocumentSharePage', () => {
  beforeAll(() => {
    shareModule = require('@/features/documents/components/DocumentSharePage');
  });

  beforeEach(() => {
    mockParams = { shareToken: 'token-1' };
    mockDocumentsApi.getShared.mockReset();
  });

  it('shows a localized error state for invalid or expired links', async () => {
    mockDocumentsApi.getShared.mockRejectedValue(new Error('not found'));
    renderSharePage();
    await waitFor(() => {
      expect(screen.getByText('documents.shared.errorTitle')).toBeTruthy();
    });
    expect(screen.getByText('documents.shared.errorDescription')).toBeTruthy();
    expect(mockDocumentsApi.getShared).toHaveBeenCalledWith(
      'token-1',
      expect.anything(),
    );
  });

  it('renders a read-only markdown preview for a valid share token', async () => {
    mockDocumentsApi.getShared.mockResolvedValue({
      id: 12,
      title: 'Shared Doc',
      createdBy: 'alice',
      version: 3,
      updatedAt: '2026-01-02T10:00:00',
      content: '# Shared Heading\n\nShared body',
    });
    renderSharePage();
    await waitFor(() => {
      expect(screen.getByText('Shared Doc')).toBeTruthy();
    });
    expect(screen.getByText('Shared body')).toBeTruthy();
    expect(screen.getByText('documents.readonly')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Shared Heading' })).toBeTruthy();
  });

  it('shows an error state when the share token is missing', async () => {
    mockParams = {};
    renderSharePage();
    expect(screen.getByText('documents.shared.errorTitle')).toBeTruthy();
    expect(mockDocumentsApi.getShared).not.toHaveBeenCalled();
  });
});
