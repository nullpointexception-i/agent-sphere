import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { useEffect, useState } from 'react';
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
  const ConfigProvider = ({ children }: { children?: any }) =>
    React.createElement(React.Fragment, null, children);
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
  const Input = (props: any) => {
    const {
      value,
      onChange,
      onKeyDown,
      onFocus,
      onBlur,
      placeholder,
      'aria-label': ariaLabel,
      className,
    } = props;
    return React.createElement('input', {
      value,
      onChange,
      onKeyDown,
      onFocus,
      onBlur,
      placeholder,
      'aria-label': ariaLabel,
      className,
    });
  };
  App.useApp = () => ({
    message: { success: jest.fn(), warning: jest.fn(), error: jest.fn() },
  });
  const Empty = () => React.createElement('div', { 'data-empty': 'true' });
  const Tooltip = ({ children }: { children?: any }) =>
    React.createElement(React.Fragment, null, children);
  return {
    App,
    Button,
    ConfigProvider,
    Drawer,
    Empty,
    Input,
    Popover,
    Spin,
    Tooltip,
  };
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
            React.Fragment,
            null,
            React.createElement(
              'button',
              {
                type: 'button',
                'data-testid': `open-obs-${props.variant}`,
                onClick: () => props.observability.onToggle('usage'),
              },
              'open-obs',
            ),
            React.createElement(
              'button',
              {
                type: 'button',
                'data-testid': `toggle-local-files-${props.variant}`,
                onClick: () => props.observability.onLocalFilesToggle?.(),
              },
              'toggle-local-files',
            ),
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
  BROWSER_DOCK_MIN_CHAT_WIDTH: 320,
  clampBrowserDockWidth: (value: number) => value,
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

let mockDesktopBridge: any;
jest.mock('@/utils/desktopBridge', () => ({
  getDesktopBridge: () => mockDesktopBridge,
}));

jest.mock('@/services/http', () => ({
  toErrorMessage: (_error: unknown, fallback: string) => fallback,
}));

