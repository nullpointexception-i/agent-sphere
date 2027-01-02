import { fireEvent, render, screen } from '@testing-library/react';
import type { TimelineRow } from '@/models/timeline';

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
  return {
    Spin: () => React.createElement('span', { 'data-spin': 'true' }),
  };
});

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, username: 'alice', displayName: 'Alice' },
  }),
}));

jest.mock('@/components/ui/AiAvatar', () => ({ AiAvatar: () => null }));
jest.mock('@/components/ui/ChatBrandEmblem', () => ({
  ChatBrandEmblem: () => null,
}));
jest.mock('@/components/ui/UserAvatar', () => ({ UserAvatar: () => null }));

jest.mock('@/features/documents/DocumentPreviewContext', () => ({
  DocumentPreviewProvider: ({ children }: { children?: unknown }) =>
    children as never,
}));

jest.mock('@/features/chat/components/ApprovalCard', () => ({
  ApprovalCard: () => null,
}));
jest.mock('@/features/chat/components/AssistantMessage', () => ({
  AssistantMessage: () => null,
}));
jest.mock('@/features/chat/components/BackgroundJobCard', () => ({
  BackgroundJobCard: () => null,
}));
jest.mock('@/features/chat/components/ClarificationCard', () => ({
  ClarificationCard: () => null,
}));
jest.mock('@/features/chat/components/CompactionCard', () => ({
  CompactionCard: () => null,
}));
jest.mock('@/features/chat/components/MessageNavigationLadder', () => ({
  MessageNavigationLadder: () => null,
}));
jest.mock('@/features/chat/components/UserMessage', () => ({
  UserMessage: () => null,
}));
jest.mock('@/features/chat/components/ToolCard', () => {
  const React = require('react');
  return {
    ToolCard: () =>
      React.createElement('div', { 'data-testid': 'tool-row' }, 'tool row'),
  };
});

const { Timeline } =
  require('@/features/chat/components/Timeline') as typeof import('@/features/chat/components/Timeline');

const rows: TimelineRow[] = [
  {
    seq: 1,
    kind: 'tool',
    state: 'SUCCEEDED',
    content: { toolName: 'builtin_5' },
  },
];

const baseProps = {
  sessionId: 1,
  rows,
  streaming: {},
  loading: false,
  hasEarlier: true,
  loadingEarlier: false,
  onLoadEarlier: jest.fn(),
};

function scroller(container: HTMLElement): HTMLElement {
  const node = container.querySelector('.timeline-scroll');
  if (!(node instanceof HTMLElement)) {
    throw new Error('timeline scroller missing');
  }
  return node;
}

describe('Timeline auto-load earlier', () => {
  beforeEach(() => {
    baseProps.onLoadEarlier.mockReset();
  });

  it('loads once when scrolled to the top and re-arms after scrolling away', () => {
    const { container, rerender } = render(<Timeline {...baseProps} />);
    const node = scroller(container);

    expect(baseProps.onLoadEarlier).not.toHaveBeenCalled();

    fireEvent.scroll(node);
    expect(baseProps.onLoadEarlier).toHaveBeenCalledTimes(1);

    fireEvent.scroll(node);
    expect(baseProps.onLoadEarlier).toHaveBeenCalledTimes(1);

    rerender(<Timeline {...baseProps} loadingEarlier />);
    fireEvent.scroll(node);
    expect(baseProps.onLoadEarlier).toHaveBeenCalledTimes(1);

    rerender(<Timeline {...baseProps} loadingEarlier={false} />);
    fireEvent.scroll(node);
    expect(baseProps.onLoadEarlier).toHaveBeenCalledTimes(1);

    node.scrollTop = 300;
    fireEvent.scroll(node);
    node.scrollTop = 0;
    fireEvent.scroll(node);
    expect(baseProps.onLoadEarlier).toHaveBeenCalledTimes(2);
  });

  it('does not auto-load when there is no earlier page or manual button is used', () => {
    const { container, rerender } = render(
      <Timeline {...baseProps} hasEarlier={false} />,
    );
    const node = scroller(container);
    fireEvent.scroll(node);
    expect(baseProps.onLoadEarlier).not.toHaveBeenCalled();

    rerender(<Timeline {...baseProps} hasEarlier />);
    const button = screen.getByRole('button', { name: /chat.loadEarlier/i });
    fireEvent.click(button);
    expect(baseProps.onLoadEarlier).toHaveBeenCalledTimes(1);
  });
});
