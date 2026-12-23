import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl, useLocation } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import {
  type DocumentFolderVO,
  type DocumentSummaryVO,
  documentsApi,
} from '@/services/agentSphere/documents';
import { isSuperAdminUser } from '@/services/auth';
import { toErrorMessage } from '@/services/http';
import { DocumentEditDrawer } from './components/DocumentEditDrawer';
import { DocumentFolderDeleteModal } from './components/DocumentFolderDeleteModal';
import { DocumentFolderFormModal } from './components/DocumentFolderFormModal';
import { DocumentFolderMoveModal } from './components/DocumentFolderMoveModal';
import { DocumentFolderTree } from './components/DocumentFolderTree';
import {
  type DocumentCardAction,
  DocumentList,
} from './components/DocumentList';
import { DocumentMoveModal } from './components/DocumentMoveModal';
import { DocumentPreviewDrawer } from './components/DocumentPreviewDrawer';
import { DocumentToolbar } from './components/DocumentToolbar';
import {
  DOCUMENT_COUNT_QUERY_SIZE,
  DOCUMENT_DEEP_LINK_PARAM,
  DOCUMENT_FOLDER,
  DOCUMENT_PAGE_SIZE,
  DOCUMENT_SCOPE,
  DOCUMENT_SEARCH_DEBOUNCE_MS,
  type DocumentFolderDeleteModeValue,
  type DocumentScopeValue,
} from './constants';
import {
  ALL_DOCUMENTS_SELECTION,
  canWriteDocument,
  type DocumentSelection,
  documentDownloadName,
  downloadDocumentText,
  folderDisplayLabel,
  parseDocumentId,
  selectionQueryFolderId,
} from './documentModel';
import { useDebouncedValue } from './hooks/useDebouncedValue';
import { documentQueryKeys } from './queryKeys';
import { copyDocumentShareLink } from './share';
import { descendantFolderIds } from './wikiModel';
import './documents.css';

type FolderFormState =
  | { mode: 'create'; parentId: number | null }
  | { mode: 'rename'; folder: DocumentFolderVO }
  | null;

interface PreviewState {
  id: number;
  summary: DocumentSummaryVO | null;
}

