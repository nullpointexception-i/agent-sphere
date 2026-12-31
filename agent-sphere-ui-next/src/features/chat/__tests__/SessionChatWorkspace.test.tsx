import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { UI_STORAGE_KEYS } from '@/constants/ui';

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

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockHistoryPush = jest.fn();
const mockHistoryReplace = jest.fn();
let mockRouteSessionId: string | undefined = '1';
const mockSessionGet = jest.fn();

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  useParams: () => ({ sessionId: mockRouteSessionId }),
  history: {
    push: (...args: unknown[]) => mockHistoryPush(...args),
    replace: (...args: unknown[]) => mockHistoryReplace(...args),
  },
  getAllLocales: () => ['en-US'],
  getIntl: () => mockIntl,
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  const App = ({ children }: { children?: any }) =>
    React.createElement(React.Fragment, null, children);
  App.useApp = () => ({
    message: {
      success: jest.fn(),
      warning: jest.fn(),
      error: jest.fn(),
    },
  });
  const Button = ({
    children,
    onClick,
  }: {
    children?: any;
    onClick?: () => void;
  }) => React.createElement('button', { type: 'button', onClick }, children);
  const Drawer = ({ open, children }: { open?: boolean; children?: any }) =>
    open
      ? React.createElement('div', { 'data-testid': 'dock-drawer' }, children)
      : null;
  const Popover = ({
    children,
    content,
    open,
  }: {
    children?: any;
    content?: any;
    open?: boolean;
  }) =>
    React.createElement(React.Fragment, null, children, open ? content : null);
  const Spin = () => React.createElement('span', { 'data-spin': 'true' });
  return { App, Button, Drawer, Popover, Spin };
});

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 9,
      username: 'alice',
      displayName: 'Alice',
      currentTenantId: 1,
    },
    tenantEpoch: 1,
  }),
}));

jest.mock('@/hooks/useTenantId', () => ({
  useTenantId: () => 1,
}));

jest.mock('@/features/chat/hooks/useMediaQuery', () => ({
  useMediaQuery: () => false,
}));

jest.mock('@/components/ui/UserAvatar', () => {
  const React = require('react');
  return {
    UserAvatar: () => React.createElement('span', { 'data-avatar': 'true' }),
  };
});

jest.mock('@/features/chat/components/SessionListPanel', () => {
  const React = require('react');
  return {
    SessionListPanel: () =>
      React.createElement('div', { 'data-testid': 'session-list-panel' }),
  };
});

jest.mock('@/features/chat/components/SessionConversationView', () => {
  const React = require('react');
  const SessionConversationView = (props: any) =>
    React.createElement(
      'div',
      {
        'data-testid': 'conversation-view',
        'data-variant': props.variant,
        'data-session-id': String(props.sessionId ?? ''),
        'data-instance-id': String(props.instanceId ?? ''),
      },
      props.observability
        ? React.createElement(
            'button',
            {
              type: 'button',
              'data-testid': `open-obs-${props.variant}`,
              onClick: () => props.observability.onToggle('usage'),
            },
            'open-obs',
          )
        : null,
    );
  return { SessionConversationView };
});

jest.mock('@/features/chat/components/ObservabilityDock', () => {
  const React = require('react');
  const ObservabilityDock = (props: any) =>
    React.createElement('div', {
      'data-testid': 'obs-dock',
      'data-session-id': String(props.sessionId),
      'data-fill': String(Boolean(props.fill)),
      'data-tabs': props.tabs.join(','),
    });
  return { ObservabilityDock };
});

jest.mock('@/features/chat/chatSurface', () => ({
  buildSessionPath: (base: string, id: number) => `${base}/${id}`,
  CHAT_SURFACE_BASE_PATH: { console: '/chat', minimal: '/chat-lite' },
  normalizeChatBasePath: (path?: string) => path || '/chat',
}));

jest.mock('@/features/chat/model', () => ({
  clampDockWidth: (value: number) => value,
  parsePositiveInt: (raw: unknown) => {
    const value = Number(raw);
    return raw != null && raw !== '' && Number.isFinite(value) && value > 0
      ? value
      : undefined;
  },
}));

jest.mock('@/features/chat/routeSession', () => ({
  shouldFallbackToChatOnSessionError: () => false,
}));

jest.mock('@/features/instances/chatQueries', () => ({
  fetchPersonalChatInstances: async () => [
    { id: 1, name: 'Agent One', status: 'ACTIVE' },
  ],
  fetchPersonalModelRoutes: async () => [
    { id: 11, modelName: 'model-one', providerName: 'provider' },
  ],
}));

jest.mock('@/features/instances/model', () => ({
  filterPersonalChatInstances: (rows: any[]) => rows,
  buildPersonalInstanceSubtitles: () => ({ 1: 'Agent subtitle' }),
}));

jest.mock('@/features/instances/queryKeys', () => ({
  instanceQueryKeys: {
    all: (tenantId: number) => ['tenant', tenantId, 'instances'],
  },
}));

