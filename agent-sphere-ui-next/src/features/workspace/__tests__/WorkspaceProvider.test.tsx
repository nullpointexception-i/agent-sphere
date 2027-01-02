import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { type ComponentProps, useContext, useEffect, useState } from 'react';
import {
  useWorkspace,
  type WorkspaceContextValue,
  WorkspaceFloatingLayer,
  WorkspaceProvider,
  WorkspaceRightWorkspaceSurface,
  type WorkspaceTabDescriptor,
  WorkspaceTabStrip,
} from '@/features/workspace';
import { workspaceStorageKey } from '@/features/workspace/workspaceModel';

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

const LABELS = {
  openInNewWindow: 'Open in new window',
  closeTab: 'Close tab',
  closeWindow: 'Close window',
  minimize: 'Minimize window',
  maximize: 'Maximize window',
  restore: 'Restore window',
  dockBack: 'Dock back',
  minimizedBar: 'Minimized windows',
  restoreWindow: 'Restore',
};

const TABS: WorkspaceTabDescriptor[] = [
  {
    id: '1',
    kind: 'session',
    title: 'Session One',
    payload: { sessionId: 1 },
    closable: true,
    detachable: true,
  },
  {
    id: '2',
    kind: 'session',
    title: 'Session Two',
    payload: { sessionId: 2 },
    closable: true,
    detachable: true,
  },
];

let workspaceApi: WorkspaceContextValue;

function Probe() {
  workspaceApi = useWorkspace();
  return null;
}

function PopupContainerProbe() {
  const config = useContext(ConfigProvider.ConfigContext);
  const [local, setLocal] = useState('false');
  useEffect(() => {
    const container = config.getPopupContainer?.();
    setLocal(
      container?.closest('.workspace-floating-window__body') ? 'true' : 'false',
    );
  }, [config]);
  return <div data-testid="popup-container-probe" data-local={local} />;
}

function Harness() {
  const workspace = useWorkspace();
  return (
    <>
      <WorkspaceTabStrip
        tabs={workspace.tabs}
        activeTabId={workspace.activeTabId}
        labels={LABELS}
        onActivate={(tab) => workspace.activateTab(tab.id)}
        onCloseTab={(tab) => workspace.closeTab(tab.id)}
      />
      <WorkspaceRightWorkspaceSurface
        data-testid="right-workspace"
        className="right-panel"
      >
        <button type="button" data-testid="right-button">
          Dock content
        </button>
      </WorkspaceRightWorkspaceSurface>
      <WorkspaceFloatingLayer
        labels={LABELS}
        renderContent={(window) => (
          <div data-testid={`content-${window.tabId}`}>
            {window.title}
            <PopupContainerProbe />
          </div>
        )}
      />
    </>
  );
}

function renderWorkspace(
  props: Partial<ComponentProps<typeof WorkspaceProvider>> = {},
) {
  return render(
    <WorkspaceProvider
      namespace="test"
      tenantId={1}
      userId="u1"
      initialTabs={TABS}
      initialActiveTabId="1"
      {...props}
    >
      <Probe />
      <Harness />
    </WorkspaceProvider>,
  );
}

