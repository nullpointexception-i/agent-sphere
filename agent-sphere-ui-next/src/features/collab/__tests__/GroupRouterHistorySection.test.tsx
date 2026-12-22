import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const mockSessionList = jest.fn();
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

jest.mock('@/services/agentSphere/sessions', () => ({
  sessionApi: {
    list: (...args: unknown[]) => mockSessionList(...args),
  },
}));

jest.mock('@/features/chat/components/SessionViewerDrawer', () => {
  const React = require('react');
  return {
    SessionViewerDrawer: (props: any) =>
      props.open
        ? React.createElement('div', {
            'data-testid': 'group-router-viewer',
            'data-session-id': String(props.sessionId ?? ''),
            'data-title': props.title,
            'data-empty-text': props.emptyTextId ?? '',
          })
        : null,
  };
});

const { GroupRouterHistorySection } =
  require('@/features/collab/components/GroupRouterHistorySection') as typeof import('@/features/collab/components/GroupRouterHistorySection');
const { ApiError } =
  require('@/services/http') as typeof import('@/services/http');

describe('GroupRouterHistorySection', () => {
  beforeEach(() => {
    mockSessionList.mockReset();
  });

  it('is hidden for members without admin role', () => {
    const { container } = render(
      <GroupRouterHistorySection canManage={false} threadId={44} />,
    );
    expect(container.firstChild).toBeNull();
    expect(mockSessionList).not.toHaveBeenCalled();
  });

  it('looks up the GROUP_ROUTER session and opens the read-only viewer', async () => {
    mockSessionList.mockResolvedValue([
      { id: 1, sessionType: 'CONSOLE' },
      {
        id: 99,
        sessionType: 'GROUP_ROUTER',
        agentInstanceName: 'Group Router',
      },
    ]);

    render(
      <GroupRouterHistorySection
        canManage
        threadId={44}
        groupTitle="Team chat"
      />,
    );

    fireEvent.click(screen.getByText('collab.groupRouterOpen'));

    await waitFor(() => {
      expect(mockSessionList).toHaveBeenCalledWith({
        scope: 'GROUP',
        threadId: 44,
        limit: 10,
      });
    });
    const viewer = await screen.findByTestId('group-router-viewer');
    expect(viewer.getAttribute('data-session-id')).toBe('99');
    expect(viewer.getAttribute('data-title')).toBe(
      'collab.groupRouterSessionTitle',
    );
    expect(viewer.getAttribute('data-empty-text')).toBe(
      'collab.groupRouterEmpty',
    );
  });

  it('shows the group router empty state when no routing session exists', async () => {
    mockSessionList.mockResolvedValue([{ id: 1, sessionType: 'CONSOLE' }]);

    render(<GroupRouterHistorySection canManage threadId={44} />);
    fireEvent.click(screen.getByText('collab.groupRouterOpen'));

    expect(await screen.findByText('collab.groupRouterEmpty')).toBeTruthy();
    expect(screen.queryByTestId('group-router-viewer')).toBeNull();
  });

  it('handles missing thread and permission errors gracefully', async () => {
    const { rerender } = render(
      <GroupRouterHistorySection canManage threadId={undefined} />,
    );
    fireEvent.click(screen.getByText('collab.groupRouterOpen'));
    expect(screen.getByText('collab.groupRouterUnavailable')).toBeTruthy();
    expect(mockSessionList).not.toHaveBeenCalled();

    mockSessionList.mockRejectedValue(new ApiError(403, 'Forbidden', null));
    rerender(<GroupRouterHistorySection canManage threadId={44} />);
    fireEvent.click(screen.getByText('collab.groupRouterOpen'));
    expect(
      await screen.findByText('collab.groupRouterNoPermission'),
    ).toBeTruthy();
  });
});
