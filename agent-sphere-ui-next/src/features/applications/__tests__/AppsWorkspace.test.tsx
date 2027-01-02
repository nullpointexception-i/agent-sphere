import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import type { WorkspaceTabDescriptor } from '@/features/workspace';
import type { AppsDetailTarget } from '../appsWorkspaceAdapter';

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

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

const mockHistoryPush = jest.fn();
const mockI18n = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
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

jest.mock('../AppDetailPage', () => {
  const React = require('react');
  return {
    AppDetailPage: (props: any) =>
      React.createElement(
        'div',
        {
          'data-testid': 'app-detail',
          'data-app-key': String(props.appKey ?? props.appId ?? ''),
          'data-hide-runs': String(Boolean(props.hideRuns)),
          'data-variant': String(props.variant ?? 'page'),
        },
        React.createElement(
          'button',
          {
            type: 'button',
            'data-testid': 'rename-app',
            onClick: () => props.onTitleChange?.('Renamed App'),
          },
          'rename',
        ),
      ),
  };
});

jest.mock('../AppDetailSidePanel', () => {
  const React = require('react');
  return {
    AppDetailSidePanel: ({
      target,
      onClose,
    }: {
      target: AppsDetailTarget;
      onClose?: () => void;
    }) =>
      React.createElement(
        'div',
        {
          'data-testid': 'app-side-panel',
          'data-app-key': String(target.appKey ?? target.appId ?? ''),
        },
        'side-panel',
        onClose
          ? React.createElement(
              'button',
              {
                type: 'button',
                'data-testid': 'close-side-panel',
                onClick: onClose,
              },
              'close-side-panel',
            )
          : null,
      ),
  };
});

jest.mock('../SceneChatContent', () => {
  const React = require('react');
  return {
    SceneChatContent: (props: any) =>
      React.createElement(
        'div',
        {
          'data-testid': 'scene-chat',
          'data-scene-id': String(props.sceneId ?? ''),
          'data-variant': String(props.variant ?? 'docked'),
        },
        'scene-chat',
      ),
  };
});

const { AppsWorkspaceRoot, AppsWorkspaceShell, useAppsRouteTab } =
  require('../AppsWorkspace') as typeof import('../AppsWorkspace');
const { APPS_WORKSPACE_TAB_KIND } =
  require('../appsWorkspaceAdapter') as typeof import('../appsWorkspaceAdapter');

function appDescriptor(appKey: string, title = appKey): WorkspaceTabDescriptor {
  return {
    id: `application:${appKey}`,
    kind: APPS_WORKSPACE_TAB_KIND.APPLICATION,
    title,
    payload: { appKey },
    closable: true,
    detachable: true,
  };
}

function appTarget(descriptor: WorkspaceTabDescriptor): AppsDetailTarget {
  return {
    kind: APPS_WORKSPACE_TAB_KIND.APPLICATION,
    tabId: descriptor.id,
    appKey: String(descriptor.payload.appKey),
  };
}

function Harness({
  descriptor,
  target,
}: {
  descriptor?: WorkspaceTabDescriptor;
  target?: AppsDetailTarget;
}) {
  useAppsRouteTab(descriptor);
  return (
    <AppsWorkspaceShell
      routeDescriptor={descriptor}
      routeTarget={target}
      indexContent={<div data-testid="apps-index">index</div>}
    />
  );
}

function renderShell(
  descriptor?: WorkspaceTabDescriptor,
  target?: AppsDetailTarget,
) {
  return (
    <AppsWorkspaceRoot>
      <Harness descriptor={descriptor} target={target} />
    </AppsWorkspaceRoot>
  );
}

function openContextMenuForTab(container: HTMLElement, tabId: string) {
  const tab = container.querySelector(
    `.workspace-tab[data-tab-id="${tabId}"]`,
  ) as HTMLElement;
  expect(tab).toBeTruthy();
  fireEvent.contextMenu(tab);
}

function detachTab(container: HTMLElement, tabId: string) {
  openContextMenuForTab(container, tabId);
  const item = screen.getByRole('menuitem', {
    name: 'apps.workspace.openInNewWindow',
  });
  fireEvent.click(item);
}

