import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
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
const mockModalConfirm = jest.fn();
const mockCopyPlainText = jest.fn();

const mockDocumentsApi = {
  get: jest.fn(),
  comments: jest.fn(),
  createComment: jest.fn(),
  updateComment: jest.fn(),
  deleteComment: jest.fn(),
  resolveComment: jest.fn(),
  reopenComment: jest.fn(),
  createShare: jest.fn(),
};

let mockAuth = {
  user: { username: 'alice', superAdmin: false },
  permissions: [
    'document:read',
    'document:update',
    'document:delete',
    'document:share',
  ],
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
        modal: { confirm: mockModalConfirm },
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
jest.mock('@/utils/clipboard', () => ({
  copyPlainText: (...args: unknown[]) => mockCopyPlainText(...args),
}));

const detail = {
  id: 101,
  title: 'Doc Title',
  contentType: 'text/markdown',
  createdBy: 'alice',
  version: 2,
  contentLength: 42,
  updatedAt: '2026-01-02T10:00:00',
  content: '# Title\n\n## Section\n\nBody text',
};

const commentOther = {
  id: 1,
  documentId: 101,
  authorName: 'Bob',
  content: 'Please clarify',
  status: 'OPEN',
  mine: false,
  canModerate: false,
  createdAt: '2026-01-01T00:00:00',
};
const commentOwn = {
  id: 2,
  documentId: 101,
  authorName: 'Alice',
  content: 'Resolved note',
  status: 'RESOLVED',
  mine: true,
  canModerate: true,
  createdAt: '2026-01-01T00:00:00',
};
const replyComment = {
  id: 3,
  documentId: 101,
  parentId: 2,
  authorName: 'Bob',
  content: 'Reply text',
  status: 'OPEN',
  mine: false,
  canModerate: true,
  createdAt: '2026-01-01T00:00:00',
};

let drawerModule: typeof import('@/features/documents/components/DocumentPreviewDrawer');

function renderDrawer(
  props: Partial<
    import('@/features/documents/components/DocumentPreviewDrawer').DocumentPreviewDrawerProps
  > = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <drawerModule.DocumentPreviewDrawer
        open
        documentId={101}
        onClose={jest.fn()}
        {...props}
      />
    </QueryClientProvider>,
  );
}

