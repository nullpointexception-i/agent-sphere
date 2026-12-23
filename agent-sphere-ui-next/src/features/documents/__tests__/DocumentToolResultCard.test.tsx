import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { extractDocWriteView } from '../docwriteModel';

const mockIntl = {
  locale: 'en-US',
  formatMessage: ({ id }: { id: string }) => id,
};
const mockHistory = { push: jest.fn(), replace: jest.fn() };
const mockMessage = {
  success: jest.fn(),
  error: jest.fn(),
  warning: jest.fn(),
  info: jest.fn(),
};
const mockDocumentsApi = {
  get: jest.fn(),
  comments: jest.fn(),
  createShare: jest.fn(),
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  history: mockHistory,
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
  return { App, Button, Drawer, Input };
});
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { username: 'alice', superAdmin: false },
    permissions: ['document:read'],
  }),
}));
jest.mock('@/services/agentSphere/documents', () => ({
  documentsApi: mockDocumentsApi,
}));

let cardModule: typeof import('@/features/documents/components/DocumentToolResultCard');

function renderCard(view: NonNullable<ReturnType<typeof extractDocWriteView>>) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <cardModule.DocumentToolResultCard view={view} />
    </QueryClientProvider>,
  );
}

describe('DocumentToolResultCard', () => {
  beforeAll(() => {
    cardModule = require('@/features/documents/components/DocumentToolResultCard');
  });

  beforeEach(() => {
    mockDocumentsApi.get.mockResolvedValue({
      id: 21,
      title: 'Meeting notes',
      content: '# Notes',
    });
    mockDocumentsApi.comments.mockResolvedValue([]);
  });

  it('renders docwrite result and opens preview drawer when document id is known', async () => {
    const view = extractDocWriteView({
      toolName: 'builtin_6',
      artifact: JSON.stringify({
        documentId: 21,
        title: 'Meeting notes',
        preview: 'Key points',
        action: 'create',
        version: 2,
      }),
    });
    expect(view).not.toBeNull();
    renderCard(view as any);
    expect(screen.getByText('Meeting notes')).toBeTruthy();
    expect(screen.getByText('Key points')).toBeTruthy();
    expect(screen.getByText('v2')).toBeTruthy();
    expect(screen.getByText('chat.documentWrite.action.create')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'chat.documentWrite.view' }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.get).toHaveBeenCalledWith(21, expect.anything());
    });

    fireEvent.click(
      screen.getByRole('button', {
        name: 'chat.documentWrite.openInDocuments',
      }),
    );
    expect(mockHistory.push).toHaveBeenCalledWith('/documents?docId=21');
  });

  it('navigates to the documents center when no document id is present', () => {
    const view = extractDocWriteView({
      toolName: 'builtin_6',
      args: { action: 'create', title: 'Draft', content: 'Body' },
    });
    renderCard(view as any);
    fireEvent.click(
      screen.getByRole('button', {
        name: 'chat.documentWrite.openDocuments',
      }),
    );
    expect(mockHistory.push).toHaveBeenCalledWith('/documents');
  });

  it('hides the primary action for failed results without a document', () => {
    const view = extractDocWriteView({
      toolName: 'builtin_6',
      artifact: JSON.stringify({ action: 'error', preview: 'failed' }),
    });
    renderCard(view as any);
    expect(
      screen.queryByRole('button', { name: 'chat.documentWrite.view' }),
    ).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: 'chat.documentWrite.openDocuments',
      }),
    ).toBeNull();
  });
});
