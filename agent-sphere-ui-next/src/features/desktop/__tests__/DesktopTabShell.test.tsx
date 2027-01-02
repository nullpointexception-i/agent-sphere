import { fireEvent, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

const mockTabs: any[] = [
  {
    id: 'console',
    kind: 'CONSOLE',
    title: 'Console',
    closable: false,
  },
  {
    id: 'agent-tab',
    kind: 'BROWSER',
    title: 'Example',
    closable: true,
    url: 'https://example.com',
    owner: 'AGENT',
    controlledByAgent: true,
    agentOperating: true,
  },
];

const mockBridge = {
  tabs: {
    list: jest.fn(async () => mockTabs),
    active: jest.fn(async () => 'agent-tab'),
    createBrowser: jest.fn(),
    createLocalFile: jest.fn(),
    createLocalDirectory: jest.fn(),
    activate: jest.fn(),
    close: jest.fn(),
    setBrowserBounds: jest.fn(async () => undefined),
    setBrowserVisibility: jest.fn(async () => undefined),
    setBrowserOcclusion: jest.fn(async () => undefined),
    onChanged: jest.fn(() => () => undefined),
  },
  browser: {
    navigate: jest.fn(),
    back: jest.fn(),
    forward: jest.fn(),
    reload: jest.fn(),
    stop: jest.fn(),
    bookmarks: jest.fn(async () => []),
    history: jest.fn(async () => []),
    deleteBookmark: jest.fn(),
    clearHistory: jest.fn(),
  },
  files: {},
};

jest.mock('@umijs/max', () => ({
  useIntl: () => {
    throw new Error('useIntl must not be used outside the locale provider');
  },
  getAllLocales: () => ['en-US'],
  getIntl: () => mockIntl,
  history: {
    location: { pathname: '/chat' },
    listen: () => () => undefined,
    push: jest.fn(),
  },
}));

jest.mock('@ant-design/icons', () => new Proxy({}, { get: () => () => null }));

jest.mock('antd', () => {
  const React = require('react');
  const passthrough = (tag: string) => {
    const Component = ({ children, ...props }: { children?: ReactNode }) =>
      React.createElement(tag, props, children);
    return Component;
  };
  const Input = ({
    children,
    onPressEnter: _onPressEnter,
    allowClear: _allowClear,
    prefix: _prefix,
    ...props
  }: any) => React.createElement('input', props, children) as any;
  Input.Search = ({
    children,
    onSearch: _onSearch,
    enterButton: _enterButton,
    ...props
  }: any) => React.createElement('input', props, children);
  const Typography = passthrough('span') as any;
  Typography.Title = passthrough('h4');
  Typography.Text = passthrough('span');
  const App = passthrough('div') as any;
  App.useApp = () => ({ message: { error: jest.fn(), warning: jest.fn() } });
  const Popconfirm = ({ children }: { children?: ReactNode }) =>
    React.createElement('div', null, children);
  const Spin = ({ children }: { children?: ReactNode }) =>
    React.createElement('div', null, children);
  return {
    App,
    Button: passthrough('button'),
    Dropdown: passthrough('div'),
    Empty: passthrough('div'),
    Input,
    Popconfirm,
    Space: passthrough('div'),
    Spin,
    Tag: passthrough('span'),
    Typography,
  };
});

jest.mock('@/utils/desktopBridge', () => ({
  getDesktopBridge: () => mockBridge,
}));

class ResizeObserverStub {
  observe() {}
  disconnect() {}
  unobserve() {}
}

let shellModule: typeof import('@/features/desktop/DesktopTabShell');
let tabsContextModule: typeof import('@/features/desktop/DesktopTabsContext');

function DesktopTabsProbe() {
  const ctx = tabsContextModule.useDesktopTabs();
  return (
    <div>
      <button
        type="button"
        data-testid="collapse-console"
        onClick={() => ctx.setConsoleCollapsed(true)}
      >
        collapse
      </button>
      <button
        type="button"
        data-testid="occlude-browser"
        onClick={() => void ctx.setBrowserOcclusion(true)}
      >
        occlude
      </button>
      <button
        type="button"
        data-testid="host-browser-floating"
        onClick={() => ctx.setBrowserHost('floating')}
      >
        host floating
      </button>
    </div>
  );
}

describe('DesktopTabShell agent browser chrome', () => {
  beforeAll(() => {
    (globalThis as any).ResizeObserver = ResizeObserverStub;
    shellModule = require('@/features/desktop/DesktopTabShell');
    tabsContextModule = require('@/features/desktop/DesktopTabsContext');
  });

  it('uses the AgentSphere logo for agent-controlled tabs and marks the active viewport', async () => {
    const { container } = render(
      <shellModule.DesktopTabShell>
        <div>content</div>
      </shellModule.DesktopTabShell>,
    );

    await waitFor(() => {
      expect(mockBridge.tabs.list).toHaveBeenCalled();
      expect(container.querySelector('img[src="/logo.svg"]')).toBeTruthy();
    });
    expect(container.textContent).not.toContain('🤖');
    expect(
      container.querySelector('.desktop-browser-viewport.is-agent-operating'),
    ).toBeTruthy();
  });

  it('renders the new tab page and history panel without an IntlProvider', async () => {
    mockBridge.tabs.list.mockResolvedValueOnce([
      {
        id: 'console',
        kind: 'CONSOLE',
        title: 'Console',
        closable: false,
      },
      {
        id: 'blank-tab',
        kind: 'BROWSER',
        title: '新标签页',
        closable: true,
        url: '',
        blank: true,
        owner: 'USER',
      },
    ]);
    mockBridge.tabs.active.mockResolvedValueOnce('blank-tab');
    const { container } = render(
      <shellModule.DesktopTabShell>
        <div>content</div>
      </shellModule.DesktopTabShell>,
    );

    await waitFor(() => {
      expect(container.querySelector('.desktop-newtab')).toBeTruthy();
    });
    const historyButton = container.querySelector(
      'button[aria-label="desktop.browser.history"]',
    );
    expect(historyButton).toBeTruthy();
    fireEvent.click(historyButton as HTMLButtonElement);
    await waitFor(() => {
      expect(container.querySelector('.desktop-browser-panel')).toBeTruthy();
    });
  });

  it('removes the visual desktop tab strip while keeping the console content', async () => {
    const { container } = render(
      <shellModule.DesktopTabShell>
        <div className="shell-child">content</div>
      </shellModule.DesktopTabShell>,
    );

    await waitFor(() => {
      expect(mockBridge.tabs.list).toHaveBeenCalled();
      expect(container.querySelector('.desktop-aux-pane')).toBeTruthy();
    });
    expect(container.querySelector('.desktop-tab-strip')).toBeNull();
    expect(container.querySelector('[role="tablist"]')).toBeNull();
    expect(container.querySelector('.shell-child')?.textContent).toBe(
      'content',
    );
  });

  it('renders local directory tabs in the aux pane', async () => {
    mockBridge.tabs.list.mockResolvedValueOnce([
      {
        id: 'console',
        kind: 'CONSOLE',
        title: 'Console',
        closable: false,
      },
      {
        id: 'dir-tab',
        kind: 'LOCAL_DIRECTORY',
        title: 'Docs',
        closable: true,
        directoryId: 'dir-1',
        directoryName: 'Docs',
      },
    ]);
    mockBridge.tabs.active.mockResolvedValueOnce('dir-tab');
    const { container } = render(
      <shellModule.DesktopTabShell>
        <div>content</div>
      </shellModule.DesktopTabShell>,
    );

    await waitFor(() => {
      expect(container.querySelector('.desktop-directory')).toBeTruthy();
    });
    expect(
      container.querySelector('.desktop-directory-head')?.textContent,
    ).toContain('Docs');
  });

  it('collapses the console pane and fills content with the aux pane when requested', async () => {
    const { container } = render(
      <shellModule.DesktopTabShell>
        <DesktopTabsProbe />
      </shellModule.DesktopTabShell>,
    );

    await waitFor(() => {
      expect(container.querySelector('.desktop-splitter')).toBeTruthy();
    });
    fireEvent.click(
      container.querySelector(
        '[data-testid="collapse-console"]',
      ) as HTMLButtonElement,
    );
    await waitFor(() => {
      const consoleEl = container.querySelector(
        '.desktop-console',
      ) as HTMLElement;
      expect(consoleEl.style.display).toBe('none');
    });
    expect(container.querySelector('.desktop-splitter')).toBeNull();
    expect(
      (container.querySelector('.desktop-aux-pane') as HTMLElement).style
        .display,
    ).toBe('flex');
    const backButton = container.querySelector(
      '.desktop-collapsed-return',
    ) as HTMLButtonElement;
    expect(backButton).toBeTruthy();
    expect(backButton.textContent).toContain('desktop.browser.backToConsole');
    fireEvent.click(backButton);
    await waitFor(() => {
      expect(mockBridge.tabs.activate).toHaveBeenCalledWith('console');
    });
  });

  it('keeps the main console visible when the browser is hosted in a floating window', async () => {
    const { container } = render(
      <shellModule.DesktopTabShell>
        <DesktopTabsProbe />
      </shellModule.DesktopTabShell>,
    );

    await waitFor(() => {
      expect(container.querySelector('.desktop-splitter')).toBeTruthy();
    });
    fireEvent.click(
      container.querySelector(
        '[data-testid="host-browser-floating"]',
      ) as HTMLButtonElement,
    );
    await waitFor(() => {
      const consoleEl = container.querySelector(
        '.desktop-console',
      ) as HTMLElement;
      expect(consoleEl.style.display).toBe('flex');
      expect(consoleEl.style.width).toBe('100%');
    });
    expect(container.querySelector('.desktop-splitter')).toBeNull();
    expect(
      (container.querySelector('.desktop-aux-pane') as HTMLElement).style
        .display,
    ).toBe('none');
  });

  it('hides the native view and shows a dim placeholder while occluded', async () => {
    const { container } = render(
      <shellModule.DesktopTabShell>
        <DesktopTabsProbe />
      </shellModule.DesktopTabShell>,
    );

    await waitFor(() => {
      expect(container.querySelector('.desktop-browser-viewport')).toBeTruthy();
    });
    fireEvent.click(
      container.querySelector(
        '[data-testid="occlude-browser"]',
      ) as HTMLButtonElement,
    );
    await waitFor(() => {
      expect(mockBridge.tabs.setBrowserOcclusion).toHaveBeenCalledWith(true);
      expect(
        container.querySelector('.desktop-browser-occlusion'),
      ).toBeTruthy();
    });
  });
});
