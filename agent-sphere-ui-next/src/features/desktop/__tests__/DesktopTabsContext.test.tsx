import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

const browserTab = {
  id: 'agent-tab',
  kind: 'BROWSER',
  title: 'Example',
  closable: true,
  url: 'https://example.com',
};

const directoryTab = {
  id: 'dir-tab',
  kind: 'LOCAL_DIRECTORY',
  title: 'Docs',
  closable: true,
  directoryId: 'dir-1',
  directoryName: 'Docs',
};

let emitTabs:
  | ((state: {
      tabs: any[];
      activeTabId: string;
      activeTabIdBySession?: Record<string, string>;
    }) => void)
  | undefined;

const mockTabs = [
  { id: 'console', kind: 'CONSOLE', title: 'Console', closable: false },
  browserTab,
  directoryTab,
];

const mockBridge = {
  tabs: {
    list: jest.fn(async () => mockTabs),
    active: jest.fn(async () => 'agent-tab'),
    createBrowser: jest.fn(async () => ({
      id: 'new-tab',
      kind: 'BROWSER',
      title: 'New tab',
      closable: true,
    })),
    createLocalFile: jest.fn(async () => []),
    createLocalDirectory: jest.fn(async () => directoryTab),
    openWorkspaceDirectory: jest.fn(async () => directoryTab),
    activate: jest.fn(async (tabId: string) => {
      emitTabs?.({ tabs: mockTabs, activeTabId: tabId });
    }),
    close: jest.fn(async () => undefined),
    releaseSession: jest.fn(async () => undefined),
    setBrowserBounds: jest.fn(async () => undefined),
    setBrowserVisibility: jest.fn(async () => undefined),
    setBrowserOcclusion: jest.fn(async () => undefined),
    onChanged: jest.fn((callback: (state: any) => void) => {
      emitTabs = callback;
      return () => {
        emitTabs = undefined;
      };
    }),
  },
  browser: {},
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  getIntl: () => mockIntl,
  getAllLocales: () => ['en-US'],
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => ({
  App: {
    useApp: () => ({
      message: { error: jest.fn(), warning: jest.fn() },
    }),
  },
}));

jest.mock('@/utils/desktopBridge', () => ({
  getDesktopBridge: () => mockBridge,
}));

let tabsContextModule: typeof import('@/features/desktop/DesktopTabsContext');
let overlayModule: typeof import('@/utils/desktopOverlay');

