import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { WorkspaceTabDescriptor } from '@/features/workspace';
import type { CollabDetailTarget } from '../collabWorkspaceAdapter';

if (typeof window.PointerEvent === 'undefined') {
  class PointerEventPolyfill extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.pointerType = init.pointerType ?? 'mouse';
    }
  }
  Object.defineProperty(window, 'PointerEvent', {
    configurable: true,
    writable: true,
    value: PointerEventPolyfill,
  });
}

const mockHistoryPush = jest.fn();
const mockI18n = {
  locale: 'en-US',
  formatMessage: ({ id, name }: { id: string; name?: string }) =>
    name ? `${id}:${name}` : id,
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockI18n,
  history: {
    push: (...args: unknown[]) => mockHistoryPush(...args),
    replace: jest.fn(),
  },
}));

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 9, username: 'alice', displayName: 'Alice' },
  }),
}));

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => 3,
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
        'conversation',
      ),
  };
});

jest.mock('../AvatarWorkspace', () => {
  const React = require('react');
  return {
    AvatarDetailTab: (props: any) =>
      React.createElement(
        'div',
        {
          'data-testid': 'avatar-detail',
          'data-agent-id': String(props.agentId ?? ''),
          'data-variant': String(props.variant ?? 'docked'),
        },
        'avatar',
      ),
    AvatarWorkspaceSidePanel: ({ agentId }: { agentId?: number }) =>
      React.createElement(
        'div',
        {
          'data-testid': 'avatar-side',
          'data-agent-id': String(agentId ?? ''),
        },
        'avatar-side',
      ),
  };
});

jest.mock('../TrainingTabContent', () => {
  const React = require('react');
  return {
    TrainingTabContent: (props: any) =>
      React.createElement(
        'div',
        {
          'data-testid': 'training-content',
          'data-agent-id': String(props.agentId ?? ''),
          'data-variant': String(props.variant ?? 'docked'),
        },
        'training',
      ),
  };
});

jest.mock('../components/ConversationDetailPanel', () => {
  const React = require('react');
  return {
    ConversationDetailPanel: ({
      conversationId,
    }: {
      conversationId?: number;
    }) =>
      React.createElement(
        'div',
        {
          'data-testid': 'conversation-side',
          'data-conversation-id': String(conversationId ?? ''),
        },
        'conversation-side',
      ),
  };
});

const { WorkspaceProvider } =
  require('@/features/workspace') as typeof import('@/features/workspace');
const { CollabRoutePageShell, CollabWorkspaceTabStrip } =
  require('../CollabWorkspace') as typeof import('../CollabWorkspace');
const {
  COLLAB_WORKSPACE_TAB_KIND,
  buildCollabAvatarTab,
  buildCollabConversationTab,
} =
  require('../collabWorkspaceAdapter') as typeof import('../collabWorkspaceAdapter');

const convTab = buildCollabConversationTab(11, 'Chat 11');
const avatarTab = buildCollabAvatarTab(5, 'Avatar 5');
const convTarget: CollabDetailTarget = {
  kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
  tabId: convTab.id,
  conversationId: 11,
};

function ShellHarness({ descriptor }: { descriptor?: WorkspaceTabDescriptor }) {
  return (
    <CollabRoutePageShell
      descriptor={descriptor}
      routeTarget={convTarget}
      renderMain={(tab) => (
        <div data-testid="collab-main" data-tab-id={tab.id}>
          {tab.title}
        </div>
      )}
      renderRight={(target) => (
        <div
          data-testid="collab-right-content"
          data-kind={target.kind}
          data-agent={String(target.agentId ?? '')}
          data-conversation={String(target.conversationId ?? '')}
        />
      )}
    />
  );
}

function renderShell(options: {
  tabs?: WorkspaceTabDescriptor[];
  activeTabId?: string;
  descriptor?: WorkspaceTabDescriptor;
}) {
  return (
    <WorkspaceProvider
      namespace="collab-test"
      tenantId={3}
      userId={9}
      persist={false}
      initialTabs={options.tabs}
      initialActiveTabId={options.activeTabId}
    >
      <ShellHarness descriptor={options.descriptor} />
    </WorkspaceProvider>
  );
}

function detachTab(container: HTMLElement, tabId: string) {
  const tab = container.querySelector(
    `.workspace-tab[data-tab-id="${tabId}"]`,
  ) as HTMLElement;
  expect(tab).toBeTruthy();
  fireEvent.contextMenu(tab);
  fireEvent.click(
    screen.getByRole('menuitem', { name: 'collab.workspace.openInNewWindow' }),
  );
}