jest.mock('@/services/agentSphere/sessions', () => ({
  sessionApi: {
    get: (...args: unknown[]) => mockSessionGet(...args),
    close: jest.fn(),
    batchClose: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
  },
}));

jest.mock('@/services/agentSphere/applications', () => ({
  applicationApi: {
    sceneDetail: jest.fn(),
    detail: jest.fn(),
  },
}));

jest.mock('@/services/http', () => ({
  toErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

jest.mock('@/utils/runtimeEnv', () => ({
  desktopOverlayClassName: (className: string) => className,
}));

jest.mock('@/constants/routes', () => ({
  ROUTES: {
    CHAT: '/chat',
    INSTANCES: '/instances',
    APP_SCENE_CHAT: (appKey: string, sceneId: number) =>
      `/apps/${appKey}/scenes/${sceneId}/chat`,
  },
}));

let chatModule: typeof import('@/features/chat/SessionChat');

function seedTabs(tabs: Array<{ id: number; title: string }>) {
  window.sessionStorage.setItem(
    UI_STORAGE_KEYS.OPEN_SESSION_TABS,
    JSON.stringify(
      tabs.map((tab) => ({
        ...tab,
        agentInstanceId: 1,
      })),
    ),
  );
}

function renderChat() {
  const Chat = chatModule.SessionChat;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <Chat />
    </QueryClientProvider>,
  );
}

function mockStripRect(rect: {
  left: number;
  top: number;
  width: number;
  height: number;
}) {
  const strip = document.querySelector('.workspace-tab-strip');
  if (!strip) throw new Error('strip missing');
  Object.defineProperty(strip, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      ...rect,
      x: rect.left,
      y: rect.top,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      toJSON: () => rect,
    }),
  });
}

function workspaceDialog(title: string) {
  return screen.getByRole('dialog', { name: title });
}

function dragTabOutside(title: string, pointerId: number) {
  mockStripRect({ left: 0, top: 0, width: 260, height: 48 });
  const tab = screen.getByRole('tab', { name: new RegExp(title) });
  fireEvent.pointerDown(tab, {
    button: 0,
    pointerId,
    clientX: 40,
    clientY: 20,
  });
  fireEvent.pointerMove(window, {
    pointerId,
    clientX: 70,
    clientY: 30,
  });
  fireEvent.pointerUp(window, {
    pointerId,
    clientX: 520,
    clientY: 330,
  });
}

beforeAll(() => {
  chatModule = require('@/features/chat/SessionChat');
});

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  mockHistoryPush.mockReset();
  mockHistoryReplace.mockReset();
  mockSessionGet.mockReset();
  mockSessionGet.mockImplementation(async (id: number) => ({
    id,
    title: `S${id}`,
    agentInstanceId: 1,
    sessionType: 'CHAT',
  }));
  mockRouteSessionId = '1';
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: 1024,
  });
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: 768,
  });
});