jest.mock('@/utils/runtimeEnv', () => ({
  ...jest.requireActual('@/utils/runtimeEnv'),
  desktopOverlayClassName: (className: string) => className,
  isDesktop: () => false,
  getDesktopWindowId: () => 1,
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
let desktopTabsModule: typeof import('@/features/desktop/DesktopTabsContext');

function DesktopChatRouteHarness({
  client,
  onRouteSetter,
}: {
  client: QueryClient;
  onRouteSetter: (setter: (id: string) => void) => void;
}) {
  const [routeId, updateRouteId] = useState('1');
  useEffect(() => {
    onRouteSetter(updateRouteId);
  }, [onRouteSetter]);
  mockRouteSessionId = routeId;
  const Chat = chatModule.SessionChat;
  const { DesktopTabsProvider } = desktopTabsModule;
  return (
    <QueryClientProvider client={client}>
      <DesktopTabsProvider>
        <DesktopProbe />
        <Chat />
      </DesktopTabsProvider>
    </QueryClientProvider>
  );
}

function createMockDesktopBridge() {
  let active = 'console';
  const activeBySession: Record<string, string> = {};
  let listener:
    | ((state: {
        tabs: any[];
        activeTabId: string;
        activeTabIdBySession?: Record<string, string>;
      }) => void)
    | undefined;
  const consoleTab = {
    id: 'console',
    kind: 'CONSOLE',
    title: 'Console',
    closable: false,
  };
  const browserTab = {
    id: 'browser-1',
    kind: 'BROWSER',
    title: 'Example',
    closable: true,
    url: 'https://example.com',
    canGoBack: false,
    canGoForward: false,
    loading: false,
    sessionId: 1,
    owner: 'USER',
  };
  const browserTabB = {
    id: 'browser-2',
    kind: 'BROWSER',
    title: 'Other session',
    closable: true,
    url: 'https://example.org',
    canGoBack: false,
    canGoForward: false,
    loading: false,
    sessionId: 2,
    owner: 'USER',
  };
  const directoryTab = {
    id: 'workspace-dir',
    kind: 'LOCAL_DIRECTORY',
    title: 'workspace',
    closable: true,
    directoryId: 'dir-workspace',
    directoryName: 'workspace',
  };
  const tabs = [consoleTab, browserTab, browserTabB];
  const emit = () =>
    listener?.({
      tabs,
      activeTabId: active,
      activeTabIdBySession: { ...activeBySession },
    });
  return {
    tabs: {
      list: jest.fn(async () => tabs),
      active: jest.fn(async () => active),
      activeBySession: jest.fn(async () => ({ ...activeBySession })),
      createBrowser: jest.fn(async (options?: { sessionId?: number }) => {
        active = browserTab.id;
        activeBySession[String(options?.sessionId ?? 'global')] = browserTab.id;
        emit();
        return browserTab;
      }),
      createLocalDirectory: jest.fn(async () => null),
      openWorkspaceDirectory: jest.fn(async (sessionId?: number) => {
        if (!tabs.some((tab) => tab.id === directoryTab.id)) {
          tabs.push(directoryTab);
        }
        active = directoryTab.id;
        if (sessionId != null)
          activeBySession[String(sessionId)] = directoryTab.id;
        emit();
        return directoryTab;
      }),
      createLocalFile: jest.fn(async () => []),
      activate: jest.fn(async (id: string, sessionId?: number) => {
        active = id;
        if (id === 'console') {
          if (sessionId != null) activeBySession[String(sessionId)] = 'console';
        } else {
          const tab = tabs.find((item) => item.id === id);
          if (tab && 'sessionId' in tab && tab.sessionId != null) {
            activeBySession[String(tab.sessionId)] = id;
          } else if (sessionId != null) {
            activeBySession[String(sessionId)] = id;
          }
        }
        emit();
      }),
      close: jest.fn(async (id: string) => {
        if (active === id) {
          active = 'console';
          for (const key of Object.keys(activeBySession)) {
            if (activeBySession[key] === id) activeBySession[key] = 'console';
          }
          emit();
        }
      }),
      releaseSession: jest.fn(async () => undefined),
      __agentActivate: (sessionId: number, tabId: string) => {
        const tab = tabs.find((item) => item.id === tabId);
        if (tab) activeBySession[String(sessionId)] = tabId;
        emit();
      },
      setBrowserBounds: jest.fn(async () => undefined),
      setBrowserVisibility: jest.fn(async () => undefined),
      setBrowserOcclusion: jest.fn(async () => undefined),
      onChanged: jest.fn((callback: (state: any) => void) => {
        listener = callback;
        return () => {
          listener = undefined;
        };
      }),
    },
    browser: {
      navigate: jest.fn(async () => undefined),
      back: jest.fn(async () => undefined),
      forward: jest.fn(async () => undefined),
      reload: jest.fn(async () => undefined),
      stop: jest.fn(async () => undefined),
    },
    files: {
      url: jest.fn(async () => 'as-local-file://file/1'),
      open: jest.fn(async () => undefined),
      listDirectory: jest.fn(async () => [
        {
          name: 'notes.txt',
          path: 'notes.txt',
          isDirectory: false,
          fileId: 'file-notes',
          fileName: 'notes.txt',
          mime: 'text/plain',
          size: 10,
          lastModified: 1,
          fileKind: 'text',
        },
      ]),
      searchDirectory: jest.fn(async () => []),
    },
  };
}

function DesktopProbe() {
  const desktopTabs = desktopTabsModule.useDesktopTabs();
  return (
    <div
      data-testid="desktop-probe"
      data-enabled={String(desktopTabs.enabled)}
      data-host={desktopTabs.browserHost}
      data-active={desktopTabs.activeTabId}
    >
      <button
        type="button"
        data-testid="open-desktop-browser"
        onClick={() => void desktopTabs.createBrowserTab({ sessionId: 1 })}
      >
        browser
      </button>
      <button
        type="button"
        data-testid="claim-chat-browser"
        onClick={() => desktopTabs.setBrowserHost('chat')}
      >
        claim chat browser
      </button>
    </div>
  );
}

function renderDesktopChat() {
  const Chat = chatModule.SessionChat;
  const { DesktopTabsProvider } = desktopTabsModule;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <DesktopTabsProvider>
        <DesktopProbe />
        <Chat />
      </DesktopTabsProvider>
    </QueryClientProvider>,
  );
}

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

function renderDesktopChatWithRouteSwitch() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  let setRouteId: ((id: string) => void) | undefined;
  const view = render(
    <DesktopChatRouteHarness
      client={client}
      onRouteSetter={(setter) => {
        setRouteId = setter;
      }}
    />,
  );
  return {
    ...view,
    switchSession: async (id: number) => {
      await act(async () => {
        setRouteId?.(String(id));
        await Promise.resolve();
      });
    },
  };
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
  desktopTabsModule = require('@/features/desktop/DesktopTabsContext');
});