function mockRect(
  element: Element | null,
  rect: { left: number; top: number; width: number; height: number },
) {
  if (!element) throw new Error('element missing');
  Object.defineProperty(element, 'getBoundingClientRect', {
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

function tabMain(title: string) {
  return screen.getByRole('tab', { name: new RegExp(title) });
}

function detach(id: string) {
  act(() => {
    workspaceApi.detachTab(id);
  });
}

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

describe('WorkspaceProvider + WorkspaceTabStrip', () => {
  test('renders tabs and activates on click', () => {
    renderWorkspace();
    expect(tabMain('Session One').getAttribute('aria-selected')).toBe('true');
    fireEvent.click(tabMain('Session Two'));
    expect(tabMain('Session Two').getAttribute('aria-selected')).toBe('true');
    expect(workspaceApi.activeTabId).toBe('2');
  });

  test('drags a tab outside the strip to create a floating window', () => {
    const onTabDetached = jest.fn();
    renderWorkspace({ onTabDetached });
    const strip = document.querySelector('.workspace-tab-strip');
    mockRect(strip, { left: 0, top: 0, width: 220, height: 48 });

    const tab = tabMain('Session One');
    fireEvent.pointerDown(tab, {
      button: 0,
      pointerId: 7,
      clientX: 40,
      clientY: 20,
    });
    fireEvent.pointerMove(window, {
      pointerId: 7,
      clientX: 60,
      clientY: 20,
    });
    expect(document.querySelector('.workspace-tab.is-dragging')).not.toBeNull();
    fireEvent.pointerUp(window, {
      pointerId: 7,
      clientX: 400,
      clientY: 300,
    });

    expect(workspaceApi.tabs.map((item) => item.id)).toEqual(['2']);
    expect(workspaceApi.floatingWindows).toHaveLength(1);
    expect(workspaceApi.floatingWindows[0].tabId).toBe('1');
    expect(screen.getByRole('dialog', { name: 'Session One' })).toBeTruthy();
    expect(screen.getByTestId('content-1')).toBeTruthy();
    expect(onTabDetached).toHaveBeenCalledTimes(1);
    expect(onTabDetached.mock.calls[0][0].id).toBe('1');
  });

  test('scopes AntD popup portals to the floating window body', () => {
    renderWorkspace();
    detach('1');
    expect(
      screen.getByTestId('popup-container-probe').getAttribute('data-local'),
    ).toBe('true');
  });

  test('pops a floating window out into a separate browser window', () => {
    const openSpy = jest.fn(() => ({ focus: jest.fn() }));
    const originalOpen = window.open;
    window.open = openSpy as unknown as typeof window.open;
    try {
      renderWorkspace();
      detach('1');
      fireEvent.click(
        screen.getByRole('button', { name: 'Open in separate window' }),
      );
      expect(openSpy).toHaveBeenCalledTimes(1);
      const openedUrl = String(
        (openSpy.mock.calls as unknown[][])[0]?.[0] ?? '',
      );
      expect(openedUrl).toMatch(/^\/popout\/[a-z0-9]+$/);
      expect(openedUrl).not.toContain('payload');
      expect(openedUrl).not.toContain('title');
      expect(openedUrl).not.toContain('Session');
      expect(workspaceApi.floatingWindows).toHaveLength(0);
    } finally {
      window.open = originalOpen;
    }
  });

  test('does not detach when pointer moves below the drag threshold', () => {
    renderWorkspace();
    const strip = document.querySelector('.workspace-tab-strip');
    mockRect(strip, { left: 0, top: 0, width: 220, height: 48 });
    const tab = tabMain('Session One');
    fireEvent.pointerDown(tab, {
      button: 0,
      pointerId: 3,
      clientX: 40,
      clientY: 20,
    });
    fireEvent.pointerMove(window, {
      pointerId: 3,
      clientX: 43,
      clientY: 20,
    });
    fireEvent.pointerUp(window, {
      pointerId: 3,
      clientX: 400,
      clientY: 300,
    });
    expect(workspaceApi.floatingWindows).toHaveLength(0);
    expect(workspaceApi.tabs).toHaveLength(2);
  });

  test('context menu opens a tab in a new window', () => {
    renderWorkspace();
    fireEvent.contextMenu(screen.getByRole('tab', { name: /Session One/ }), {
      clientX: 60,
      clientY: 30,
    });
    const item = screen.getByRole('menuitem', { name: 'Open in new window' });
    fireEvent.click(item);
    expect(screen.getByRole('dialog', { name: 'Session One' })).toBeTruthy();
    expect(workspaceApi.tabs.map((tab) => tab.id)).toEqual(['2']);
  });

  test('context menu closes the tab through provider closeTab', () => {
    renderWorkspace();
    fireEvent.contextMenu(screen.getByRole('tab', { name: /Session Two/ }), {
      clientX: 60,
      clientY: 30,
    });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close tab' }));
    expect(workspaceApi.tabs.map((tab) => tab.id)).toEqual(['1']);
  });

  test('compact viewport disables drag pop-out and marks layer compact', () => {
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 800,
    });
    renderWorkspace();
    expect(workspaceApi.compact).toBe(true);
    expect(
      document.querySelector('.workspace-floating-layer.is-compact'),
    ).not.toBeNull();
    const strip = document.querySelector('.workspace-tab-strip');
    mockRect(strip, { left: 0, top: 0, width: 220, height: 48 });
    const tab = tabMain('Session One');
    fireEvent.pointerDown(tab, {
      button: 0,
      pointerId: 1,
      clientX: 40,
      clientY: 20,
    });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 400, clientY: 300 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 400, clientY: 300 });
    expect(workspaceApi.floatingWindows).toHaveLength(0);
    let result: unknown;
    act(() => {
      result = detach('1');
    });
    expect(result).toBeUndefined();
  });
});

