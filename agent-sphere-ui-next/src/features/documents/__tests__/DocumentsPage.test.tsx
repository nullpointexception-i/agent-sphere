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
const mockLocation = { search: '' };
const mockHistory = { push: jest.fn(), replace: jest.fn() };
const mockMessage = {
  success: jest.fn(),
  error: jest.fn(),
  warning: jest.fn(),
  info: jest.fn(),
};
const mockModalConfirm = jest.fn();
const mockCopyPlainText = jest.fn();

const mockDocumentsApi = {
  listMine: jest.fn(),
  listTeam: jest.fn(),
  listLegacy: jest.fn(),
  listByInstance: jest.fn(),
  listBySession: jest.fn(),
  get: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  batchDelete: jest.fn(),
  moveDocument: jest.fn(),
  folders: jest.fn(),
  createFolder: jest.fn(),
  updateFolder: jest.fn(),
  deleteFolder: jest.fn(),
  comments: jest.fn(),
  createComment: jest.fn(),
  updateComment: jest.fn(),
  deleteComment: jest.fn(),
  resolveComment: jest.fn(),
  reopenComment: jest.fn(),
  createShare: jest.fn(),
  getShared: jest.fn(),
};

let mockAuth = {
  user: { username: 'alice', superAdmin: false },
  permissions: [
    'document:read',
    'document:create',
    'document:update',
    'document:delete',
    'document:share',
  ],
};