describe('SessionChat workspace integration', () => {
  test('renders docked session by default and drags active session to floating window', async () => {
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
    ]);
    renderChat();
    await screen.findByRole('tab', { name: 'S1' });
    await screen.findByRole('tab', { name: 'S2' });
    const layout = document.querySelector('.chat-layout');
    expect(layout?.className).not.toContain('full-width');
    const docked = document.querySelector(
      '.chat-layout [data-testid="conversation-view"]',
    );
    expect(docked?.getAttribute('data-variant')).toBe('docked');
    expect(docked?.getAttribute('data-session-id')).toBe('1');

    dragTabOutside('S1', 21);

    expect(mockHistoryPush).toHaveBeenCalledWith('/chat/2');
    expect(screen.queryByRole('tab', { name: 'S1' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'S2' })).toBeTruthy();
    const dialog = screen.getByRole('dialog', { name: 'S1' });
    const floatingView = within(dialog).getByTestId('conversation-view');
    expect(floatingView.getAttribute('data-variant')).toBe('floating');
    expect(floatingView.getAttribute('data-session-id')).toBe('1');
    expect(floatingView.getAttribute('data-instance-id')).toBe('1');
  });

  test('detaching a middle active tab selects the next docked session', async () => {
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
      { id: 3, title: 'S3' },
    ]);
    mockRouteSessionId = '2';
    renderChat();
    await screen.findByRole('tab', { name: 'S2' });
    dragTabOutside('S2', 51);
    expect(mockHistoryPush).toHaveBeenCalledWith('/chat/3');
    expect(workspaceDialog('S2')).toBeTruthy();
  });

  test('context menu opens active tab in new window, dock back, and close floating window', async () => {
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
    ]);
    renderChat();
    await screen.findByRole('tab', { name: 'S1' });

    fireEvent.contextMenu(screen.getByRole('tab', { name: 'S1' }), {
      clientX: 40,
      clientY: 20,
    });
    fireEvent.click(
      screen.getByRole('menuitem', {
        name: 'chat.workspace.openInNewWindow',
      }),
    );
    expect(mockHistoryPush).toHaveBeenCalledWith('/chat/2');
    let dialog = screen.getByRole('dialog', { name: 'S1' });
    expect(dialog).toBeTruthy();

    // Dock back to the tab strip.
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: 'chat.workspace.dockBack',
      }),
    );
    expect(screen.queryByRole('dialog', { name: 'S1' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'S1' })).toBeTruthy();

    // Detach again and close the floating window: open tabs storage is updated.
    fireEvent.contextMenu(screen.getByRole('tab', { name: 'S1' }), {
      clientX: 40,
      clientY: 20,
    });
    fireEvent.click(
      screen.getByRole('menuitem', {
        name: 'chat.workspace.openInNewWindow',
      }),
    );
    dialog = screen.getByRole('dialog', { name: 'S1' });
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: 'chat.workspace.closeWindow',
      }),
    );
    expect(screen.queryByRole('dialog', { name: 'S1' })).toBeNull();
    const stored = JSON.parse(
      window.sessionStorage.getItem(UI_STORAGE_KEYS.OPEN_SESSION_TABS) || '[]',
    );
    expect(stored.map((tab: { id: number }) => tab.id)).toEqual([2]);
  });

  test('dragging all docked sessions out makes the observability dock full width', async () => {
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
    ]);
    renderChat();
    await screen.findByRole('tab', { name: 'S1' });
    fireEvent.click(screen.getByTestId('open-obs-docked'));
    await screen.findByTestId('obs-dock');
    expect(document.querySelector('.chat-layout')?.className).not.toContain(
      'full-width',
    );
    expect(screen.getByTestId('obs-dock').getAttribute('data-fill')).toBe(
      'false',
    );
    expect(document.querySelector('.obs-resizer')).not.toBeNull();

    dragTabOutside('S1', 31);
    await screen.findByRole('tab', { name: 'S2' });
    dragTabOutside('S2', 32);

    await waitFor(() => {
      expect(document.querySelector('.chat-layout')?.className).toContain(
        'full-width',
      );
    });
    expect(
      document.querySelector('.chat-layout [data-variant="docked"]'),
    ).toBeNull();
    expect(
      document.querySelector('.chat-layout [data-testid="obs-dock"]'),
    ).toBeTruthy();
    expect(screen.getByTestId('obs-dock').getAttribute('data-fill')).toBe(
      'true',
    );
    expect(document.querySelector('.obs-resizer')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'S1' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'S2' })).toBeTruthy();
    const s2Dialog = screen.getByRole('dialog', { name: 'S2' });
    expect(
      within(s2Dialog)
        .getByTestId('conversation-view')
        .getAttribute('data-session-id'),
    ).toBe('2');
  });

  test('overlap focus toggles dimming between floating window and right workspace', async () => {
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
    ]);
    renderChat();
    await screen.findByRole('tab', { name: 'S1' });
    fireEvent.click(screen.getByTestId('open-obs-docked'));
    await screen.findByTestId('obs-dock');
    const rightWorkspace = document.querySelector(
      '.chat-right-workspace',
    ) as HTMLElement;
    expect(rightWorkspace).toBeTruthy();
    Object.defineProperty(rightWorkspace, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        x: 500,
        y: 100,
        left: 500,
        top: 100,
        width: 400,
        height: 400,
        right: 900,
        bottom: 500,
        toJSON: () => ({}),
      }),
    });
    fireEvent(window, new Event('resize'));

    // Detach non-active session S2; new floating window takes focus.
    dragTabOutside('S2', 41);
    const dialog = screen.getByRole('dialog', { name: 'S2' });
    await waitFor(() => {
      expect(rightWorkspace.getAttribute('data-dimmed')).toBe('true');
    });
    expect(rightWorkspace.className).toContain('is-dimmed');
    expect(dialog.className).not.toContain('is-dimmed');

    // Clicking the right workspace switches focus and dims the floating window.
    fireEvent.pointerDown(within(rightWorkspace).getByTestId('obs-dock'));
    await waitFor(() => {
      expect(rightWorkspace.getAttribute('data-dimmed')).toBe('false');
    });
    expect(dialog.className).toContain('is-dimmed');

    // Clicking the floating window switches focus back.
    fireEvent.pointerDown(dialog);
    await waitFor(() => {
      expect(rightWorkspace.getAttribute('data-dimmed')).toBe('true');
    });
    expect(dialog.className).not.toContain('is-dimmed');
  });

  test('persisted workspace layout restores floating windows on remount', async () => {
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
    ]);
    const first = renderChat();
    await screen.findByRole('tab', { name: 'S1' });
    fireEvent.contextMenu(screen.getByRole('tab', { name: 'S2' }), {
      clientX: 40,
      clientY: 20,
    });
    fireEvent.click(
      screen.getByRole('menuitem', {
        name: 'chat.workspace.openInNewWindow',
      }),
    );
    expect(screen.getByRole('dialog', { name: 'S2' })).toBeTruthy();
    first.unmount();

    renderChat();
    expect(await screen.findByRole('dialog', { name: 'S2' })).toBeTruthy();
    expect(await screen.findByRole('tab', { name: 'S1' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'S2' })).toBeNull();
  });
});
