import { fireEvent, render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

const mockTabs = [
  { id: 'console', kind: 'CONSOLE', title: 'Console', closable: false },
  {
    id: 'agent-tab',
    kind: 'BROWSER',
    title: 'Example',
    closable: true,
    url: 'https://example.com',
    faviconUrl: 'https://example.com/favicon.ico',
  },
  {
    id: 'dir-tab',
    kind: 'LOCAL_DIRECTORY',
    title: 'Docs',
    closable: true,
    directoryId: 'dir-1',
    directoryName: 'Docs',
  },
  {
    id: 'file-tab',
    kind: 'LOCAL_FILE',
    title: 'notes.txt',
    closable: true,
    fileId: 'file-1',
    fileName: 'notes.txt',
  },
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
    createLocalDirectory: jest.fn(async () => null),
    activate: jest.fn(async () => undefined),
    close: jest.fn(async () => undefined),
    setBrowserBounds: jest.fn(async () => undefined),
    setBrowserVisibility: jest.fn(async () => undefined),
    setBrowserOcclusion: jest.fn(async () => undefined),
    onChanged: jest.fn(() => () => undefined),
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

let toolbarModule: typeof import('@/features/chat/components/ObservabilityToolbar');
let tabsContextModule: typeof import('@/features/desktop/DesktopTabsContext');

const baseProps = () => ({
  tabs: ['tools', 'usage', 'auth', 'documents', 'runs', 'context'] as any,
  activeTab: 'tools' as any,
  contextPercent: 42,
  tokenText: '1.2k',
  onToggle: jest.fn(),
});

describe('ObservabilityToolbar unified right toolbar', () => {
  beforeAll(() => {
    toolbarModule = require('@/features/chat/components/ObservabilityToolbar');
    tabsContextModule = require('@/features/desktop/DesktopTabsContext');
  });

  it('renders console and observability buttons on web without desktop browser controls', () => {
    const { ObservabilityToolbar } = toolbarModule;
    const props = baseProps();
    const onConsoleClick = jest.fn();
    const { container, getByRole } = render(
      <ObservabilityToolbar {...props} onConsoleClick={onConsoleClick} />,
    );

    const consoleButton = getByRole('button', { name: 'chat.consoleTab' });
    fireEvent.click(consoleButton);
    expect(onConsoleClick).toHaveBeenCalledTimes(1);
    expect(mockBridge.tabs.activate).not.toHaveBeenCalled();

    for (const label of [
      'chat.toolsTab',
      'chat.usageTab',
      'chat.authorizedTab',
      'chat.documentsTab',
      'chat.runsTab',
      'chat.contextTab',
    ]) {
      expect(container.querySelector(`button[aria-label="${label}"]`)).toBeTruthy();
    }
    fireEvent.click(getByRole('button', { name: 'chat.usageTab' }));
    expect(props.onToggle).toHaveBeenCalledWith('usage');

    expect(container.querySelector('.desktop-toolbar-tabs')).toBeNull();
    expect(
      container.querySelector('button[aria-label="desktop.browser.newBrowserTab"]'),
    ).toBeNull();
    expect(container.querySelectorAll('.desktop-toolbar-tab')).toHaveLength(0);
  });

  it('renders desktop browser tabs and the add button when the bridge is enabled', async () => {
    const { ObservabilityToolbar } = toolbarModule;
    const { DesktopTabsProvider } = tabsContextModule;
    const props = baseProps();
    const onBrowserTabActivate = jest.fn();
    const onConsoleClick = jest.fn();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <DesktopTabsProvider>{children}</DesktopTabsProvider>
    );
    const { container, getByRole } = render(
      wrapper({
        children: (
          <ObservabilityToolbar
            {...props}
            onConsoleClick={onConsoleClick}
            onBrowserTabActivate={onBrowserTabActivate}
          />
        ),
      }),
    );

    await waitFor(() => {
      expect(container.querySelectorAll('.desktop-toolbar-tab')).toHaveLength(3);
    });
    const tabButtons = container.querySelectorAll('.desktop-toolbar-tab__main');
    expect(tabButtons[0].getAttribute('aria-selected')).toBe('true');
    expect(tabButtons[1].getAttribute('aria-selected')).toBe('false');
    expect(tabButtons[2].getAttribute('title')).toBe('notes.txt');

    fireEvent.click(tabButtons[1]);
    await waitFor(() => {
      expect(mockBridge.tabs.activate).toHaveBeenCalledWith('dir-tab');
    });
    expect(onBrowserTabActivate).toHaveBeenCalled();

    const firstTab = container.querySelectorAll('.desktop-toolbar-tab')[0];
    const closeButton = firstTab.querySelector(
      '.desktop-toolbar-tab__close',
    ) as HTMLButtonElement;
    fireEvent.click(closeButton);
    await waitFor(() => {
      expect(mockBridge.tabs.close).toHaveBeenCalledWith('agent-tab');
    });

    const addButton = container.querySelector(
      '.desktop-toolbar-tabs-add',
    ) as HTMLButtonElement;
    fireEvent.click(addButton);
    await waitFor(() => {
      expect(mockBridge.tabs.createBrowser).toHaveBeenCalledTimes(1);
    });

    fireEvent.click(getByRole('button', { name: 'chat.usageTab' }));
    await waitFor(() => {
      expect(mockBridge.tabs.activate).toHaveBeenCalledWith('console');
    });
    expect(props.onToggle).toHaveBeenCalledWith('usage');

    fireEvent.click(getByRole('button', { name: 'chat.consoleTab' }));
    expect(onConsoleClick).toHaveBeenCalledTimes(1);
  });
});