export function DocumentsPage() {
  const intl = useIntl();
  const location = useLocation();
  const { message, modal } = AntApp.useApp();
  const { user, permissions } = useAuth();
  const tenantId = useTenantId();
  const queryClient = useQueryClient();

  const canRead = hasPermission(permissions, PERMISSIONS.DOCUMENT_READ);
  const canCreateFolder = hasPermission(
    permissions,
    PERMISSIONS.DOCUMENT_CREATE,
  );
  const canUpdateFolder = hasPermission(
    permissions,
    PERMISSIONS.DOCUMENT_UPDATE,
  );
  const canDeleteFolder = hasPermission(
    permissions,
    PERMISSIONS.DOCUMENT_DELETE,
  );
  const canUpdateDoc = hasPermission(permissions, PERMISSIONS.DOCUMENT_UPDATE);
  const canDeleteDoc = hasPermission(permissions, PERMISSIONS.DOCUMENT_DELETE);
  const canShareDoc = hasPermission(permissions, PERMISSIONS.DOCUMENT_SHARE);
  const canViewTeam = canRead;
  const superAdmin = isSuperAdminUser(user);

  const [scope, setScope] = useState<DocumentScopeValue>(DOCUMENT_SCOPE.MINE);
  const [keywordInput, setKeywordInput] = useState('');
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState<DocumentSelection>(
    ALL_DOCUMENTS_SELECTION,
  );
  const [selectedIds, setSelectedIds] = useState<Set<number>>(
    () => new Set<number>(),
  );
  const [folderForm, setFolderForm] = useState<FolderFormState>(null);
  const [folderMove, setFolderMove] = useState<DocumentFolderVO | null>(null);
  const [folderDelete, setFolderDelete] = useState<DocumentFolderVO | null>(
    null,
  );
  const [documentMove, setDocumentMove] = useState<DocumentSummaryVO | null>(
    null,
  );
  const [editingDocument, setEditingDocument] =
    useState<DocumentSummaryVO | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);

  const debouncedKeyword = useDebouncedValue(
    keywordInput.trim(),
    DOCUMENT_SEARCH_DEBOUNCE_MS,
  );
  const selectionKey =
    selection.type === 'folder'
      ? `folder:${selection.folderId}`
      : selection.type;

  useEffect(() => {
    setPage(1);
    setSelectedIds(new Set<number>());
  }, [debouncedKeyword, scope, selectionKey]);

  const deepLinkDocId = parseDocumentId(
    new URLSearchParams(location.search || '').get(DOCUMENT_DEEP_LINK_PARAM),
  );
  useEffect(() => {
    if (deepLinkDocId != null) {
      setPreview({ id: deepLinkDocId, summary: null });
    }
  }, [deepLinkDocId]);

  const foldersQuery = useQuery({
    queryKey: documentQueryKeys.folders(tenantId),
    queryFn: ({ signal }) => documentsApi.folders({ signal }),
    enabled: canRead,
  });
  const allCountQuery = useQuery({
    queryKey: documentQueryKeys.mineCount(tenantId, 'all'),
    queryFn: ({ signal }) =>
      documentsApi.listMine(
        { page: 1, size: DOCUMENT_COUNT_QUERY_SIZE },
        { signal },
      ),
    enabled: canRead,
  });
  const unfiledCountQuery = useQuery({
    queryKey: documentQueryKeys.mineCount(tenantId, 'unfiled'),
    queryFn: ({ signal }) =>
      documentsApi.listMine(
        {
          folderId: DOCUMENT_FOLDER.UNFILED_ID,
          page: 1,
          size: DOCUMENT_COUNT_QUERY_SIZE,
        },
        { signal },
      ),
    enabled: canRead,
  });

  const keyword = debouncedKeyword;
  const queryFolderId = selectionQueryFolderId(selection);
  const mineQuery = useQuery({
    queryKey: documentQueryKeys.minePage(tenantId, {
      page,
      size: DOCUMENT_PAGE_SIZE,
      keyword,
      folderId: queryFolderId,
    }),
    queryFn: ({ signal }) =>
      documentsApi.listMine(
        {
          page,
          size: DOCUMENT_PAGE_SIZE,
          keyword: keyword || undefined,
          folderId: queryFolderId,
        },
        { signal },
      ),
    enabled: canRead && scope === DOCUMENT_SCOPE.MINE,
  });
  const teamQuery = useQuery({
    queryKey: documentQueryKeys.teamPage(tenantId, {
      page,
      size: DOCUMENT_PAGE_SIZE,
      keyword,
    }),
    queryFn: ({ signal }) =>
      documentsApi.listTeam(
        {
          page,
          size: DOCUMENT_PAGE_SIZE,
          keyword: keyword || undefined,
        },
        { signal },
      ),
    enabled: canRead && canViewTeam && scope === DOCUMENT_SCOPE.TEAM,
  });
  const activeQuery = scope === DOCUMENT_SCOPE.MINE ? mineQuery : teamQuery;
  const records = activeQuery.data?.records ?? [];
  const total = activeQuery.data?.total ?? 0;
  const folders = foldersQuery.data ?? [];

  const folderMap = useMemo(
    () => new Map(folders.map((folder) => [folder.id, folder])),
    [folders],
  );
  const systemRootLabel = intl.formatMessage({
    id: 'documents.folder.instanceRoot',
  });

  const invalidateDocuments = () => {
    void queryClient.invalidateQueries({
      queryKey: documentQueryKeys.all(tenantId),
    });
  };

  const canModify = (doc: DocumentSummaryVO) =>
    canWriteDocument(doc, user?.username, superAdmin);

  const folderNameFor = (doc: DocumentSummaryVO): string | null => {
    if (doc.folderId == null || doc.folderId === DOCUMENT_FOLDER.UNFILED_ID) {
      return null;
    }
    if (scope === DOCUMENT_SCOPE.TEAM) {
      return intl.formatMessage(
        { id: 'documents.folder.numbered' },
        { id: doc.folderId },
      );
    }
    const folder = folderMap.get(doc.folderId);
    if (!folder) {
      return intl.formatMessage(
        { id: 'documents.folder.numbered' },
        { id: doc.folderId },
      );
    }
    return folderDisplayLabel(folder, systemRootLabel);
  };

  const selectedFolderName = (() => {
    if (selection.type === 'all') {
      return intl.formatMessage({ id: 'documents.folder.all' });
    }
    if (selection.type === 'unfiled') {
      return intl.formatMessage({ id: 'documents.folder.unfiled' });
    }
    const folder =
      selection.folderId != null
        ? folderMap.get(selection.folderId)
        : undefined;
    return folder
      ? folderDisplayLabel(folder, systemRootLabel)
      : intl.formatMessage({ id: 'documents.folder.all' });
  })();

  const listHeading = keyword
    ? intl.formatMessage({ id: 'documents.searchResults' }, { keyword })
    : scope === DOCUMENT_SCOPE.TEAM
      ? intl.formatMessage({ id: 'documents.scope.team' })
      : selectedFolderName;

  const emptyLabelId = keyword
    ? 'documents.empty.search'
    : scope === DOCUMENT_SCOPE.TEAM
      ? 'documents.empty.team'
      : selection.type === 'all'
        ? 'documents.empty.mine'
        : selection.type === 'unfiled'
          ? 'documents.empty.unfiled'
          : 'documents.empty.folder';

  const handleScopeChange = (nextScope: DocumentScopeValue) => {
    setScope(nextScope);
  };

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    setSelectedIds(new Set<number>());
  };

  const handleSelectFolder = (nextSelection: DocumentSelection) => {
    if (scope === DOCUMENT_SCOPE.TEAM) {
      setScope(DOCUMENT_SCOPE.MINE);
    }
    setSelection(nextSelection);
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectableOnPage = records.filter(
    (doc) => scope === DOCUMENT_SCOPE.MINE && canDeleteDoc && canModify(doc),
  );

  const toggleSelectAll = () => {
    setSelectedIds((previous) => {
      const next = new Set(previous);
      const allSelected =
        selectableOnPage.length > 0 &&
        selectableOnPage.every((doc) => next.has(doc.id));
      for (const doc of selectableOnPage) {
        if (allSelected) next.delete(doc.id);
        else next.add(doc.id);
      }
      return next;
    });
  };

  const submitFolderForm = async (name: string) => {
    if (!folderForm) return;
    try {
      if (folderForm.mode === 'create') {
        await documentsApi.createFolder({
          name,
          parentId: folderForm.parentId,
        });
        message.success(intl.formatMessage({ id: 'documents.folder.created' }));
      } else {
        await documentsApi.updateFolder(folderForm.folder.id, { name });
        message.success(intl.formatMessage({ id: 'documents.folder.renamed' }));
      }
      setFolderForm(null);
      invalidateDocuments();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.folder.saveFailed' }),
        ),
      );
    }
  };

  const submitFolderMove = async (parentId: number | null) => {
    if (!folderMove) return;
    try {
      await documentsApi.updateFolder(
        folderMove.id,
        parentId == null ? { moveToRoot: true } : { parentId },
      );
      message.success(intl.formatMessage({ id: 'documents.folder.moved' }));
      setFolderMove(null);
      invalidateDocuments();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.folder.moveFailed' }),
        ),
      );
    }
  };

  const submitFolderDelete = async (mode: DocumentFolderDeleteModeValue) => {
    if (!folderDelete) return;
    try {
      const removedIds = new Set(descendantFolderIds(folders, folderDelete.id));
      await documentsApi.deleteFolder(folderDelete.id, mode);
      message.success(intl.formatMessage({ id: 'documents.folder.deleted' }));
      if (
        selection.type === 'folder' &&
        selection.folderId != null &&
        removedIds.has(selection.folderId)
      ) {
        setSelection(ALL_DOCUMENTS_SELECTION);
      }
      setFolderDelete(null);
      invalidateDocuments();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.folder.deleteFailed' }),
        ),
      );
    }
  };

  const submitDocumentMove = async (folderId: number | null) => {
    if (!documentMove) return;
    try {
      await documentsApi.moveDocument(documentMove.id, folderId);
      message.success(intl.formatMessage({ id: 'documents.document.moved' }));
      setDocumentMove(null);
      invalidateDocuments();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.document.moveFailed' }),
        ),
      );
    }
  };

  const exportDocument = async (doc: DocumentSummaryVO) => {
    try {
      const detail = await documentsApi.get(doc.id);
      downloadDocumentText(documentDownloadName(detail), detail.content || '');
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.error.loadDocument' }),
        ),
      );
    }
  };

  const shareDocument = async (doc: DocumentSummaryVO) => {
    try {
      const result = await copyDocumentShareLink(doc.id);
      if (result.copied) {
        message.success(intl.formatMessage({ id: 'documents.share.copied' }));
      } else {
        message.warning(
          intl.formatMessage(
            { id: 'documents.share.copyFailed' },
            { url: result.url },
          ),
        );
      }
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.share.failed' }),
        ),
      );
    }
  };

  const confirmDeleteDocument = (doc: DocumentSummaryVO) => {
    modal.confirm({
      title: intl.formatMessage({
        id: 'documents.document.deleteConfirmTitle',
      }),
      content: doc.title,
      okText: intl.formatMessage({ id: 'common.delete' }),
      cancelText: intl.formatMessage({ id: 'common.cancel' }),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await documentsApi.delete(doc.id);
          message.success(
            intl.formatMessage({ id: 'documents.document.deleted' }),
          );
          setSelectedIds((previous) => {
            if (!previous.has(doc.id)) return previous;
            const next = new Set(previous);
            next.delete(doc.id);
            return next;
          });
          setPreview((previous) => (previous?.id === doc.id ? null : previous));
          setEditingDocument((previous) =>
            previous?.id === doc.id ? null : previous,
          );
          invalidateDocuments();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({
                id: 'documents.document.deleteFailed',
              }),
            ),
          );
        }
      },
    });
  };

  const confirmBatchDelete = () => {
    const ids = Array.from(selectedIds);
    if (!ids.length) return;
    modal.confirm({
      title: intl.formatMessage({
        id: 'documents.document.batchDeleteConfirmTitle',
      }),
      content: intl.formatMessage(
        { id: 'documents.document.batchDeleteConfirmContent' },
        { count: ids.length },
      ),
      okText: intl.formatMessage({ id: 'common.delete' }),
      cancelText: intl.formatMessage({ id: 'common.cancel' }),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await documentsApi.batchDelete(ids);
          message.success(
            intl.formatMessage({ id: 'documents.document.batchDeleted' }),
          );
          setSelectedIds(new Set<number>());
          setPreview((previous) =>
            previous && ids.includes(previous.id) ? null : previous,
          );
          invalidateDocuments();
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({
                id: 'documents.document.deleteFailed',
              }),
            ),
          );
        }
      },
    });
  };

  const handleCardAction = (
    action: DocumentCardAction,
    doc: DocumentSummaryVO,
  ) => {
    if (action === 'preview') setPreview({ id: doc.id, summary: doc });
    else if (action === 'edit') setEditingDocument(doc);
    else if (action === 'move') setDocumentMove(doc);
    else if (action === 'export') void exportDocument(doc);
    else if (action === 'share') void shareDocument(doc);
    else if (action === 'delete') confirmDeleteDocument(doc);
  };

  const refreshAll = () => {
    invalidateDocuments();
    void foldersQuery.refetch();
  };

  return (
    <div className="page-surface documents-page">
      <PageHeader
        title={intl.formatMessage({ id: 'documents.title' })}
        description={intl.formatMessage({ id: 'documents.description' })}
        extra={
          <DocumentToolbar
            keyword={keywordInput}
            onKeywordChange={setKeywordInput}
            refreshing={activeQuery.isFetching}
            onRefresh={refreshAll}
            canCreateFolder={canRead && canCreateFolder}
            onCreateFolder={() =>
              setFolderForm({ mode: 'create', parentId: null })
            }
          />
        }
      />
      {!canRead ? (
        <div className="doc-state">
          <span>{intl.formatMessage({ id: 'documents.error.forbidden' })}</span>
        </div>
      ) : (
        <div className="documents-workspace">
          <DocumentFolderTree
            folders={folders}
            loading={foldersQuery.isLoading}
            error={foldersQuery.isError}
            selected={selection}
            allCount={allCountQuery.data?.total}
            unfiledCount={unfiledCountQuery.data?.total}
            canCreate={canCreateFolder}
            canUpdate={canUpdateFolder}
            canDelete={canDeleteFolder}
            onRetry={() => void foldersQuery.refetch()}
            onSelect={handleSelectFolder}
            onCreateFolder={(parentId) =>
              setFolderForm({ mode: 'create', parentId })
            }
            onRenameFolder={(folder) =>
              setFolderForm({ mode: 'rename', folder })
            }
            onMoveFolder={(folder) => setFolderMove(folder)}
            onDeleteFolder={(folder) => setFolderDelete(folder)}
          />
          <div className="documents-main">
            <DocumentList
              scope={scope}
              onScopeChange={handleScopeChange}
              canViewTeam={canViewTeam}
              heading={listHeading}
              emptyLabelId={emptyLabelId}
              loading={activeQuery.isLoading}
              error={activeQuery.isError}
              records={records}
              total={total}
              page={page}
              pageSize={DOCUMENT_PAGE_SIZE}
              onPageChange={handlePageChange}
              onRetry={() => void activeQuery.refetch()}
              canUpdate={canUpdateDoc}
              canDelete={canDeleteDoc}
              canShare={canShareDoc}
              canModify={canModify}
              folderNameFor={folderNameFor}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelect}
              onToggleSelectAll={toggleSelectAll}
              onClearSelection={() => setSelectedIds(new Set<number>())}
              onBatchDelete={confirmBatchDelete}
              onAction={handleCardAction}
            />
          </div>
        </div>
      )}

      <DocumentFolderFormModal
        open={folderForm != null}
        mode={folderForm?.mode === 'rename' ? 'rename' : 'create'}
        initialName={
          folderForm?.mode === 'rename' ? folderForm.folder.name : ''
        }
        onClose={() => setFolderForm(null)}
        onSubmit={submitFolderForm}
      />
      <DocumentFolderMoveModal
        open={folderMove != null}
        folder={folderMove}
        folders={folders}
        onClose={() => setFolderMove(null)}
        onSubmit={submitFolderMove}
      />
      <DocumentFolderDeleteModal
        open={folderDelete != null}
        folder={folderDelete}
        onClose={() => setFolderDelete(null)}
        onSubmit={submitFolderDelete}
      />
      <DocumentMoveModal
        open={documentMove != null}
        document={documentMove}
        folders={folders}
        onClose={() => setDocumentMove(null)}
        onSubmit={submitDocumentMove}
      />
      <DocumentEditDrawer
        open={editingDocument != null}
        document={editingDocument}
        onClose={() => setEditingDocument(null)}
        onSaved={() => {
          setEditingDocument(null);
          invalidateDocuments();
        }}
      />
      <DocumentPreviewDrawer
        open={preview != null}
        documentId={preview?.id ?? null}
        document={preview?.summary ?? null}
        onClose={() => setPreview(null)}
        onEdit={(detail) => setEditingDocument(detail)}
        onMove={(doc) => setDocumentMove(doc as DocumentSummaryVO)}
        onDelete={(doc) => confirmDeleteDocument(doc)}
        onCommentsChanged={invalidateDocuments}
      />
    </div>
  );
}