describe('DocumentPreviewDrawer', () => {
  beforeAll(() => {
    drawerModule = require('@/features/documents/components/DocumentPreviewDrawer');
  });

  beforeEach(() => {
    mockAuth = {
      user: { username: 'alice', superAdmin: false },
      permissions: [
        'document:read',
        'document:update',
        'document:delete',
        'document:share',
      ],
    };
    mockModalConfirm.mockImplementation((config: any) => {
      void config.onOk?.();
    });
    mockCopyPlainText.mockResolvedValue(undefined);
    mockDocumentsApi.get.mockResolvedValue(detail);
    mockDocumentsApi.comments.mockResolvedValue([
      commentOther,
      commentOwn,
      replyComment,
    ]);
    mockDocumentsApi.createComment.mockResolvedValue({});
    mockDocumentsApi.updateComment.mockResolvedValue({});
    mockDocumentsApi.deleteComment.mockResolvedValue(undefined);
    mockDocumentsApi.resolveComment.mockResolvedValue({});
    mockDocumentsApi.reopenComment.mockResolvedValue({});
    mockDocumentsApi.createShare.mockResolvedValue({ token: 'tok123' });
    Element.prototype.scrollIntoView = jest.fn();
  });

  it('renders markdown, metadata, collapsible TOC and jumps to headings', async () => {
    renderDrawer();
    await waitFor(() => {
      expect(screen.getByText('Body text')).toBeTruthy();
    });
    expect(screen.getByText('Doc Title')).toBeTruthy();
    expect(screen.getByText(/documents.meta.owner/)).toBeTruthy();
    const tocButton = screen.getByRole('button', { name: 'Section' });
    fireEvent.click(tocButton);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('documents.toc.collapse'));
    expect(screen.queryByRole('button', { name: 'Section' })).toBeNull();
  });

  it('renders top-level comments with replies and creates a reply', async () => {
    renderDrawer();
    await waitFor(() => {
      expect(screen.getByText('Please clarify')).toBeTruthy();
    });
    expect(screen.getByText('Reply text')).toBeTruthy();
    const otherComment = screen
      .getByText('Please clarify')
      .closest('.doc-comment') as HTMLElement;
    fireEvent.click(
      within(otherComment).getByRole('button', {
        name: 'documents.comments.reply',
      }),
    );
    expect(screen.getByText('documents.comments.replying')).toBeTruthy();
    fireEvent.change(
      screen.getByPlaceholderText('documents.comments.placeholder'),
      { target: { value: 'My reply' } },
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'documents.comments.submit' }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.createComment).toHaveBeenCalledWith(101, {
        content: 'My reply',
        quotedText: 'Please clarify',
        parentId: 1,
      });
    });
  });

  it('edits and deletes own comments', async () => {
    renderDrawer();
    await waitFor(() => {
      expect(screen.getByText('Resolved note')).toBeTruthy();
    });
    const ownComment = screen
      .getByText('Resolved note')
      .closest('.doc-comment') as HTMLElement;
    fireEvent.click(
      within(ownComment).getByRole('button', { name: 'common.edit' }),
    );
    fireEvent.change(
      screen.getByLabelText('documents.comments.editPlaceholder'),
      { target: { value: 'Edited note' } },
    );
    fireEvent.click(
      within(ownComment).getByRole('button', { name: 'common.save' }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.updateComment).toHaveBeenCalledWith(
        2,
        'Edited note',
      );
    });
    await waitFor(() => {
      expect(
        within(ownComment).getByRole('button', { name: 'common.delete' }),
      ).toBeTruthy();
    });

    fireEvent.click(
      within(ownComment).getByRole('button', { name: 'common.delete' }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.deleteComment).toHaveBeenCalledWith(2);
    });
  });

  it('resolves and reopens comments when the user can moderate', async () => {
    renderDrawer();
    await waitFor(() => {
      expect(screen.getByText('Reply text')).toBeTruthy();
    });
    const reply = screen
      .getByText('Reply text')
      .closest('.doc-comment') as HTMLElement;
    fireEvent.click(
      within(reply).getByRole('button', {
        name: 'documents.comments.resolve',
      }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.resolveComment).toHaveBeenCalledWith(3);
    });

    const ownComment = screen
      .getByText('Resolved note')
      .closest('.doc-comment') as HTMLElement;
    fireEvent.click(
      within(ownComment).getByRole('button', {
        name: 'documents.comments.reopen',
      }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.reopenComment).toHaveBeenCalledWith(2);
    });
  });

  it('exports text and copies a share link', async () => {
    URL.createObjectURL = jest.fn(() => 'blob:mock');
    URL.revokeObjectURL = jest.fn();
    const anchorClick = jest
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    renderDrawer();
    await waitFor(() => {
      expect(screen.getByText('Body text')).toBeTruthy();
    });
    fireEvent.click(
      screen.getByRole('button', { name: 'documents.actions.export' }),
    );
    expect(URL.createObjectURL).toHaveBeenCalled();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'documents.actions.copyShareLink',
      }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.createShare).toHaveBeenCalledWith(101);
    });
    await waitFor(() => {
      expect(mockCopyPlainText).toHaveBeenCalledWith(
        expect.stringContaining('/s/tok123'),
      );
    });
    expect(mockMessage.success).toHaveBeenCalledWith('documents.share.copied');
    anchorClick.mockRestore();
  });

  it('hides write actions for documents owned by other users', async () => {
    mockAuth = {
      user: { username: 'bob', superAdmin: false },
      permissions: [
        'document:read',
        'document:update',
        'document:delete',
        'document:share',
      ],
    };
    renderDrawer({
      onEdit: jest.fn(),
      onMove: jest.fn(),
      onDelete: jest.fn(),
    });
    await waitFor(() => {
      expect(screen.getByText('Body text')).toBeTruthy();
    });
    expect(screen.queryByRole('button', { name: 'common.edit' })).toBeNull();
    expect(
      screen.queryByRole('button', {
        name: 'documents.actions.copyShareLink',
      }),
    ).toBeNull();
    expect(screen.queryByRole('button', { name: 'common.delete' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'documents.actions.export' }),
    ).toBeTruthy();
  });
});
