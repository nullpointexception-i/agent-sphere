import { render, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};

const mockTabs = [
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
  useIntl: () => mockIntl,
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
  const Input = ({ children, onPressEnter: _onPressEnter, ...props }: any) =>
    React.createElement('input', props, children) as any;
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
  return {
    App,
    Button: passthrough('button'),
    Dropdown: passthrough('div'),
    Empty: passthrough('div'),
    Input,
    Popconfirm: passthrough('div'),
    Space: passthrough('div'),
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

describe('DesktopTabShell agent browser chrome', () => {
  beforeAll(() => {
    (globalThis as any).ResizeObserver = ResizeObserverStub;
    shellModule = require('@/features/desktop/DesktopTabShell');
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
});
