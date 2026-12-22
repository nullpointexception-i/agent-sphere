import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { PAGINATION } from '@/constants/pagination';

const mockTimeline = jest.fn();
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
  const Button = ({
    children,
    onClick,
    disabled,
  }: {
    children?: any;
    onClick?: () => void;
    disabled?: boolean;
  }) =>
    React.createElement(
      'button',
      { type: 'button', onClick, disabled },
      children,
    );
  const Spin = () => React.createElement('span', { 'data-testid': 'spin' });
  return { Button, Spin };
});

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => 1,
}));

jest.mock('@/services/agentSphere/sessions', () => ({
  sessionApi: {
    timeline: (...args: unknown[]) => mockTimeline(...args),
  },
}));

jest.mock('@/features/chat/components/Timeline', () => {
  const React = require('react');
  return {
    Timeline: (props: any) =>
      React.createElement(
        'div',
        {
          'data-testid': 'timeline',
          'data-session-id': String(props.sessionId),
          'data-rows': String(props.rows.length),
          'data-readonly': String(Boolean(props.readOnly)),
        },
        props.hasEarlier
          ? React.createElement(
              'button',
              { type: 'button', onClick: props.onLoadEarlier },
              'load-earlier',
            )
          : null,
      ),
  };
});

const { ReadOnlySessionViewer } =
  require('@/features/chat/components/ReadOnlySessionViewer') as typeof import('@/features/chat/components/ReadOnlySessionViewer');
const { ApiError } =
  require('@/services/http') as typeof import('@/services/http');

function renderViewer(element: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{element}</QueryClientProvider>,
  );
}

describe('ReadOnlySessionViewer', () => {
  beforeEach(() => {
    mockTimeline.mockReset();
  });

  it('renders a read-only header and requests the session timeline with no composer', async () => {
    mockTimeline.mockResolvedValue({
      rows: [{ seq: 1, kind: 'assistant', content: { text: 'done' } }],
      hasMore: false,
      oldestSeq: 1,
      newestSeq: 1,
    });

    renderViewer(
      <ReadOnlySessionViewer
        sessionId={12}
        title="Worker Session"
        roleLabel="Worker"
        instanceName="Acme Worker"
      />,
    );

    expect(screen.getByText('Worker Session')).toBeTruthy();
    expect(screen.getByText('Worker')).toBeTruthy();
    expect(screen.getByText('chat.readOnlyViewer.readOnly')).toBeTruthy();
    expect(screen.getByText(/Acme Worker/)).toBeTruthy();
    expect(screen.getByText(/#12/)).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId('timeline')).toBeTruthy();
    });
    expect(screen.getByTestId('timeline').getAttribute('data-readonly')).toBe(
      'true',
    );
    expect(mockTimeline).toHaveBeenCalledWith(
      12,
      { limit: PAGINATION.TIMELINE_PAGE_SIZE, beforeSeq: undefined },
      { signal: expect.anything() },
    );
    expect(document.querySelector('textarea')).toBeNull();
    expect(document.querySelector('input')).toBeNull();
    expect(screen.queryByText('chat.placeholder')).toBeNull();
    expect(screen.queryByText('chat.send')).toBeNull();
    expect(screen.queryByText('common.edit')).toBeNull();
    expect(screen.queryByText('chat.stop')).toBeNull();
  });

  it('renders the configured empty state when the timeline has no visible rows', async () => {
    mockTimeline.mockResolvedValue({
      rows: [],
      hasMore: false,
      oldestSeq: null,
    });

    renderViewer(
      <ReadOnlySessionViewer
        sessionId={3}
        title="Group Router Session"
        roleLabel="Group Router"
        emptyTextId="collab.groupRouterEmpty"
      />,
    );

    expect(await screen.findByText('collab.groupRouterEmpty')).toBeTruthy();
    expect(screen.queryByTestId('timeline')).toBeNull();
  });

  it('offers load earlier when the first page has no visible rows but more history exists', async () => {
    const loadTimeline = jest
      .fn()
      .mockResolvedValueOnce({
        rows: [],
        hasMore: true,
        oldestSeq: 12,
      })
      .mockResolvedValueOnce({
        rows: [{ seq: 11, kind: 'assistant', content: { text: 'older' } }],
        hasMore: false,
        oldestSeq: 11,
      });

    renderViewer(
      <ReadOnlySessionViewer
        sessionId={15}
        loadTimeline={loadTimeline}
        cacheKey={['group-router-timeline', 44, 15]}
        title="Group Router Session"
        roleLabel="Group Router"
        emptyTextId="collab.groupRouterEmpty"
      />,
    );

    expect(await screen.findByText('collab.groupRouterEmpty')).toBeTruthy();
    fireEvent.click(screen.getByText('chat.loadEarlier'));

    await waitFor(() => {
      expect(loadTimeline).toHaveBeenLastCalledWith({
        beforeSeq: 12,
        limit: PAGINATION.TIMELINE_PAGE_SIZE,
        signal: expect.anything(),
      });
    });
    expect(await screen.findByTestId('timeline')).toBeTruthy();
  });

  it('uses a custom timeline loader and loads earlier pages', async () => {
    const loadTimeline = jest.fn().mockResolvedValue({
      rows: [{ seq: 1, kind: 'user', content: { text: 'hi' } }],
      hasMore: true,
      oldestSeq: 1,
    });

    renderViewer(
      <ReadOnlySessionViewer
        sessionId={22}
        loadTimeline={loadTimeline}
        cacheKey={['work-item-timeline', 7, 9]}
        title="Worker Session"
        roleLabel="Worker"
      />,
    );

    await waitFor(() => {
      expect(screen.getByTestId('timeline')).toBeTruthy();
    });
    expect(loadTimeline).toHaveBeenCalledWith({
      beforeSeq: undefined,
      limit: PAGINATION.TIMELINE_PAGE_SIZE,
      signal: expect.anything(),
    });
    expect(mockTimeline).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText('load-earlier'));
    await waitFor(() => {
      expect(loadTimeline).toHaveBeenCalledWith({
        beforeSeq: 1,
        limit: PAGINATION.TIMELINE_PAGE_SIZE,
        signal: expect.anything(),
      });
    });
  });

  it('shows a localized permission message when the timeline request is forbidden', async () => {
    mockTimeline.mockRejectedValue(new ApiError(403, 'Forbidden', null));

    renderViewer(<ReadOnlySessionViewer sessionId={5} />);

    expect(
      await screen.findByText('chat.readOnlyViewer.forbidden'),
    ).toBeTruthy();
    expect(screen.getByText('common.retry')).toBeTruthy();
  });
});