describe('AppsWorkspaceShell', () => {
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

  it('opens route tabs, switches tabs, updates title and closes the active tab', async () => {
    const first = appDescriptor('demo');
    const second = appDescriptor('sales');
    const { container, rerender } = render(renderShell());

    expect(screen.getByTestId('apps-index')).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();

    rerender(renderShell(first, appTarget(first)));
    await waitFor(() => {
      expect(screen.getByRole('tablist')).toBeTruthy();
    });
    expect(screen.getByTestId('app-detail').getAttribute('data-app-key')).toBe(
      'demo',
    );
    expect(
      screen.getByTestId('app-detail').getAttribute('data-hide-runs'),
    ).toBe('true');
    expect(screen.queryByTestId('app-side-panel')).toBeNull();
    const openPanelButton = screen.getByRole('button', {
      name: 'apps.workspace.showDetailPanel',
    });
    expect(openPanelButton.getAttribute('aria-expanded')).toBe('false');
    expect(openPanelButton.closest('.apps-workspace-bar')).toBeTruthy();

    fireEvent.click(openPanelButton);
    await waitFor(() => {
      expect(screen.getByTestId('app-side-panel')).toBeTruthy();
    });
    expect(
      screen.getByTestId('app-side-panel').getAttribute('data-app-key'),
    ).toBe('demo');
    expect(
      container
        .querySelector('.apps-workspace-right')
        ?.classList.contains('is-full-width'),
    ).toBe(false);
    expect(
      screen
        .getByRole('button', { name: 'apps.workspace.hideDetailPanel' })
        .getAttribute('aria-expanded'),
    ).toBe('true');

    fireEvent.click(screen.getByTestId('close-side-panel'));
    await waitFor(() => {
      expect(screen.queryByTestId('app-side-panel')).toBeNull();
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.workspace.showDetailPanel' }),
    );
    await waitFor(() => {
      expect(screen.getByTestId('app-side-panel')).toBeTruthy();
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'apps.workspace.hideDetailPanel' }),
    );
    await waitFor(() => {
      expect(screen.queryByTestId('app-side-panel')).toBeNull();
    });

    rerender(renderShell(second, appTarget(second)));
    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(2);
    });
    expect(screen.getByTestId('app-detail').getAttribute('data-app-key')).toBe(
      'sales',
    );
    const activeTab = container.querySelector('.workspace-tab.is-active');
    expect(activeTab?.getAttribute('data-tab-id')).toBe('application:sales');

    fireEvent.click(screen.getByTestId('rename-app'));
    await waitFor(() => {
      expect(
        container.querySelector(
          '.workspace-tab[data-tab-id="application:sales"]',
        )?.textContent,
      ).toContain('Renamed App');
    });

    const firstTabButton = container.querySelector(
      '.workspace-tab[data-tab-id="application:demo"] .workspace-tab__main',
    ) as HTMLElement;
    fireEvent.click(firstTabButton);
    await waitFor(() => {
      expect(
        screen.getByTestId('app-detail').getAttribute('data-app-key'),
      ).toBe('demo');
    });
    expect(mockHistoryPush).toHaveBeenCalledWith('/apps/demo');

    fireEvent.click(screen.getByTestId('rename-app'));
    // Switch back to sales then close the active tab.
    const salesTabButton = container.querySelector(
      '.workspace-tab[data-tab-id="application:sales"] .workspace-tab__main',
    ) as HTMLElement;
    fireEvent.click(salesTabButton);
    await waitFor(() => {
      expect(
        screen.getByTestId('app-detail').getAttribute('data-app-key'),
      ).toBe('sales');
    });
    mockHistoryPush.mockClear();
    const closeButtons = container.querySelectorAll(
      '.workspace-tab.is-active .workspace-tab__close',
    );
    fireEvent.click(closeButtons[0] as HTMLElement);
    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(1);
    });
    expect(screen.getByTestId('app-detail').getAttribute('data-app-key')).toBe(
      'demo',
    );
    expect(mockHistoryPush).toHaveBeenCalledWith('/apps/demo');
  });

  it('opens a docked tab in a separate window from the tab action', async () => {
    const openSpy = jest
      .spyOn(window, 'open')
      .mockReturnValue({ focus: jest.fn() } as unknown as Window);
    const only = appDescriptor('demo');
    const { container } = render(renderShell(only, appTarget(only)));
    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(1);
    });

    mockHistoryPush.mockClear();
    fireEvent.click(
      screen.getByLabelText('apps.workspace.openInSeparateWindow'),
    );
    expect(openSpy).toHaveBeenCalled();
    expect(String(openSpy.mock.calls[0][0])).toContain('/popout/');
    await waitFor(() => {
      expect(screen.queryAllByRole('tab')).toHaveLength(0);
      expect(container.querySelector('.apps-workspace-bar')).toBeNull();
    });
    expect(mockHistoryPush).toHaveBeenCalledWith('/apps');
  });

  it('keeps remaining docked tabs and returns to the app list when the last docked tab is detached', async () => {
    const first = appDescriptor('demo');
    const second = appDescriptor('sales');
    const { container, rerender } = render(
      renderShell(first, appTarget(first)),
    );
    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(1);
    });
    rerender(renderShell(second, appTarget(second)));
    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(2);
    });

    mockHistoryPush.mockClear();
    detachTab(container, 'application:sales');
    await waitFor(() => {
      expect(document.querySelector('.workspace-floating-window')).toBeTruthy();
    });
    expect(mockHistoryPush).toHaveBeenCalledWith('/apps/demo');
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(
      container
        .querySelector('.apps-workspace-main [data-testid="app-detail"]')
        ?.getAttribute('data-app-key'),
    ).toBe('demo');
    const floating = document.querySelector(
      '.workspace-floating-window',
    ) as HTMLElement;
    expect(
      within(floating).getByTestId('app-detail').getAttribute('data-variant'),
    ).toBe('floating');
    expect(
      within(floating).getByTestId('app-detail').getAttribute('data-app-key'),
    ).toBe('sales');
    expect(container.querySelector('.apps-workspace-right')).toBeNull();

    detachTab(container, 'application:demo');
    await waitFor(() => {
      expect(
        document.querySelectorAll('.workspace-floating-window'),
      ).toHaveLength(2);
    });
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(container.querySelector('.apps-workspace-bar')).toBeNull();
    expect(container.querySelector('.apps-workspace-right')).toBeNull();
    expect(screen.getByTestId('apps-index')).toBeTruthy();

    const closeWindowButton = within(
      document.querySelector(
        '.workspace-floating-window[data-tab-id="application:demo"]',
      ) as HTMLElement,
    ).getByLabelText('apps.workspace.closeWindow');
    fireEvent.click(closeWindowButton);
    await waitFor(() => {
      expect(
        document.querySelectorAll('.workspace-floating-window'),
      ).toHaveLength(1);
    });
    expect(screen.getByTestId('apps-index')).toBeTruthy();
  });

  it('returns to the app list when detaching or closing the route detail window', async () => {
    const only = appDescriptor('demo');
    const { container } = render(renderShell(only, appTarget(only)));
    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(1);
    });
    expect(screen.getByTestId('app-detail').getAttribute('data-app-key')).toBe(
      'demo',
    );

    mockHistoryPush.mockClear();
    detachTab(container, only.id);
    await waitFor(() => {
      expect(document.querySelector('.workspace-floating-window')).toBeTruthy();
    });
    expect(mockHistoryPush).toHaveBeenCalledWith('/apps');
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(container.querySelector('.apps-workspace-bar')).toBeNull();
    expect(container.querySelector('.apps-workspace-right')).toBeNull();
    expect(screen.getByTestId('apps-index')).toBeTruthy();

    const closeWindowButton = within(
      document.querySelector(
        `.workspace-floating-window[data-tab-id="${only.id}"]`,
      ) as HTMLElement,
    ).getByLabelText('apps.workspace.closeWindow');
    fireEvent.click(closeWindowButton);
    await waitFor(() => {
      expect(
        document.querySelectorAll('.workspace-floating-window'),
      ).toHaveLength(0);
    });
    expect(mockHistoryPush).toHaveBeenCalledWith('/apps');
    expect(screen.getByTestId('apps-index')).toBeTruthy();
  });

  it('returns to the app detail when docking the floating window back', async () => {
    const only = appDescriptor('demo');
    const { container } = render(renderShell(only, appTarget(only)));
    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(1);
    });

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.workspace.showDetailPanel' }),
    );
    await waitFor(() => {
      expect(screen.getByTestId('app-side-panel')).toBeTruthy();
    });

    detachTab(container, only.id);
    await waitFor(() => {
      expect(document.querySelector('.workspace-floating-window')).toBeTruthy();
    });
    expect(screen.getByTestId('apps-index')).toBeTruthy();
    expect(
      within(
        document.querySelector('.workspace-floating-window') as HTMLElement,
      ).queryByRole('button', { name: 'apps.workspace.showDetailPanel' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'apps.workspace.showDetailPanel' }),
    ).toBeNull();

    mockHistoryPush.mockClear();
    const dockButton = within(
      document.querySelector('.workspace-floating-window') as HTMLElement,
    ).getByLabelText('apps.workspace.dockBack');
    fireEvent.click(dockButton);
    await waitFor(() => {
      expect(document.querySelector('.workspace-floating-window')).toBeNull();
    });
    expect(mockHistoryPush).toHaveBeenCalledWith('/apps/demo');
    expect(screen.getByTestId('app-detail').getAttribute('data-app-key')).toBe(
      'demo',
    );
    expect(screen.getAllByRole('tab')).toHaveLength(1);
    expect(screen.queryByTestId('app-side-panel')).toBeNull();
    expect(
      screen.getByRole('button', { name: 'apps.workspace.showDetailPanel' }),
    ).toBeTruthy();
  });

  it('renders scene tabs with SceneChatContent and dims the overlapping right workspace', async () => {
    const sceneTab: WorkspaceTabDescriptor = {
      id: 'app-scene:demo:4',
      kind: APPS_WORKSPACE_TAB_KIND.SCENE,
      title: '#4',
      payload: { appKey: 'demo', sceneId: 4 },
      closable: true,
      detachable: true,
    };
    const sceneTarget: AppsDetailTarget = {
      kind: APPS_WORKSPACE_TAB_KIND.SCENE,
      tabId: sceneTab.id,
      appKey: 'demo',
      sceneId: 4,
    };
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

    const appTab = appDescriptor('demo');
    const { container, rerender } = render(
      renderShell(appTab, appTarget(appTab)),
    );
    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(1);
    });
    rerender(renderShell(sceneTab, sceneTarget));
    await waitFor(() => {
      expect(screen.getByTestId('scene-chat')).toBeTruthy();
    });
    expect(screen.getByTestId('scene-chat').getAttribute('data-scene-id')).toBe(
      '4',
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'apps.workspace.showDetailPanel' }),
    );
    await waitFor(() => {
      expect(container.querySelector('.apps-workspace-right')).toBeTruthy();
    });

    detachTab(container, sceneTab.id);
    await waitFor(() => {
      expect(document.querySelector('.workspace-floating-window')).toBeTruthy();
    });
    const rightSurface = container.querySelector(
      '.apps-workspace-right',
    ) as HTMLElement;
    expect(rightSurface).toBeTruthy();
    await waitFor(() => {
      expect(rightSurface.classList.contains('is-dimmed')).toBe(true);
    });
    const floating = document.querySelector(
      '.workspace-floating-window',
    ) as HTMLElement;
    expect(floating.classList.contains('is-dimmed')).toBe(false);
    expect(
      within(floating).getByTestId('scene-chat').getAttribute('data-variant'),
    ).toBe('floating');

    fireEvent.pointerDown(rightSurface);
    await waitFor(() => {
      expect(rightSurface.classList.contains('is-dimmed')).toBe(false);
    });
    expect(floating.classList.contains('is-dimmed')).toBe(true);
  });
});
