import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

let mockTenantId = 2;
const mockTimeline = jest.fn();

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => mockTenantId,
}));
jest.mock('@/services/agentSphere/sessions', () => ({
  sessionApi: {
    timeline: (...args: unknown[]) => mockTimeline(...args),
  },
}));

let timelineModule: typeof import('@/features/chat/hooks/useSessionTimeline');
let activeQueryClient: QueryClient;

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={activeQueryClient}>
      {children}
    </QueryClientProvider>
  );
}

describe('useSessionTimeline tenant scoping', () => {
  beforeAll(() => {
    timelineModule = require('@/features/chat/hooks/useSessionTimeline');
  });

  beforeEach(() => {
    mockTenantId = 2;
    mockTimeline.mockReset();
  });

  it('stores the timeline under the tenant scoped key', async () => {
    expect(timelineModule.timelineQueryKey(2, 9)).toEqual([
      'tenant',
      2,
      'session-timeline',
      9,
    ]);
    expect(timelineModule.timelineQueryKey(2, 9)).not.toEqual(
      timelineModule.timelineQueryKey(3, 9),
    );
    mockTimeline.mockResolvedValue({
      rows: [{ seq: 1, kind: 'user' }],
      hasMore: false,
      oldestSeq: 1,
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    activeQueryClient = queryClient;
    const { result } = renderHook(() => timelineModule.useSessionTimeline(9), {
      wrapper: Wrapper,
    });

    await waitFor(() => {
      expect(result.current.query.isSuccess).toBe(true);
    });

    expect(
      queryClient.getQueryData(timelineModule.timelineQueryKey(2, 9)),
    ).toBeTruthy();
    expect(
      queryClient.getQueryData(timelineModule.timelineQueryKey(3, 9)),
    ).toBeUndefined();
  });

  it('writes refreshed rows through the tenant scoped key', async () => {
    mockTimeline.mockResolvedValue({
      rows: [{ seq: 5, kind: 'assistant' }],
      hasMore: false,
      oldestSeq: 5,
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    activeQueryClient = queryClient;
    const { result } = renderHook(
      () => timelineModule.useSessionTimeline(undefined),
      { wrapper: Wrapper },
    );

    await act(async () => {
      await result.current.refresh(9);
    });

    const cached = queryClient.getQueryData<{
      pages: Array<{ rows: unknown[] }>;
    }>(timelineModule.timelineQueryKey(2, 9));
    expect(cached?.pages[0]?.rows).toEqual([{ seq: 5, kind: 'assistant' }]);
  });

  it('ignores in-flight refreshes from a previous tenant', async () => {
    let resolveTimeline: ((value: unknown) => void) | undefined;
    mockTimeline.mockReturnValue(
      new Promise((resolve) => {
        resolveTimeline = resolve;
      }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    activeQueryClient = queryClient;
    const { result, rerender } = renderHook(
      () => timelineModule.useSessionTimeline(undefined),
      { wrapper: Wrapper },
    );

    const refreshPromise = result.current.refresh(9);
    mockTenantId = 3;
    rerender();

    await act(async () => {
      resolveTimeline?.({
        rows: [{ seq: 1, kind: 'user' }],
        hasMore: false,
        oldestSeq: 1,
      });
      await refreshPromise;
    });

    expect(
      queryClient.getQueryData(timelineModule.timelineQueryKey(2, 9)),
    ).toBeUndefined();
  });
});
