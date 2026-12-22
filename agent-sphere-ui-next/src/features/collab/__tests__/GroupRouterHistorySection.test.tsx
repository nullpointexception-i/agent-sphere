import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockGroupRouterSession = jest.fn();
const mockGroupRouterTimeline = jest.fn();
const loadTimelineSignal = new AbortController().signal;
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
    loading,
  }: {
    children?: any;
    onClick?: () => void;
    loading?: boolean;
  }) =>
    React.createElement(
      'button',
      { type: 'button', onClick },
      loading ? 'loading' : children,
    );
  return { Button };
});

jest.mock('@/services/agentSphere/im', () => ({
  imApi: {
    groupRouterSession: (...args: unknown[]) =>
      mockGroupRouterSession(...args),
    groupRouterTimeline: (...args: unknown[]) =>
      mockGroupRouterTimeline(...args),
  },
}));

jest.mock('@/features/chat/components/SessionViewerDrawer', () => {
  const React = require('react');
  return {
    SessionViewerDrawer: (props: any) =>
      props.open
        ? React.createElement(
            'div',
            {
              'data-testid': 'group-router-viewer',
              'data-session-id': String(props.sessionId ?? ''),
              'data-title': props.title,
              'data-empty-text': props.emptyTextId ?? '',
            },
            props.loadTimeline
              ? React.createElement(
                  'button',
                  {
                    type: 'button',
                    onClick: () =>
                      void props.loadTimeline({
                        beforeSeq: 10,
                        limit: 50,
                        signal: loadTimelineSignal,
                      }),
                  },
                  'load-group-timeline',
                )
              : null,
          )
        : null,
  };
});

const { GroupRouterHistorySection } =
  require('@/features/collab/components/GroupRouterHistorySection') as typeof import('@/features/collab/components/GroupRouterHistorySection');
const { ApiError } =
  require('@/services/http') as typeof import('@/services/http');

describe('GroupRouterHistorySection', () => {
  beforeEach(() => {
    mockGroupRouterSession.mockReset();
    mockGroupRouterTimeline.mockReset();
  });

  it('is hidden for members without admin role', () => {
    const { container } = render(
      <GroupRouterHistorySection canManage={false} conversationId={44} />,
    );
    expect(container.firstChild).toBeNull();
    expect(mockGroupRouterSession).not.toHaveBeenCalled();
  });

  it('looks up the GROUP_ROUTER session via the IM endpoint and opens the read-only viewer', async () => {
    mockGroupRouterSession.mockResolvedValue({
      id: 99,
      sessionType: 'GROUP_ROUTER',
      agentInstanceName: 'Group Router',
    });
    mockGroupRouterTimeline.mockResolvedValue({
      rows: [],
      hasMore: false,
    });

    render(
      <GroupRouterHistorySection
        canManage
        conversationId={44}
        groupTitle="Team chat"
      />,
    );

    fireEvent.click(screen.getByText('collab.groupRouterOpen'));

    await waitFor(() => {
      expect(mockGroupRouterSession).toHaveBeenCalledWith(44);
    });
    const viewer = await screen.findByTestId('group-router-viewer');
    expect(viewer.getAttribute('data-session-id')).toBe('99');
    expect(viewer.getAttribute('data-title')).toBe(
      'collab.groupRouterSessionTitle',
    );
    expect(viewer.getAttribute('data-empty-text')).toBe(
      'collab.groupRouterEmpty',
    );

    fireEvent.click(screen.getByText('load-group-timeline'));
    await waitFor(() => {
      expect(mockGroupRouterTimeline).toHaveBeenCalledWith(
        44,
        { beforeSeq: 10, limit: 50 },
        { signal: loadTimelineSignal },
      );
    });
  });

  it('shows the group router empty state when no routing session exists', async () => {
    mockGroupRouterSession.mockResolvedValue(null);

    render(<GroupRouterHistorySection canManage conversationId={44} />);
    fireEvent.click(screen.getByText('collab.groupRouterOpen'));

    expect(await screen.findByText('collab.groupRouterEmpty')).toBeTruthy();
    expect(screen.queryByTestId('group-router-viewer')).toBeNull();
  });

  it('handles missing conversation and permission errors gracefully', async () => {
    const { rerender } = render(
      <GroupRouterHistorySection canManage conversationId={undefined} />,
    );
    fireEvent.click(screen.getByText('collab.groupRouterOpen'));
    expect(screen.getByText('collab.groupRouterUnavailable')).toBeTruthy();
    expect(mockGroupRouterSession).not.toHaveBeenCalled();

    mockGroupRouterSession.mockRejectedValue(
      new ApiError(403, 'Forbidden', null),
    );
    rerender(<GroupRouterHistorySection canManage conversationId={44} />);
    fireEvent.click(screen.getByText('collab.groupRouterOpen'));
    expect(
      await screen.findByText('collab.groupRouterNoPermission'),
    ).toBeTruthy();
  });

  it('resets stale state when the conversation changes', async () => {
    mockGroupRouterSession.mockResolvedValue({ id: 99 });
    const { rerender } = render(
      <GroupRouterHistorySection canManage conversationId={44} />,
    );
    fireEvent.click(screen.getByText('collab.groupRouterOpen'));
    expect(await screen.findByTestId('group-router-viewer')).toBeTruthy();

    rerender(<GroupRouterHistorySection canManage conversationId={45} />);
    expect(screen.queryByTestId('group-router-viewer')).toBeNull();
  });
});
