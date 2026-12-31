import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { WorkspaceTabDescriptor } from '@/features/workspace';

const mockI18n = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockI18n,
  history: { push: jest.fn(), replace: jest.fn() },
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  const App = ({ children }: { children?: any }) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({
    message: { success: jest.fn(), error: jest.fn(), warning: jest.fn() },
    modal: { confirm: jest.fn() },
  });
  const Button = ({ children }: { children?: any }) =>
    React.createElement('button', { type: 'button' }, children);
  return { App, Button };
});

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, username: 'alice', displayName: 'Alice' },
  }),
}));

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => 2,
}));

jest.mock('@/services/agentSphere/im', () => ({
  imApi: {
    conversations: jest.fn(() =>
      Promise.resolve({
        rows: [
          { id: 1, title: 'First chat', type: 'DM' },
          { id: 2, title: 'Second chat', type: 'GROUP' },
        ],
        hasMore: false,
      }),
    ),
    conversation: jest.fn(),
    agents: jest.fn(() => Promise.resolve([])),
    markRead: jest.fn(() => Promise.resolve()),
    sendMessage: jest.fn(),
    uploadAttachment: jest.fn(),
    updateSetting: jest.fn(),
    clearHistory: jest.fn(),
    hideConversation: jest.fn(),
    createConversation: jest.fn(),
  },
}));

jest.mock('../components/ConversationListPane', () => {
  const React = require('react');
  return {
    ConversationListPane: (props: any) =>
      React.createElement(
        'div',
        {
          'data-testid': 'conversation-list',
          'data-active-id': String(props.activeId ?? ''),
        },
        'list',
      ),
  };
});

jest.mock('../components/GroupCreateModal', () => ({
  GroupCreateModal: () => null,
}));

jest.mock('../ConversationDetailPane', () => {
  const React = require('react');
  return {
    ConversationDetailPane: (props: any) =>
      React.createElement(
        'div',
        {
          'data-testid': 'conversation-detail',
          'data-conversation-id': String(props.conversationId ?? ''),
        },
        'detail',
      ),
  };
});

jest.mock('../components/ConversationDetailPanel', () => {
  const React = require('react');
  return {
    ConversationDetailPanel: ({ conversationId }: { conversationId?: number }) =>
      React.createElement(
        'div',
        {
          'data-testid': 'conversation-side',
          'data-conversation-id': String(conversationId ?? ''),
        },
        'side',
      ),
  };
});

const { WorkspaceProvider, useWorkspace } =
  require('@/features/workspace') as typeof import('@/features/workspace');
const { ConversationsTab } =
  require('../components/ConversationsTab') as typeof import('../components/ConversationsTab');

const secondTab: WorkspaceTabDescriptor = {
  id: 'collab-conversation:2',
  kind: 'collab-conversation',
  title: 'Second chat',
  payload: { conversationId: 2 },
  closable: true,
  detachable: true,
};

function DetachProbe({ tabId }: { tabId: string }) {
  const workspace = useWorkspace();
  return (
    <button
      type="button"
      data-testid="detach-probe"
      onClick={() => workspace.detachTab(tabId)}
    >
      detach
    </button>
  );
}

function renderConversations(options: {
  tabs?: WorkspaceTabDescriptor[];
  activeTabId?: string;
  activeConversationId?: number;
}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <WorkspaceProvider
        namespace="collab-conversations-test"
        persist={false}
        initialTabs={options.tabs}
        initialActiveTabId={options.activeTabId}
      >
        <ConversationsTab
          activeConversationId={options.activeConversationId}
          onSelect={jest.fn()}
          onCloseConversation={jest.fn()}
        />
        <DetachProbe tabId={secondTab.id} />
      </WorkspaceProvider>
    </QueryClientProvider>,
  );
}

describe('ConversationsTab workspace integration', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('keeps the legacy auto-selected conversation layout on the index route', async () => {
    const { container } = renderConversations({});
    await waitFor(() => {
      expect(
        screen
          .getByTestId('conversation-detail')
          .getAttribute('data-conversation-id'),
      ).toBe('1');
    });
    expect(
      screen.getByTestId('conversation-list').getAttribute('data-active-id'),
    ).toBe('1');
    expect(container.querySelector('.collab-workspace-right')).toBeNull();
  });

  it('shows tabs content and right panel for docked conversations, then full-width panel after detaching the last tab', async () => {
    const { container } = renderConversations({
      tabs: [secondTab],
      activeTabId: secondTab.id,
      activeConversationId: 2,
    });
    await waitFor(() => {
      expect(
        screen
          .getByTestId('conversation-detail')
          .getAttribute('data-conversation-id'),
      ).toBe('2');
    });
    const rightSurface = container.querySelector(
      '.collab-workspace-right',
    ) as HTMLElement;
    expect(rightSurface).toBeTruthy();
    expect(rightSurface.classList.contains('is-full-width')).toBe(false);
    expect(
      rightSurface
        .querySelector('[data-testid="conversation-side"]')
        ?.getAttribute('data-conversation-id'),
    ).toBe('2');

    fireEvent.click(screen.getByTestId('detach-probe'));
    await waitFor(() => {
      expect(screen.queryByTestId('conversation-detail')).toBeNull();
    });
    const fullWidthRight = container.querySelector(
      '.collab-workspace-right',
    ) as HTMLElement;
    expect(fullWidthRight.classList.contains('is-full-width')).toBe(true);
    expect(
      fullWidthRight
        .querySelector('[data-testid="conversation-side"]')
        ?.getAttribute('data-conversation-id'),
    ).toBe('2');
  });
});