beforeEach(() => {
  mockDesktopBridge = undefined;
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

  test('floating sessions keep the observability toolbar and dock inside each window', async () => {
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
    ]);
    renderChat();
    await screen.findByRole('tab', { name: 'S1' });
    fireEvent.click(screen.getByTestId('open-obs-docked'));
    await screen.findByTestId('obs-dock');

    dragTabOutside('S1', 31);
    await screen.findByRole('tab', { name: 'S2' });
    dragTabOutside('S2', 32);

    await waitFor(() => {
      expect(screen.queryByTestId('obs-dock')).toBeNull();
    });
    expect(
      document.querySelector('.chat-layout [data-testid="obs-dock"]'),
    ).toBeNull();
    expect(document.querySelector('.chat-workspace-toolbar')).toBeNull();

    const s1Dialog = screen.getByRole('dialog', { name: 'S1' });
    const s2Dialog = screen.getByRole('dialog', { name: 'S2' });
    expect(within(s1Dialog).getByTestId('open-obs-floating')).toBeTruthy();
    expect(within(s2Dialog).getByTestId('open-obs-floating')).toBeTruthy();

    fireEvent.click(within(s1Dialog).getByTestId('open-obs-floating'));
    await waitFor(() => {
      expect(within(s1Dialog).getByTestId('obs-dock')).toBeTruthy();
    });
    expect(within(s2Dialog).queryByTestId('obs-dock')).toBeNull();
    expect(
      within(s1Dialog).getByTestId('obs-dock').getAttribute('data-session-id'),
    ).toBe('1');
    await waitFor(() => {
      expect(s1Dialog.style.width).toBe('760px');
    });

    const split = s1Dialog.querySelector('.chat-floating-split') as HTMLElement;
    const dock = s1Dialog.querySelector('.chat-floating-dock') as HTMLElement;
    const resizer = s1Dialog.querySelector(
      '.chat-floating-resizer',
    ) as HTMLElement;
    Object.defineProperty(split, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        width: 900,
        height: 600,
        right: 900,
        bottom: 600,
        toJSON: () => ({}),
      }),
    });
    Object.defineProperty(dock, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        x: 600,
        y: 0,
        left: 600,
        top: 0,
        width: 300,
        height: 600,
        right: 900,
        bottom: 600,
        toJSON: () => ({}),
      }),
    });
    fireEvent.pointerDown(resizer, { button: 0, clientX: 600 });
    fireEvent.pointerMove(window, { clientX: 500 });
    fireEvent.pointerUp(window);
    expect(dock.style.width).toBe('400px');

    fireEvent.click(within(s2Dialog).getByTestId('open-obs-floating'));
    await waitFor(() => {
      expect(within(s2Dialog).getByTestId('obs-dock')).toBeTruthy();
    });
    expect(within(s1Dialog).getByTestId('obs-dock')).toBeTruthy();

    // Toggling the active toolbar tab closes that window's dock.
    fireEvent.click(within(s1Dialog).getByTestId('open-obs-floating'));
    await waitFor(() => {
      expect(within(s1Dialog).queryByTestId('obs-dock')).toBeNull();
    });
    expect(within(s2Dialog).getByTestId('obs-dock')).toBeTruthy();
  });

  test('uses a full-width slide overlay for narrow floating windows', async () => {
    const key = 'agent-sphere-ui-next:workspace-v1:chat:1:9';
    seedTabs([{ id: 1, title: 'S1' }]);
    const first = renderChat();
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
    expect(screen.getByRole('dialog', { name: 'S1' })).toBeTruthy();
    const stored = JSON.parse(window.localStorage.getItem(key) || '{}') as {
      floatingWindows?: Array<{ bounds: { width: number; x: number } }>;
    };
    expect(stored.floatingWindows?.length).toBe(1);
    stored.floatingWindows![0].bounds.width = 500;
    stored.floatingWindows![0].bounds.x = 40;
    window.localStorage.setItem(key, JSON.stringify(stored));
    first.unmount();

    renderChat();
    const dialog = await screen.findByRole('dialog', { name: 'S1' });
    fireEvent.click(within(dialog).getByTestId('open-obs-floating'));
    await waitFor(() => {
      expect(within(dialog).getByTestId('obs-dock')).toBeTruthy();
    });
    expect(dialog.querySelector('.chat-floating-split')?.className).toContain(
      'is-overlay',
    );
    expect(dialog.querySelector('.chat-floating-resizer')).toBeNull();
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

  test('hosts the desktop browser inside the main chat right dock', async () => {
    window.localStorage.setItem(
      'agent-sphere-ui-next:browser-dock-width',
      '980',
    );
    mockDesktopBridge = createMockDesktopBridge();
    seedTabs([{ id: 1, title: 'S1' }]);
    renderDesktopChat();
    await screen.findByRole('tab', { name: 'S1' });
    await waitFor(() => {
      expect(
        screen.getByTestId('desktop-probe').getAttribute('data-active'),
      ).toBe('console');
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(mockDesktopBridge.tabs.onChanged).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('claim-chat-browser'));
    await waitFor(() => {
      expect(
        screen.getByTestId('desktop-probe').getAttribute('data-host'),
      ).toBe('chat');
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByTestId('desktop-probe').getAttribute('data-host')).toBe(
      'chat',
    );
    fireEvent.click(screen.getByTestId('open-desktop-browser'));
    expect(mockDesktopBridge.tabs.createBrowser).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(
        screen.getByTestId('desktop-probe').getAttribute('data-host'),
      ).toBe('chat');
      expect(
        document.querySelector('.chat-right-workspace .floating-browser-dock'),
      ).toBeTruthy();
      expect(
        document.querySelectorAll('.floating-browser-dock__tabs [role="tab"]'),
      ).toHaveLength(1);
      expect(
        document.querySelector('.floating-browser-dock__tabs-add'),
      ).toBeTruthy();
    });
    expect(screen.queryByTestId('obs-dock')).toBeNull();
    expect(
      (document.querySelector('.chat-right-workspace') as HTMLElement).style
        .width,
    ).toBe('704px');

    fireEvent.click(
      document.querySelector(
        '.floating-browser-dock__close',
      ) as HTMLButtonElement,
    );
    await waitFor(() => {
      expect(
        screen.getByTestId('desktop-probe').getAttribute('data-host'),
      ).toBe('main');
      expect(document.querySelector('.floating-browser-dock')).toBeNull();
    });
    expect(mockDesktopBridge.tabs.activate).toHaveBeenCalledWith('console', 1);
  });

  test('opens the configured desktop workspace in the local files dock', async () => {
    mockDesktopBridge = createMockDesktopBridge();
    seedTabs([{ id: 1, title: 'S1' }]);
    renderDesktopChat();
    await screen.findByRole('tab', { name: 'S1' });
    await waitFor(() => {
      expect(
        screen.getByTestId('desktop-probe').getAttribute('data-active'),
      ).toBe('console');
    });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    fireEvent.click(screen.getByTestId('toggle-local-files-docked'));
    await waitFor(() => {
      expect(
        mockDesktopBridge.tabs.openWorkspaceDirectory,
      ).toHaveBeenCalledWith(1);
      expect(
        screen.getByTestId('desktop-probe').getAttribute('data-host'),
      ).toBe('chat');
      expect(
        document.querySelector(
          '.chat-right-workspace .floating-local-files-dock',
        ),
      ).toBeTruthy();
    });
    await waitFor(() => {
      expect(
        document.querySelector('.floating-local-files-dock .desktop-directory'),
      ).toBeTruthy();
      expect(mockDesktopBridge.files.listDirectory).toHaveBeenCalledWith(
        'dir-workspace',
      );
    });

    fireEvent.click(
      document.querySelector(
        '.floating-local-files-dock__close',
      ) as HTMLButtonElement,
    );
    await waitFor(() => {
      expect(document.querySelector('.floating-local-files-dock')).toBeNull();
      expect(
        screen.getByTestId('desktop-probe').getAttribute('data-host'),
      ).toBe('main');
    });
    expect(mockDesktopBridge.tabs.activate).toHaveBeenCalledWith('console', 1);
  });

  test('caches right observability dock state per session across switches', async () => {
    mockDesktopBridge = createMockDesktopBridge();
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
    ]);
    const view = renderDesktopChatWithRouteSwitch();
    await screen.findByRole('tab', { name: 'S1' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    fireEvent.click(screen.getByTestId('open-obs-docked'));
    const dock = await screen.findByTestId('obs-dock');
    expect(dock.getAttribute('data-session-id')).toBe('1');

    await view.switchSession(2);
    await waitFor(() => {
      expect(screen.queryByTestId('obs-dock')).toBeNull();
    });

    fireEvent.click(screen.getByTestId('open-obs-docked'));
    await waitFor(() => {
      expect(
        screen.getByTestId('obs-dock').getAttribute('data-session-id'),
      ).toBe('2');
    });

    await view.switchSession(1);
    await waitFor(() => {
      expect(
        screen.getByTestId('obs-dock').getAttribute('data-session-id'),
      ).toBe('1');
    });
    await view.switchSession(2);
    await waitFor(() => {
      expect(
        screen.getByTestId('obs-dock').getAttribute('data-session-id'),
      ).toBe('2');
    });
  });

  test('does not leak local files dock across sessions', async () => {
    mockDesktopBridge = createMockDesktopBridge();
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
    ]);
    const view = renderDesktopChatWithRouteSwitch();
    await screen.findByRole('tab', { name: 'S1' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    fireEvent.click(screen.getByTestId('toggle-local-files-docked'));
    await waitFor(() => {
      expect(
        document.querySelector(
          '.chat-right-workspace .floating-local-files-dock',
        ),
      ).toBeTruthy();
    });

    await view.switchSession(2);
    await waitFor(() => {
      expect(document.querySelector('.floating-local-files-dock')).toBeNull();
    });

    await view.switchSession(1);
    await waitFor(() => {
      expect(
        document.querySelector(
          '.chat-right-workspace .floating-local-files-dock',
        ),
      ).toBeTruthy();
    });
  });

  test('keeps browser and local files docks isolated to each session', async () => {
    mockDesktopBridge = createMockDesktopBridge();
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
    ]);
    const view = renderDesktopChatWithRouteSwitch();
    await screen.findByRole('tab', { name: 'S1' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    act(() => {
      mockDesktopBridge.tabs.__agentActivate(1, 'browser-1');
    });
    await waitFor(() => {
      expect(
        document.querySelector('.chat-right-workspace .floating-browser-dock'),
      ).toBeTruthy();
    });

    await view.switchSession(2);
    await waitFor(() => {
      expect(
        document.querySelector('.chat-right-workspace .floating-browser-dock'),
      ).toBeNull();
    });
    fireEvent.click(screen.getByTestId('toggle-local-files-docked'));
    await waitFor(() => {
      expect(
        document.querySelector(
          '.chat-right-workspace .floating-local-files-dock',
        ),
      ).toBeTruthy();
      expect(document.querySelector('.floating-browser-dock')).toBeNull();
    });

    await view.switchSession(1);
    await waitFor(() => {
      expect(
        document.querySelector('.chat-right-workspace .floating-browser-dock'),
      ).toBeTruthy();
      expect(document.querySelector('.floating-local-files-dock')).toBeNull();
    });
  });

  test('auto-opens the right browser dock when an agent activates a browser tab', async () => {
    mockDesktopBridge = createMockDesktopBridge();
    seedTabs([{ id: 1, title: 'S1' }]);
    renderDesktopChat();
    await screen.findByRole('tab', { name: 'S1' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByTestId('desktop-probe').getAttribute('data-host')).toBe(
      'main',
    );

    act(() => {
      mockDesktopBridge.tabs.__agentActivate(1, 'browser-1');
    });

    await waitFor(() => {
      expect(
        screen.getByTestId('desktop-probe').getAttribute('data-host'),
      ).toBe('chat');
      expect(
        document.querySelector('.chat-right-workspace .floating-browser-dock'),
      ).toBeTruthy();
    });
  });

  test('moves the desktop browser dock with the session when dragged to a floating window', async () => {
    mockDesktopBridge = createMockDesktopBridge();
    seedTabs([{ id: 1, title: 'S1' }]);
    renderDesktopChat();
    await screen.findByRole('tab', { name: 'S1' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    fireEvent.click(screen.getByTestId('claim-chat-browser'));
    fireEvent.click(screen.getByTestId('open-desktop-browser'));
    await waitFor(() => {
      expect(
        document.querySelector('.chat-right-workspace .floating-browser-dock'),
      ).toBeTruthy();
      expect(
        screen.getByTestId('desktop-probe').getAttribute('data-host'),
      ).toBe('chat');
    });

    dragTabOutside('S1', 61);

    const dialog = await screen.findByRole('dialog', { name: 'S1' });
    await waitFor(() => {
      expect(
        screen.getByTestId('desktop-probe').getAttribute('data-host'),
      ).toBe('floating');
      expect(dialog.querySelector('.floating-browser-dock')).toBeTruthy();
      expect(
        dialog.querySelectorAll('.floating-browser-dock__tabs [role="tab"]'),
      ).toHaveLength(1);
    });
    expect(
      document.querySelector('.chat-right-workspace .floating-browser-dock'),
    ).toBeNull();
    expect(mockDesktopBridge.tabs.releaseSession).not.toHaveBeenCalled();
    expect(mockDesktopBridge.tabs.activate).not.toHaveBeenCalledWith(
      'console',
      1,
    );
  });

  test('opens a docked session in a separate window from the tab popout action', async () => {
    mockDesktopBridge = createMockDesktopBridge();
    const openSpy = jest
      .spyOn(window, 'open')
      .mockReturnValue({ focus: jest.fn() } as unknown as Window);
    seedTabs([
      { id: 1, title: 'S1' },
      { id: 2, title: 'S2' },
    ]);
    renderDesktopChat();
    await screen.findByRole('tab', { name: 'S1' });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    fireEvent.click(screen.getByTestId('open-obs-docked'));
    await screen.findByTestId('obs-dock');
    const popoutButtons = screen.getAllByRole('button', {
      name: 'chat.workspace.openInSeparateWindow',
    });
    fireEvent.click(popoutButtons[0]);

    expect(openSpy).toHaveBeenCalled();
    expect(String(openSpy.mock.calls[0][0])).toContain('/popout/');
    await waitFor(() => {
      expect(screen.queryByRole('tab', { name: 'S1' })).toBeNull();
      expect(screen.getByRole('tab', { name: 'S2' })).toBeTruthy();
    });
    expect(mockHistoryPush).toHaveBeenCalledWith('/chat/2');
    expect(mockDesktopBridge.tabs.releaseSession).not.toHaveBeenCalled();
    expect(
      JSON.parse(
        window.localStorage.getItem(
          'agent-sphere-ui-next:session-observability:1',
        ) || '{}',
      ),
    ).toMatchObject({ tabs: ['usage'], active: 'usage' });
    await waitFor(() => {
      expect(screen.queryByTestId('obs-dock')).toBeNull();
    });
    openSpy.mockRestore();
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
