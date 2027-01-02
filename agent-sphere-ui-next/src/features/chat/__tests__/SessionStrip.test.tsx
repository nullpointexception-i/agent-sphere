import { fireEvent, render, screen, waitFor } from '@testing-library/react';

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

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  getAllLocales: () => ['en-US'],
  getIntl: () => mockIntl,
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  const Popover = (props: { children?: any; content?: any; open?: boolean }) =>
    React.createElement(
      React.Fragment,
      null,
      props.children,
      props.open ? props.content : null,
    );
  const Spin = () => React.createElement('span', { 'data-spin': 'true' });
  return { Popover, Spin };
});

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      username: 'alice',
      displayName: 'Alice',
      currentTenantId: 2,
    },
  }),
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

let stripModule: typeof import('@/features/chat/components/SessionStrip');
let workspaceModule: typeof import('@/features/workspace');

const SESSIONS = [
  { id: 1, title: 'Alpha', agentInstanceId: 1 },
  { id: 2, title: 'Beta', agentInstanceId: 1 },
];
const TABS = SESSIONS.map((session) => ({
  id: String(session.id),
  kind: 'session',
  title: session.title,
  payload: {
    sessionId: session.id,
    agentInstanceId: session.agentInstanceId,
  },
  closable: true,
  detachable: true,
}));

let workspaceApi: import('@/features/workspace').WorkspaceContextValue;

function Probe() {
  workspaceApi = workspaceModule.useWorkspace();
  return null;
}

function renderStrip(
  overrides: Partial<
    import('@/features/chat/components/SessionStrip').SessionStripProps
  > = {},
) {
  const props = {
    instances: [{ id: 1, name: 'Agent One', status: 'ACTIVE' }],
    sessions: SESSIONS,
    activeSessionId: 1,
    activeInstanceId: 1,
    loadingInstances: false,
    loadingSessions: false,
    onInstanceChange: jest.fn(),
    onSelectSession: jest.fn(),
    onCloseSession: jest.fn(),
    onNewSession: jest.fn(),
    onManageInstances: jest.fn(),
    ...overrides,
  };
  const view = render(
    <workspaceModule.WorkspaceProvider
      namespace="strip-test"
      tenantId={2}
      userId={1}
      initialTabs={TABS}
      initialActiveTabId="1"
    >
      <Probe />
      <stripModule.SessionStrip {...(props as any)} />
    </workspaceModule.WorkspaceProvider>,
  );
  return Object.assign(props, { unmount: view.unmount });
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

beforeAll(() => {
  workspaceModule = require('@/features/workspace');
  stripModule = require('@/features/chat/components/SessionStrip');
});

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    value: 1024,
  });
  Object.defineProperty(window, 'innerHeight', {
    configurable: true,
    value: 768,
  });
});

describe('SessionStrip with workspace tab strip', () => {
  test('renders session tabs and selects on click', () => {
    const props = renderStrip();
    const alpha = screen.getByRole('tab', { name: 'Alpha' });
    const beta = screen.getByRole('tab', { name: 'Beta' });
    expect(alpha.getAttribute('aria-selected')).toBe('true');
    expect(beta.getAttribute('aria-selected')).toBe('false');
    fireEvent.click(beta);
    expect(props.onSelectSession).toHaveBeenCalledWith(2);
  });

  test('close button delegates to existing session close logic', () => {
    const props = renderStrip();
    const closeButtons = screen.getAllByRole('button', {
      name: 'chat.closeSession',
    });
    fireEvent.click(closeButtons[0]);
    expect(props.onCloseSession).toHaveBeenCalledWith(SESSIONS[0]);
    // Closing is business-driven; the strip itself does not mutate workspace.
    expect(workspaceApi.tabs).toHaveLength(2);
  });

  test('occludes the desktop browser while the session list panel is open', () => {
    const overlayModule =
      require('@/utils/desktopOverlay') as typeof import('@/utils/desktopOverlay');
    window.sessionStorage.setItem(
      'agent-sphere-ui-next:session-list-open',
      '1',
    );
    const props = renderStrip();
    expect(screen.getByTestId('session-list-panel')).toBeTruthy();
    expect(overlayModule.hasDesktopOverlayOcclusion()).toBe(true);
    props.unmount();
    expect(overlayModule.hasDesktopOverlayOcclusion()).toBe(false);
  });

  test('popout button delegates to the dedicated-window handler', () => {
    const onPopOutSession = jest.fn();
    renderStrip({ onPopOutSession });
    const popoutButtons = screen.getAllByRole('button', {
      name: 'chat.workspace.openInSeparateWindow',
    });
    expect(popoutButtons.length).toBe(2);
    fireEvent.click(popoutButtons[0]);
    expect(workspaceApi.tabs.map((tab) => tab.id)).toEqual(['1', '2']);
    expect(onPopOutSession).toHaveBeenCalled();
  });

  test('context menu "open in new window" detaches the tab from the strip', () => {
    renderStrip();
    fireEvent.contextMenu(screen.getByRole('tab', { name: 'Alpha' }), {
      clientX: 40,
      clientY: 20,
    });
    const item = screen.getByRole('menuitem', {
      name: 'chat.workspace.openInNewWindow',
    });
    fireEvent.click(item);
    expect(workspaceApi.tabs.map((tab) => tab.id)).toEqual(['2']);
    expect(workspaceApi.floatingWindows).toHaveLength(1);
    expect(workspaceApi.floatingWindows[0].tabId).toBe('1');
  });

  test('dragging a tab beyond the threshold and outside the strip pops it out', () => {
    renderStrip();
    mockStripRect({ left: 0, top: 0, width: 260, height: 48 });
    const alpha = screen.getByRole('tab', { name: 'Alpha' });
    fireEvent.pointerDown(alpha, {
      button: 0,
      pointerId: 11,
      clientX: 40,
      clientY: 20,
    });
    fireEvent.pointerMove(window, {
      pointerId: 11,
      clientX: 44,
      clientY: 20,
    });
    expect(document.querySelector('.workspace-tab.is-dragging')).toBeNull();
    fireEvent.pointerMove(window, {
      pointerId: 11,
      clientX: 60,
      clientY: 30,
    });
    expect(document.querySelector('.workspace-tab.is-dragging')).not.toBeNull();
    fireEvent.pointerUp(window, {
      pointerId: 11,
      clientX: 500,
      clientY: 320,
    });
    expect(workspaceApi.tabs.map((tab) => tab.id)).toEqual(['2']);
    expect(workspaceApi.floatingWindows).toHaveLength(1);
  });

  test('dragging within the strip reorders instead of detaching', async () => {
    renderStrip();
    mockStripRect({ left: 0, top: 0, width: 400, height: 48 });
    const alpha = screen.getByRole('tab', { name: 'Alpha' });
    fireEvent.pointerDown(alpha, {
      button: 0,
      pointerId: 12,
      clientX: 20,
      clientY: 20,
    });
    fireEvent.pointerMove(window, {
      pointerId: 12,
      clientX: 200,
      clientY: 20,
    });
    fireEvent.pointerUp(window, {
      pointerId: 12,
      clientX: 200,
      clientY: 20,
    });
    expect(workspaceApi.floatingWindows).toHaveLength(0);
    await waitFor(() => {
      expect(workspaceApi.tabs.map((tab) => tab.id)).toEqual(['2', '1']);
    });
  });
});