describe('Collab workspace shell', () => {
  beforeEach(() => {
    localStorage.clear();
    mockHistoryPush.mockClear();
    HTMLElement.prototype.getBoundingClientRect = jest.fn(() => ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      width: 0,
      height: 0,
      right: 0,
      bottom: 0,
      toJSON: () => ({}),
    })) as any;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('switches between docked tabs and closes the active tab', async () => {
    mockHistoryPush.mockClear();
    const { container } = render(
      renderShell({
        tabs: [convTab, avatarTab],
        activeTabId: convTab.id,
        descriptor: convTab,
      }),
    );

    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.getByTestId('collab-main').getAttribute('data-tab-id')).toBe(
      convTab.id,
    );
    expect(
      container.querySelector('.collab-workspace-right.is-full-width'),
    ).toBeNull();

    const avatarButton = container.querySelector(
      `.workspace-tab[data-tab-id="${avatarTab.id}"] .workspace-tab__main`,
    ) as HTMLElement;
    fireEvent.click(avatarButton);
    await waitFor(() => {
      expect(
        screen.getByTestId('collab-main').getAttribute('data-tab-id'),
      ).toBe(avatarTab.id);
    });
    expect(mockHistoryPush).toHaveBeenCalledWith(
      '/collab?tab=avatars&agentId=5',
    );
    expect(
      container
        .querySelector('.workspace-tab.is-active')
        ?.getAttribute('data-tab-id'),
    ).toBe(avatarTab.id);

    const activeClose = container.querySelector(
      '.workspace-tab.is-active .workspace-tab__close',
    ) as HTMLElement;
    fireEvent.click(activeClose);
    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(1);
    });
    expect(screen.getByTestId('collab-main').getAttribute('data-tab-id')).toBe(
      convTab.id,
    );
    expect(mockHistoryPush).toHaveBeenCalledWith('/collab/11');
  });

  it('opens a docked tab in a separate window from the tab action', async () => {
    const openSpy = jest
      .spyOn(window, 'open')
      .mockReturnValue({ focus: jest.fn() } as unknown as Window);
    const { container } = render(
      renderShell({
        tabs: [convTab],
        activeTabId: convTab.id,
        descriptor: convTab,
      }),
    );
    expect(screen.getAllByRole('tab')).toHaveLength(1);

    mockHistoryPush.mockClear();
    fireEvent.click(
      screen.getByLabelText('collab.workspace.openInSeparateWindow'),
    );
    expect(openSpy).toHaveBeenCalled();
    expect(String(openSpy.mock.calls[0][0])).toContain('/popout/');
    await waitFor(() => {
      expect(screen.queryAllByRole('tab')).toHaveLength(0);
      expect(screen.queryByTestId('collab-main')).toBeNull();
    });
    expect(mockHistoryPush).toHaveBeenCalledWith('/collab');
    expect(container.querySelector('.workspace-floating-window')).toBeNull();
  });

  it('detaches conversation tabs to floating windows, fills the right workspace and toggles dimming', async () => {
    HTMLElement.prototype.getBoundingClientRect = jest.fn(() => ({
      x: 600,
      y: 100,
      left: 600,
      top: 100,
      width: 300,
      height: 500,
      right: 900,
      bottom: 600,
      toJSON: () => ({}),
    })) as any;

    const { container } = render(
      renderShell({
        tabs: [convTab],
        activeTabId: convTab.id,
        descriptor: convTab,
      }),
    );
    expect(screen.getByTestId('collab-main')).toBeTruthy();

    detachTab(container, convTab.id);
    await waitFor(() => {
      expect(document.querySelector('.workspace-floating-window')).toBeTruthy();
    });
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.queryByTestId('collab-main')).toBeNull();
    const floating = document.querySelector(
      '.workspace-floating-window',
    ) as HTMLElement;
    expect(
      within(floating)
        .getByTestId('conversation-detail')
        .getAttribute('data-conversation-id'),
    ).toBe('11');

    const rightSurface = container.querySelector(
      '.collab-workspace-right',
    ) as HTMLElement;
    expect(rightSurface.classList.contains('is-full-width')).toBe(true);
    await waitFor(() => {
      expect(rightSurface.classList.contains('is-dimmed')).toBe(true);
    });
    expect(floating.classList.contains('is-dimmed')).toBe(false);

    fireEvent.pointerDown(rightSurface);
    await waitFor(() => {
      expect(rightSurface.classList.contains('is-dimmed')).toBe(false);
    });
    expect(floating.classList.contains('is-dimmed')).toBe(true);

    fireEvent.click(
      within(floating).getByLabelText('collab.workspace.closeWindow'),
    );
    await waitFor(() => {
      expect(document.querySelector('.workspace-floating-window')).toBeNull();
    });
  });

  it('renders avatar floating windows with avatar content', async () => {
    const avatarDescriptor = avatarTab;
    const { container } = render(
      renderShell({
        tabs: [avatarTab],
        activeTabId: avatarTab.id,
        descriptor: avatarDescriptor,
      }),
    );
    detachTab(container, avatarTab.id);
    await waitFor(() => {
      expect(document.querySelector('.workspace-floating-window')).toBeTruthy();
    });
    const floating = document.querySelector(
      '.workspace-floating-window',
    ) as HTMLElement;
    const avatar = within(floating).getByTestId('avatar-detail');
    expect(avatar.getAttribute('data-agent-id')).toBe('5');
    expect(avatar.getAttribute('data-variant')).toBe('floating');
    const rightContent = container.querySelector(
      '.collab-workspace-right [data-testid="collab-right-content"]',
    ) as HTMLElement;
    expect(rightContent.getAttribute('data-kind')).toBe('collab-avatar');
    expect(rightContent.getAttribute('data-agent')).toBe('5');
  });

  it('renders the tab strip only when tabs exist', () => {
    const { container } = render(
      <WorkspaceProvider
        namespace="collab-strip-empty"
        persist={false}
        initialTabs={[]}
      >
        <CollabWorkspaceTabStrip />
      </WorkspaceProvider>,
    );
    expect(container.querySelector('.workspace-tab-strip')).toBeNull();
  });
});