describe('WorkspaceFloatingWindow behaviors', () => {
  test('minimize shows minimized bar and restores on click', () => {
    renderWorkspace();
    fireEvent.contextMenu(screen.getByRole('tab', { name: /Session One/ }), {
      clientX: 60,
      clientY: 30,
    });
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Open in new window' }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Minimize window' }));
    expect(screen.queryByRole('dialog', { name: 'Session One' })).toBeNull();
    const bar = screen.getByRole('region', { name: 'Minimized windows' });
    expect(bar).toBeTruthy();
    expect(workspaceApi.floatingWindows[0].minimized).toBe(true);
    fireEvent.click(
      screen.getByRole('button', { name: 'Restore Session One' }),
    );
    expect(screen.getByRole('dialog', { name: 'Session One' })).toBeTruthy();
    expect(workspaceApi.floatingWindows[0].minimized).toBe(false);
    expect(workspaceApi.focusedSurface).toBe(
      `floating:${workspaceApi.floatingWindows[0].id}`,
    );
  });

  test('maximize toggles bounds and restore returns to original', () => {
    renderWorkspace();
    detach('1');
    const dialog = screen.getByRole('dialog', { name: 'Session One' });
    const originalLeft = dialog.style.left;
    const originalWidth = dialog.style.width;

    fireEvent.click(screen.getByRole('button', { name: 'Maximize window' }));
    expect(dialog.className).toContain('is-maximized');
    expect(dialog.style.left).toBe('12px');
    expect(dialog.style.width).toBe('1000px');

    fireEvent.click(screen.getByRole('button', { name: 'Restore window' }));
    expect(dialog.className).not.toContain('is-maximized');
    expect(dialog.style.left).toBe(originalLeft);
    expect(dialog.style.width).toBe(originalWidth);
  });

  test('dock button returns the floating window to the tab strip', () => {
    const onWindowDocked = jest.fn();
    renderWorkspace({ onWindowDocked });
    detach('1');
    fireEvent.click(screen.getByRole('button', { name: 'Dock back' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(workspaceApi.tabs.map((tab) => tab.id)).toEqual(['2', '1']);
    expect(onWindowDocked).toHaveBeenCalledTimes(1);
    expect(tabMain('Session One')).toBeTruthy();
  });

  test('close button removes the window and calls onWindowClosed', () => {
    const onWindowClosed = jest.fn();
    renderWorkspace({ onWindowClosed });
    detach('1');
    fireEvent.click(screen.getByRole('button', { name: 'Close window' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(workspaceApi.floatingWindows).toHaveLength(0);
    expect(onWindowClosed).toHaveBeenCalledTimes(1);
    expect(onWindowClosed.mock.calls[0][0].tabId).toBe('1');
    expect(workspaceApi.focusedSurface).toBe('workspace');
  });

  test('drags the titlebar to move and docks when released over the strip', () => {
    renderWorkspace();
    const strip = document.querySelector('.workspace-tab-strip');
    mockRect(strip, { left: 0, top: 0, width: 260, height: 48 });
    detach('1');
    const dialog = screen.getByRole('dialog', { name: 'Session One' });
    const startLeft = Number.parseFloat(dialog.style.left);
    const startTop = Number.parseFloat(dialog.style.top);
    const titlebar = dialog.querySelector(
      '.workspace-floating-window__titlebar',
    ) as HTMLElement;
    fireEvent.pointerDown(titlebar, {
      button: 0,
      pointerId: 2,
      clientX: 300,
      clientY: 130,
    });
    fireEvent.pointerMove(window, {
      pointerId: 2,
      clientX: 260,
      clientY: 100,
    });
    expect(Number.parseFloat(dialog.style.left)).toBeLessThan(startLeft);
    expect(Number.parseFloat(dialog.style.top)).toBeLessThan(startTop);
    fireEvent.pointerUp(window, { pointerId: 2, clientX: 260, clientY: 100 });
    expect(workspaceApi.floatingWindows).toHaveLength(1);

    fireEvent.pointerDown(titlebar, {
      button: 0,
      pointerId: 4,
      clientX: 300,
      clientY: 130,
    });
    fireEvent.pointerMove(window, {
      pointerId: 4,
      clientX: 100,
      clientY: 20,
    });
    fireEvent.pointerUp(window, { pointerId: 4, clientX: 100, clientY: 20 });
    expect(workspaceApi.floatingWindows).toHaveLength(0);
    expect(workspaceApi.tabs.map((tab) => tab.id)).toContain('1');
  });

  test('resizes from an edge with minimum size constraints', () => {
    const frameCallbacks: FrameRequestCallback[] = [];
    const rafSpy = jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((callback) => {
        frameCallbacks.push(callback);
        return frameCallbacks.length;
      });
    const cancelSpy = jest
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation(() => {});
    renderWorkspace();
    detach('1');
    const dialog = screen.getByRole('dialog', { name: 'Session One' });
    const handle = dialog.querySelector(
      '.workspace-floating-window__resize-handle[data-dir="se"]',
    ) as HTMLElement;
    expect(handle).toBeTruthy();
    const startWidth = Number.parseFloat(dialog.style.width);
    fireEvent.pointerDown(handle, {
      button: 0,
      pointerId: 9,
      clientX: 900,
      clientY: 600,
    });
    fireEvent.pointerMove(window, {
      pointerId: 9,
      clientX: 960,
      clientY: 640,
    });
    expect(frameCallbacks.length).toBeGreaterThan(0);
    act(() => {
      for (const callback of frameCallbacks) callback(16);
    });
    expect(Number.parseFloat(dialog.style.width)).toBe(startWidth + 60);
    expect(Number.parseFloat(dialog.style.height)).toBeGreaterThan(0);
    fireEvent.pointerUp(window, {
      pointerId: 9,
      clientX: 960,
      clientY: 640,
    });
    expect(workspaceApi.floatingWindows[0].bounds.width).toBe(startWidth + 60);
    rafSpy.mockRestore();
    cancelSpy.mockRestore();
  });
});

describe('Workspace focus and overlap dimming', () => {
  function mockRightWorkspaceRect(rect: {
    left: number;
    top: number;
    width: number;
    height: number;
  }) {
    const right = screen.getByTestId('right-workspace');
    mockRect(right, rect);
    act(() => {
      workspaceApi.registerRightWorkspace(right);
    });
  }

  test('dims the non-focused overlapping surface and toggles focus on click', async () => {
    renderWorkspace();
    mockRightWorkspaceRect({ left: 500, top: 100, width: 400, height: 400 });
    detach('1');
    const right = screen.getByTestId('right-workspace');
    const dialog = screen.getByRole('dialog', { name: 'Session One' });
    await waitFor(() => {
      expect(right.getAttribute('data-dimmed')).toBe('true');
    });
    expect(right.className).toContain('is-dimmed');
    expect(dialog.className).not.toContain('is-dimmed');

    fireEvent.pointerDown(right.querySelector('button') as HTMLElement);
    await waitFor(() => {
      expect(right.getAttribute('data-dimmed')).toBe('false');
    });
    expect(dialog.className).toContain('is-dimmed');

    fireEvent.pointerDown(dialog);
    await waitFor(() => {
      expect(right.getAttribute('data-dimmed')).toBe('true');
    });
    expect(dialog.className).not.toContain('is-dimmed');
  });

  test('does not dim when right workspace does not overlap floating window', async () => {
    renderWorkspace();
    mockRightWorkspaceRect({ left: 0, top: 0, width: 40, height: 40 });
    detach('1');
    const right = screen.getByTestId('right-workspace');
    const dialog = screen.getByRole('dialog', { name: 'Session One' });
    await waitFor(() => {
      expect(workspaceApi.overlapByWindow).toBeTruthy();
    });
    expect(right.getAttribute('data-dimmed')).toBe('false');
    expect(dialog.className).not.toContain('is-dimmed');
  });

  test('minimized floating windows do not count as overlapping', async () => {
    renderWorkspace();
    mockRightWorkspaceRect({ left: 500, top: 100, width: 400, height: 400 });
    detach('1');
    const right = screen.getByTestId('right-workspace');
    await waitFor(() => {
      expect(right.getAttribute('data-dimmed')).toBe('true');
    });
    act(() => {
      workspaceApi.minimizeWindow(workspaceApi.floatingWindows[0].id);
    });
    await waitFor(() => {
      expect(right.getAttribute('data-dimmed')).toBe('false');
    });
  });
});

describe('WorkspaceProvider persistence', () => {
  test('persists layout and restores it under the scoped storage key', () => {
    const key = workspaceStorageKey({
      namespace: 'chat-test',
      tenantId: 8,
      userId: 'alice',
    });
    const first = renderWorkspace({
      namespace: 'chat-test',
      tenantId: 8,
      userId: 'alice',
    });
    act(() => {
      workspaceApi.detachTab('2');
      workspaceApi.setRightWorkspaceMode('observability');
    });
    const stored = window.localStorage.getItem(key);
    expect(stored).toBeTruthy();
    const parsed = JSON.parse(stored as string);
    expect(parsed.tabs.map((tab: WorkspaceTabDescriptor) => tab.id)).toEqual([
      '1',
    ]);
    expect(parsed.floatingWindows).toHaveLength(1);
    expect(parsed.floatingWindows[0].tabId).toBe('2');
    expect(parsed.rightWorkspaceMode).toBe('observability');
    first.unmount();

    renderWorkspace({
      namespace: 'chat-test',
      tenantId: 8,
      userId: 'alice',
    });
    expect(screen.getByRole('dialog', { name: 'Session Two' })).toBeTruthy();
    expect(workspaceApi.tabs.map((tab) => tab.id)).toEqual(['1']);
    expect(workspaceApi.rightWorkspaceMode).toBe('observability');
  });

  test('supports sessionStorage only persistence when requested', () => {
    const key = workspaceStorageKey({
      namespace: 'session-ns',
      tenantId: 2,
      userId: 'bob',
    });
    const view = renderWorkspace({
      namespace: 'session-ns',
      tenantId: 2,
      userId: 'bob',
      storage: 'session',
    });
    detach('1');
    expect(window.sessionStorage.getItem(key)).toBeTruthy();
    expect(window.localStorage.getItem(key)).toBeNull();
    view.unmount();
    renderWorkspace({
      namespace: 'session-ns',
      tenantId: 2,
      userId: 'bob',
      storage: 'session',
    });
    expect(screen.getByRole('dialog', { name: 'Session One' })).toBeTruthy();
  });

  test('persist=false does not write storage', () => {
    renderWorkspace({ persist: false, namespace: 'no-persist' });
    detach('1');
    const key = workspaceStorageKey({
      namespace: 'no-persist',
      tenantId: 1,
      userId: 'u1',
    });
    expect(window.localStorage.getItem(key)).toBeNull();
  });
});

function Orphan() {
  useWorkspace();
  return null;
}

describe('useWorkspace', () => {
  test('throws outside provider', () => {
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
    expect(() => render(<Orphan />)).toThrow(
      'useWorkspace must be used inside WorkspaceProvider',
    );
    consoleError.mockRestore();
  });

  test('is available inside provider wrapper', () => {
    render(
      <WorkspaceProvider namespace="wrapper" initialTabs={TABS}>
        <Probe />
      </WorkspaceProvider>,
    );
    expect(workspaceApi.tabs).toHaveLength(2);
  });
});
