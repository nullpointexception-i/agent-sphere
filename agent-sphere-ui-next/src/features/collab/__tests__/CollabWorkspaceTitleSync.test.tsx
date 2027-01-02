import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import type { WorkspaceTabDescriptor } from '@/features/workspace';

const mockConversation = jest.fn();

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => 2,
}));

jest.mock('@/services/agentSphere/im', () => ({
  imApi: {
    conversation: (...args: unknown[]) => mockConversation(...args),
  },
}));

const { useWorkspace, WorkspaceProvider } =
  require('@/features/workspace') as typeof import('@/features/workspace');
const { CollabWorkspaceTitleSync, pendingConversationTabTitles } =
  require('../CollabWorkspaceTitleSync') as typeof import('../CollabWorkspaceTitleSync');
const { COLLAB_WORKSPACE_TAB_KIND } =
  require('../collabWorkspaceAdapter') as typeof import('../collabWorkspaceAdapter');

function conversationTab(
  conversationId: number,
  title: string,
): WorkspaceTabDescriptor {
  return {
    id: `collab-conversation:${conversationId}`,
    kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
    title,
    payload: { conversationId },
    closable: true,
    detachable: true,
  };
}

function Probe() {
  const workspace = useWorkspace();
  return (
    <div>
      <span data-testid="active-tab">{workspace.activeTabId ?? ''}</span>
      {workspace.tabs.map((tab) => (
        <span key={tab.id} data-testid={`tab-${tab.id}`}>
          {tab.title}
        </span>
      ))}
    </div>
  );
}

describe('CollabWorkspaceTitleSync', () => {
  beforeEach(() => {
    localStorage.clear();
    mockConversation.mockReset();
  });

  it('collects only placeholder conversation tabs from docked and floating entries', () => {
    const tabs = [
      conversationTab(52, '#52'),
      conversationTab(66, 'Project Group'),
      conversationTab(77, ''),
      { ...conversationTab(88, '#88'), kind: 'other-kind' },
    ];
    const floatingWindows = [
      {
        tabId: 'collab-conversation:52',
        kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
        title: '#52',
        payload: { conversationId: 52 },
      },
      {
        tabId: 'collab-conversation:99',
        kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
        title: '#99',
        payload: { conversationId: 99 },
      },
    ];

    expect(pendingConversationTabTitles(tabs, floatingWindows)).toEqual([
      { tabId: 'collab-conversation:52', conversationId: 52, title: '#52' },
      { tabId: 'collab-conversation:77', conversationId: 77, title: '' },
      {
        tabId: 'collab-conversation:99',
        conversationId: 99,
        title: '#99',
      },
    ]);
  });

  it('resolves placeholder titles in the background without changing the active tab', async () => {
    mockConversation.mockImplementation(async (conversationId: number) => {
      if (conversationId === 52) {
        return { id: 52, title: 'Weekly Sync' };
      }
      return { id: 66, displayName: 'Engineering Group' };
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <WorkspaceProvider
          namespace="collab-title-sync-test"
          tenantId={2}
          userId={9}
          persist={false}
          initialTabs={[
            conversationTab(70, 'Current Chat'),
            conversationTab(52, '#52'),
            conversationTab(66, '#66'),
          ]}
          initialActiveTabId="collab-conversation:70"
        >
          <CollabWorkspaceTitleSync />
          <Probe />
        </WorkspaceProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('tab-collab-conversation:52').textContent).toBe(
        'Weekly Sync',
      );
      expect(screen.getByTestId('tab-collab-conversation:66').textContent).toBe(
        'Engineering Group',
      );
    });
    expect(mockConversation).toHaveBeenCalledTimes(2);
    expect(mockConversation).toHaveBeenCalledWith(52);
    expect(mockConversation).toHaveBeenCalledWith(66);
    expect(screen.getByTestId('tab-collab-conversation:70').textContent).toBe(
      'Current Chat',
    );
    expect(screen.getByTestId('active-tab').textContent).toBe(
      'collab-conversation:70',
    );
  });
});