describe('DesktopTabsProvider', () => {
  beforeAll(() => {
    tabsContextModule = require('@/features/desktop/DesktopTabsContext');
    overlayModule = require('@/utils/desktopOverlay');
  });

  afterEach(() => {
    overlayModule.setDesktopOverlayOcclusion(
      overlayModule.DESKTOP_OVERLAY_SOURCE.IMAGE_LIGHTBOX,
      false,
    );
  });

  const wrapper = ({ children }: { children: ReactNode }) => (
    <tabsContextModule.DesktopTabsProvider>
      {children}
    </tabsContextModule.DesktopTabsProvider>
  );

  it('loads desktop tabs and exposes the active browser tab', async () => {
    const { result } = renderHook(() => tabsContextModule.useDesktopTabs(), {
      wrapper,
    });

    await waitFor(() => {
      expect(result.current.enabled).toBe(true);
      expect(result.current.activeTabId).toBe('agent-tab');
    });
    expect(result.current.tabs).toHaveLength(3);
    expect(result.current.activeTab?.id).toBe('agent-tab');
    expect(result.current.activeBrowserTab?.id).toBe('agent-tab');
    expect(result.current.browserSplitActive).toBe(true);
    expect(mockBridge.tabs.setBrowserVisibility).toHaveBeenCalledWith(true);
  });

  it('collapses the console via showConsole and hides the native view', async () => {
    const { result } = renderHook(() => tabsContextModule.useDesktopTabs(), {
      wrapper,
    });
    await waitFor(() => expect(result.current.activeTabId).toBe('agent-tab'));

    await act(async () => {
      await result.current.showConsole();
    });

    expect(mockBridge.tabs.activate).toHaveBeenCalledWith('console');
    await waitFor(() => {
      expect(result.current.activeTabId).toBe('console');
      expect(result.current.browserSplitActive).toBe(false);
    });
    expect(mockBridge.tabs.setBrowserVisibility).toHaveBeenLastCalledWith(
      false,
    );
  });

  it('forwards tab creation, local openers, activation, closing and collapse state', async () => {
    const { result } = renderHook(() => tabsContextModule.useDesktopTabs(), {
      wrapper,
    });
    await waitFor(() => expect(result.current.enabled).toBe(true));

    await act(async () => {
      const created = await result.current.createBrowserTab();
      expect(created?.id).toBe('new-tab');
      await result.current.createLocalDirectory();
      await result.current.openWorkspaceDirectory(7);
      await result.current.createLocalFile();
      await result.current.activateTab('dir-tab');
      await result.current.closeTab('agent-tab');
    });

    expect(mockBridge.tabs.createBrowser).toHaveBeenCalledTimes(1);
    expect(mockBridge.tabs.createLocalDirectory).toHaveBeenCalledTimes(1);
    expect(mockBridge.tabs.openWorkspaceDirectory).toHaveBeenCalledWith(7);
    expect(mockBridge.tabs.createLocalFile).toHaveBeenCalledTimes(1);
    expect(mockBridge.tabs.activate).toHaveBeenCalledWith('dir-tab');
    expect(mockBridge.tabs.close).toHaveBeenCalledWith('agent-tab');

    act(() => {
      result.current.setConsoleCollapsed(true);
    });
    expect(result.current.consoleCollapsed).toBe(true);
  });

  it('hides and restores the native view through occlusion and notifies browser listeners', async () => {
    const { result } = renderHook(() => tabsContextModule.useDesktopTabs(), {
      wrapper,
    });
    await waitFor(() => expect(result.current.enabled).toBe(true));

    const listener = jest.fn();
    let unsubscribe: (() => void) | undefined;
    act(() => {
      unsubscribe = result.current.onBrowserActivated(listener);
    });

    await act(async () => {
      await result.current.setBrowserOcclusion(true);
    });
    expect(mockBridge.tabs.setBrowserOcclusion).toHaveBeenCalledWith(true);
    expect(result.current.browserOccluded).toBe(true);

    await act(async () => {
      await result.current.setBrowserOcclusion(false);
    });
    expect(mockBridge.tabs.setBrowserOcclusion).toHaveBeenLastCalledWith(false);
    expect(result.current.browserOccluded).toBe(false);

    act(() => {
      overlayModule.setDesktopOverlayOcclusion(
        overlayModule.DESKTOP_OVERLAY_SOURCE.IMAGE_LIGHTBOX,
        true,
      );
    });
    await waitFor(() => {
      expect(result.current.browserOccluded).toBe(true);
    });
    expect(mockBridge.tabs.setBrowserOcclusion).toHaveBeenLastCalledWith(true);

    act(() => {
      overlayModule.setDesktopOverlayOcclusion(
        overlayModule.DESKTOP_OVERLAY_SOURCE.IMAGE_LIGHTBOX,
        false,
      );
    });
    await waitFor(() => {
      expect(result.current.browserOccluded).toBe(false);
    });
    expect(mockBridge.tabs.setBrowserOcclusion).toHaveBeenLastCalledWith(false);

    act(() => {
      emitTabs?.({ tabs: mockTabs, activeTabId: 'dir-tab' });
    });
    await waitFor(() => {
      expect(result.current.activeTabId).toBe('dir-tab');
      expect(listener).toHaveBeenCalled();
    });

    act(() => {
      unsubscribe?.();
    });
    listener.mockClear();
    act(() => {
      emitTabs?.({ tabs: mockTabs, activeTabId: 'agent-tab' });
    });
    await waitFor(() => expect(result.current.activeTabId).toBe('agent-tab'));
    expect(listener).not.toHaveBeenCalled();
  });

  it('tracks active browser tabs per session and passes session scope to IPC', async () => {
    const { result } = renderHook(() => tabsContextModule.useDesktopTabs(), {
      wrapper,
    });
    await waitFor(() => expect(result.current.enabled).toBe(true));

    const sessionTabs = [
      { id: 'console', kind: 'CONSOLE', title: 'Console', closable: false },
      {
        id: 'browser-a',
        kind: 'BROWSER',
        title: 'A',
        closable: true,
        sessionId: 1,
        owner: 'USER',
      },
      {
        id: 'browser-b',
        kind: 'BROWSER',
        title: 'B',
        closable: true,
        sessionId: 2,
        owner: 'USER',
      },
    ];
    act(() => {
      emitTabs?.({
        tabs: sessionTabs,
        activeTabId: 'browser-a',
        activeTabIdBySession: { '1': 'browser-a', '2': 'browser-b' },
      });
    });
    await waitFor(() => {
      expect(result.current.activeTabIdBySession).toEqual({
        '1': 'browser-a',
        '2': 'browser-b',
      });
    });

    await act(async () => {
      await result.current.createBrowserTab({ sessionId: 2 });
      await result.current.activateTab('browser-b', 2);
      await result.current.showConsole(1);
      await result.current.releaseSession(2);
    });

    expect(mockBridge.tabs.createBrowser).toHaveBeenCalledWith({
      sessionId: 2,
    });
    expect(mockBridge.tabs.activate).toHaveBeenCalledWith('browser-b', 2);
    expect(mockBridge.tabs.activate).toHaveBeenCalledWith('console', 1);
    expect(mockBridge.tabs.releaseSession).toHaveBeenCalledWith(2);
  });
});