jest.mock('@umijs/max', () => ({
  useIntl: () => mockIntl,
  useLocation: () => mockLocation,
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

const folders = [
  { id: 11, parentId: null, name: 'Work', sortOrder: 1, documentCount: 1 },
  { id: 12, parentId: 11, name: 'Plans', sortOrder: 1, documentCount: 2 },
  {
    id: 20,
    parentId: null,
    name: 'System Root',
    systemKey: 'INSTANCE_ROOT',
    sortOrder: 0,
    documentCount: 0,
  },
];

const docInRoot = {
  id: 101,
  title: 'Quarterly plan',
  contentType: 'text/markdown',
  folderId: 11,
  createdBy: 'alice',
  updatedAt: '2026-01-02T10:00:00',
  preview: '# Plan\nSummary text',
  commentCount: 2,
};
const docInPlans = {
  id: 102,
  title: 'Child plan',
  contentType: 'text/markdown',
  folderId: 12,
  createdBy: 'alice',
  updatedAt: '2026-01-03T10:00:00',
  preview: 'Child summary',
  commentCount: 0,
};
const teamDoc = {
  id: 201,
  title: 'Team handbook',
  contentType: 'text/markdown',
  folderId: null,
  createdBy: 'bob',
  updatedAt: '2026-01-04T10:00:00',
  preview: 'Team content',
  commentCount: 0,
};

let pageModule: typeof import('@/features/documents/DocumentsPage');

function treeRow(name: string): HTMLElement {
  const row = Array.from(document.querySelectorAll('.doc-tree-row')).find(
    (item) => item.querySelector('.doc-tree-name')?.textContent === name,
  );
  if (!row) throw new Error(`Folder row not found: ${name}`);
  return row as HTMLElement;
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <pageModule.DocumentsPage />
    </QueryClientProvider>,
  );
}

describe('DocumentsPage', () => {
  beforeAll(() => {
    pageModule = require('@/features/documents/DocumentsPage');
  });

  beforeEach(() => {
    mockLocation.search = '';
    mockAuth = {
      user: { username: 'alice', superAdmin: false },
      permissions: [
        'document:read',
        'document:create',
        'document:update',
        'document:delete',
        'document:share',
      ],
    };
    mockModalConfirm.mockImplementation((config: any) => {
      void config.onOk?.();
    });
    mockCopyPlainText.mockResolvedValue(undefined);
    mockDocumentsApi.folders.mockResolvedValue(folders);
    mockDocumentsApi.listMine.mockImplementation(async (params: any) => {
      if (params.size === 1) {
        return {
          records: [],
          total: params.folderId === 0 ? 1 : 2,
        };
      }
      if (params.folderId === 0) {
        return { records: [], total: 0 };
      }
      if (params.folderId === 11) {
        return { records: [docInRoot], total: 1 };
      }
      if (params.folderId === 12) {
        return { records: [docInPlans], total: 1 };
      }
      if (params.keyword === 'budget') {
        return { records: [], total: 0 };
      }
      return { records: [docInRoot, docInPlans], total: 2 };
    });
    mockDocumentsApi.listTeam.mockResolvedValue({
      records: [teamDoc],
      total: 1,
    });
    mockDocumentsApi.get.mockImplementation(async (id: number) => ({
      ...docInRoot,
      id,
      title: id === 301 ? 'Deep linked doc' : 'Detail doc',
      content: '# Detail\nBody',
    }));
    mockDocumentsApi.comments.mockResolvedValue([]);
    mockDocumentsApi.createFolder.mockResolvedValue({});
    mockDocumentsApi.updateFolder.mockResolvedValue({});
    mockDocumentsApi.deleteFolder.mockResolvedValue(undefined);
    mockDocumentsApi.moveDocument.mockResolvedValue(undefined);
    mockDocumentsApi.delete.mockResolvedValue(undefined);
    mockDocumentsApi.batchDelete.mockResolvedValue(undefined);
    mockDocumentsApi.update.mockResolvedValue(undefined);
    mockDocumentsApi.createShare.mockResolvedValue({ token: 'share-token' });
  });

  it('switches between mine and team tabs with backend pagination', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText('Quarterly plan')).toBeTruthy();
    });
    expect(mockDocumentsApi.listMine).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, size: 20 }),
      expect.anything(),
    );

    fireEvent.click(screen.getByRole('tab', { name: 'documents.scope.team' }));
    await waitFor(() => {
      expect(screen.getByText('Team handbook')).toBeTruthy();
    });
    expect(mockDocumentsApi.listTeam).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, size: 20, keyword: undefined }),
      expect.anything(),
    );
  });

  it('debounces search and filters by folder selection', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText('Quarterly plan')).toBeTruthy();
    });
    fireEvent.change(
      screen.getByPlaceholderText('documents.searchPlaceholder'),
      { target: { value: 'budget' } },
    );
    await waitFor(
      () => {
        expect(mockDocumentsApi.listMine).toHaveBeenCalledWith(
          expect.objectContaining({
            keyword: 'budget',
            page: 1,
            size: 20,
          }),
          expect.anything(),
        );
      },
      { timeout: 2000 },
    );

    fireEvent.change(
      screen.getByPlaceholderText('documents.searchPlaceholder'),
      { target: { value: '' } },
    );
    fireEvent.click(
      within(treeRow('Work')).getByRole('button', { name: 'Work' }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.listMine).toHaveBeenCalledWith(
        expect.objectContaining({ folderId: 11, page: 1, size: 20 }),
        expect.anything(),
      );
    });

    fireEvent.click(
      screen
        .getByText('documents.folder.unfiled')
        .closest('button') as HTMLElement,
    );
    await waitFor(() => {
      expect(mockDocumentsApi.listMine).toHaveBeenCalledWith(
        expect.objectContaining({ folderId: 0, page: 1, size: 20 }),
        expect.anything(),
      );
    });
  });

  it('moves a document into the selected folder', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText('Quarterly plan')).toBeTruthy();
    });
    const card = document.querySelector('[data-doc-id="101"]') as HTMLElement;
    fireEvent.click(within(card).getByLabelText('documents.actions.move'));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText('documents.document.moveTitle'),
    ).toBeTruthy();
    fireEvent.change(
      within(dialog).getByLabelText('documents.document.moveTarget'),
      { target: { value: '12' } },
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'documents.actions.move' }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.moveDocument).toHaveBeenCalledWith(101, 12);
    });
  });

  it('supports both move and purge modes when deleting a folder', async () => {
    renderPage();
    await waitFor(() => {
      expect(treeRow('Work')).toBeTruthy();
    });
    const row = treeRow('Work');
    fireEvent.click(within(row).getByLabelText('documents.folder.deleteNamed'));
    let dialog = await screen.findByRole('dialog');
    expect(
      (dialog.querySelector('input[value="move"]') as HTMLInputElement).checked,
    ).toBe(true);
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'common.delete' }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.deleteFolder).toHaveBeenCalledWith(11, 'move');
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    fireEvent.click(within(row).getByLabelText('documents.folder.deleteNamed'));
    dialog = await screen.findByRole('dialog');
    const purgeRadio = dialog.querySelector(
      'input[value="purge"]',
    ) as HTMLInputElement;
    fireEvent.click(purgeRadio);
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'common.delete' }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.deleteFolder).toHaveBeenCalledWith(11, 'purge');
    });
  });

  it('deletes a batch of selected documents', async () => {
    renderPage();
    await waitFor(() => {
      expect(screen.getByText('Quarterly plan')).toBeTruthy();
    });
    fireEvent.click(screen.getAllByLabelText('documents.card.selectNamed')[0]);
    expect(screen.getByText('documents.list.selectedCount')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'documents.list.batchDelete' }),
    );
    await waitFor(() => {
      expect(mockDocumentsApi.batchDelete).toHaveBeenCalledWith([101]);
    });
  });

  it('opens a document preview from the docId deep link', async () => {
    mockLocation.search = '?docId=301';
    renderPage();
    await waitFor(() => {
      expect(mockDocumentsApi.get).toHaveBeenCalledWith(301, expect.anything());
    });
    await waitFor(() => {
      expect(screen.getByText('Deep linked doc')).toBeTruthy();
    });
  });

  it('keeps the page header and toolbar outside the workspace panes', async () => {
    const { container } = renderPage();
    await waitFor(() => {
      expect(screen.getByText('Quarterly plan')).toBeTruthy();
    });
    const page = container.querySelector('.documents-page');
    const header = page?.querySelector(':scope > .page-heading');
    const workspace = page?.querySelector(':scope > .documents-workspace');
    expect(header).not.toBeNull();
    expect(workspace).not.toBeNull();
    expect(workspace?.contains(header as Node)).toBe(false);
    expect(header?.querySelector('.doc-toolbar')).not.toBeNull();
    expect(header?.querySelector('.doc-search-input')).not.toBeNull();
    expect(workspace?.querySelector('.doc-folder-tree')).not.toBeNull();
    const main = workspace?.querySelector('.documents-main');
    expect(main).not.toBeNull();
    expect(main?.querySelector('.doc-list-pane')).not.toBeNull();
    expect(main?.querySelector('.pagination-row')).not.toBeNull();
  });

  it('shows read-only UI when write permissions are missing', async () => {
    mockAuth = {
      user: { username: 'alice', superAdmin: false },
      permissions: ['document:read'],
    };
    renderPage();
    await waitFor(() => {
      expect(screen.getByText('Quarterly plan')).toBeTruthy();
    });
    const card = document.querySelector('[data-doc-id="101"]') as HTMLElement;
    expect(within(card).queryByLabelText('common.edit')).toBeNull();
    expect(
      within(card).queryByLabelText('documents.actions.copyShareLink'),
    ).toBeNull();
    expect(within(card).queryByLabelText('common.delete')).toBeNull();
  });
});
