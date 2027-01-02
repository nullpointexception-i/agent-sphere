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
    openWorkspaceDirectory: jest.fn(async () => ({
      id: 'workspace-dir',
      kind: 'LOCAL_DIRECTORY',
      title: 'workspace',
      closable: true,
      directoryId: 'dir-workspace',
      directoryName: 'workspace',
    })),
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

jest.mock('antd', () => {
  const React = require('react');
  return {
    App: {
      useApp: () => ({
        message: { error: jest.fn(), warning: jest.fn() },
      }),
    },
    Tooltip: ({ title, children }: { title?: any; children?: any }) =>
      React.createElement(
        'span',
        { 'data-tooltip': String(title ?? '') },
        children,
      ),
  };
});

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
      expect(
        container.querySelector(`button[aria-label="${label}"]`),
      ).toBeTruthy();
    }
    fireEvent.click(getByRole('button', { name: 'chat.usageTab' }));
    expect(props.onToggle).toHaveBeenCalledWith('usage');
    expect(
      container.querySelector('[data-tooltip="chat.consoleTab"]'),
    ).toBeTruthy();
    expect(
      container.querySelector('[data-tooltip="chat.toolsTab"]'),
    ).toBeTruthy();
    expect(
      container.querySelector('[data-tooltip="chat.contextTab"]'),
    ).toBeTruthy();

    expect(container.querySelector('.desktop-toolbar-tabs')).toBeNull();
    expect(
      container.querySelector(
        'button[aria-label="desktop.browser.newBrowserTab"]',
      ),
    ).toBeNull();
    expect(container.querySelectorAll('.desktop-toolbar-tab')).toHaveLength(0);
    expect(
      container.querySelector('.workspace-right-toolbar__browser'),
    ).toBeNull();
    expect(
      container.querySelector('.workspace-right-toolbar__files'),
    ).toBeNull();
  });

  it('renders a single desktop browser toggle that expands the right dock', async () => {
    const { ObservabilityToolbar } = toolbarModule;
    const { DesktopTabsProvider } = tabsContextModule;
    const props = baseProps();
    const onBrowserToggle = jest.fn();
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
            onBrowserToggle={onBrowserToggle}
          />
        ),
      }),
    );

    await waitFor(() => {
      const button = container.querySelector(
        '.workspace-right-toolbar__browser',
      ) as HTMLButtonElement | null;
      expect(button).toBeTruthy();
      expect(button?.className).toContain('active');
    });
    expect(container.querySelector('.desktop-toolbar-tabs')).toBeNull();
    expect(container.querySelectorAll('.desktop-toolbar-tab')).toHaveLength(0);
    const browserButton = container.querySelector(
      '.workspace-right-toolbar__browser',
    ) as HTMLButtonElement;
    expect(browserButton.getAttribute('aria-label')).toBe('chat.browserTab');
    expect(browserButton.className).toContain('active');
    fireEvent.click(browserButton);
    expect(onBrowserToggle).toHaveBeenCalledTimes(1);

    const localFilesButton = container.querySelector(
      '.workspace-right-toolbar__files',
    ) as HTMLButtonElement | null;
    expect(localFilesButton).toBeTruthy();
    expect(localFilesButton?.getAttribute('aria-label')).toBe(
      'chat.localFilesTab',
    );

    fireEvent.click(getByRole('button', { name: 'chat.usageTab' }));
    await waitFor(() => {
      expect(mockBridge.tabs.activate).toHaveBeenCalledWith('console');
    });
    expect(props.onToggle).toHaveBeenCalledWith('usage');

    fireEvent.click(getByRole('button', { name: 'chat.consoleTab' }));
    expect(onConsoleClick).toHaveBeenCalledTimes(1);
  });

  it('toggles the desktop browser through the default handler when no override is given', async () => {
    const { ObservabilityToolbar } = toolbarModule;
    const { DesktopTabsProvider } = tabsContextModule;
    const props = baseProps();
    const { container } = render(
      <DesktopTabsProvider>
        <ObservabilityToolbar {...props} />
      </DesktopTabsProvider>,
    );

    await waitFor(() => {
      const button = container.querySelector(
        '.workspace-right-toolbar__browser',
      ) as HTMLButtonElement | null;
      expect(button).toBeTruthy();
      expect(button?.className).toContain('active');
    });
    fireEvent.click(
      container.querySelector(
        '.workspace-right-toolbar__browser',
      ) as HTMLButtonElement,
    );
    await waitFor(() => {
      expect(mockBridge.tabs.activate).toHaveBeenCalledWith('console');
    });
  });

  it('opens the desktop local files dock through the toolbar entry', async () => {
    const { ObservabilityToolbar } = toolbarModule;
    const { DesktopTabsProvider } = tabsContextModule;
    const onLocalFilesToggle = jest.fn();
    const { container } = render(
      <DesktopTabsProvider>
        <ObservabilityToolbar
          {...baseProps()}
          browserActive={false}
          localFilesActive
          onLocalFilesToggle={onLocalFilesToggle}
        />
      </DesktopTabsProvider>,
    );

    const localFilesButton = container.querySelector(
      '.workspace-right-toolbar__files',
    ) as HTMLButtonElement | null;
    expect(localFilesButton).toBeTruthy();
    expect(localFilesButton?.className).toContain('active');
    expect(localFilesButton?.getAttribute('aria-label')).toBe(
      'chat.localFilesTab',
    );
    fireEvent.click(localFilesButton as HTMLButtonElement);
    expect(onLocalFilesToggle).toHaveBeenCalledTimes(1);
  });

  it('opens the configured workspace through the default local files handler', async () => {
    const { ObservabilityToolbar } = toolbarModule;
    const { DesktopTabsProvider } = tabsContextModule;
    const { container } = render(
      <DesktopTabsProvider>
        <ObservabilityToolbar {...baseProps()} browserActive={false} />
      </DesktopTabsProvider>,
    );

    await waitFor(() => {
      expect(
        container.querySelector('.workspace-right-toolbar__files'),
      ).toBeTruthy();
    });
    fireEvent.click(
      container.querySelector(
        '.workspace-right-toolbar__files',
      ) as HTMLButtonElement,
    );
    await waitFor(() => {
      expect(mockBridge.tabs.openWorkspaceDirectory).toHaveBeenCalledTimes(1);
    });
  });
});
