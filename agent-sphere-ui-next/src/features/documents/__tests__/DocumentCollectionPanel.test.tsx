import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockMessage = {
  success: jest.fn(),
  error: jest.fn(),
  warning: jest.fn(),
  info: jest.fn(),
};
const mockDocumentsApi = {
  listByInstance: jest.fn(),
  listBySession: jest.fn(),
  get: jest.fn(),
  comments: jest.fn(),
  createShare: jest.fn(),
};

let mockAuth = {
  user: { username: 'alice', superAdmin: false },
  permissions: ['document:read'],
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
}));
jest.mock(
  '@ant-design/icons',
  () =>
    new Proxy(
      { __esModule: true },
      {
        get: (target, prop) =>
          prop in target ? (target as any)[prop] : () => null,
      },
    ),
);
jest.mock('antd', () => {
  const React = require('react');
  const Button = (props: any) => {
    const { icon, loading, type, danger, size, children, ...rest } = props;
    return React.createElement(
      'button',
      { type: 'button', ...rest, disabled: props.disabled || loading },
      icon,
      children,
    );
  };
  const Input = (props: any) => {
    const { prefix, allowClear, size, onPressEnter, ...rest } = props;
    return React.createElement('input', rest);
  };
  Input.TextArea = (props: any) => React.createElement('textarea', props);
  const Drawer = (props: any) => {
    if (!props.open) return null;
    return React.createElement(
      'div',
      { 'data-drawer': 'true' },
      React.createElement('div', null, props.title),
      React.createElement('div', null, props.children),
      React.createElement('div', null, props.footer),
    );
  };
  const Modal = (props: any) => {
    if (!props.open) return null;
    return React.createElement(
      'div',
      { role: 'dialog' },
      React.createElement('div', null, props.title),
      props.children,
      React.createElement(
        'button',
        { type: 'button', onClick: props.onCancel },
        props.cancelText,
      ),
      React.createElement(
        'button',
        { type: 'button', onClick: () => void props.onOk?.() },
        props.okText,
      ),
    );
  };
  const App = Object.assign(
    ({ children }: { children?: ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    {
      useApp: () => ({
        message: mockMessage,
        modal: { confirm: jest.fn() },
      }),
    },
  );
  return { App, Button, Drawer, Input, Modal };
});
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockAuth,
}));
jest.mock('@/services/agentSphere/documents', () => ({
  documentsApi: mockDocumentsApi,
}));

let panelModule: typeof import('@/features/documents/components/DocumentCollectionPanel');

function renderPanel(
  props: Partial<
    import('@/features/documents/components/DocumentCollectionPanel').DocumentCollectionPanelProps
  > = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return render(
    <panelModule.DocumentCollectionPanel
      mode="session"
      targetId={5}
      {...props}
    />,
    { wrapper },
  );
}

describe('DocumentCollectionPanel', () => {
  beforeAll(() => {
    panelModule = require('@/features/documents/components/DocumentCollectionPanel');
  });

  beforeEach(() => {
    mockAuth = {
      user: { username: 'alice', superAdmin: false },
      permissions: ['document:read'],
    };
    mockDocumentsApi.listBySession.mockResolvedValue({
      records: [
        {
          id: 44,
          title: 'Session doc',
          preview: 'Preview',
          updatedAt: '2026-01-02T10:00:00',
          commentCount: 1,
        },
      ],
      total: 25,
    });
    mockDocumentsApi.listByInstance.mockResolvedValue({
      records: [],
      total: 0,
    });
    mockDocumentsApi.get.mockResolvedValue({
      id: 44,
      title: 'Session doc',
      content: '# Content',
    });
    mockDocumentsApi.comments.mockResolvedValue([]);
  });

  it('requests backend pagination and opens the preview drawer on click', async () => {
    renderPanel({ pageSize: 10 });
    await waitFor(() => {
      expect(screen.getByText('Session doc')).toBeTruthy();
    });
    expect(mockDocumentsApi.listBySession).toHaveBeenCalledWith(
      5,
      expect.objectContaining({ page: 1, size: 10 }),
      expect.anything(),
    );

    fireEvent.click(
      screen
        .getByText('Session doc')
        .closest('.doc-collection-item') as HTMLElement,
    );
    await waitFor(() => {
      expect(mockDocumentsApi.get).toHaveBeenCalledWith(44, expect.anything());
    });
  });

  it('shows instance empty state', async () => {
    renderPanel({ mode: 'instance', targetId: 8 });
    await waitFor(() => {
      expect(
        screen.getByText('documents.collection.emptyInstance'),
      ).toBeTruthy();
    });
  });

  it('shows load errors with retry', async () => {
    mockDocumentsApi.listBySession.mockRejectedValue(
      new Error('network failed'),
    );
    renderPanel();
    await waitFor(() => {
      expect(screen.getByText('documents.collection.loadFailed')).toBeTruthy();
    });
  });
});
