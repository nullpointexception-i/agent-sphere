import {
  FileTextOutlined,
  ReloadOutlined,
  SearchOutlined,
} from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Input } from 'antd';
import { useEffect, useState } from 'react';
import { BackendPagination } from '@/components/ui/BackendPagination';
import { useTenantId } from '@/hooks/useTenantId';
import {
  type DocumentSummaryVO,
  documentsApi,
} from '@/services/agentSphere/documents';
import { toErrorMessage } from '@/services/http';
import { DOCUMENT_PAGE_SIZE, DOCUMENT_SEARCH_DEBOUNCE_MS } from '../constants';
import { documentPreviewText, documentUpdatedAt } from '../documentModel';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { documentQueryKeys } from '../queryKeys';
import { DocumentEditDrawer } from './DocumentEditDrawer';
import { DocumentMoveModal } from './DocumentMoveModal';
import { DocumentPreviewDrawer } from './DocumentPreviewDrawer';
import '../documents.css';

export type DocumentCollectionMode = 'instance' | 'session';

export interface DocumentCollectionPanelProps {
  mode: DocumentCollectionMode;
  targetId: number;
  compact?: boolean;
  pageSize?: number;
  onOpenDocument?: (document: DocumentSummaryVO) => void;
  onOpenSession?: (sessionId: number) => void;
}

interface PreviewState {
  id: number;
  summary: DocumentSummaryVO | null;
}

export function DocumentCollectionPanel({
  mode,
  targetId,
  compact = false,
  pageSize = DOCUMENT_PAGE_SIZE,
  onOpenDocument,
  onOpenSession,
}: DocumentCollectionPanelProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const tenantId = useTenantId();
  const queryClient = useQueryClient();
  const [keywordInput, setKeywordInput] = useState('');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [editingDocument, setEditingDocument] =
    useState<DocumentSummaryVO | null>(null);
  const [movingDocument, setMovingDocument] =
    useState<DocumentSummaryVO | null>(null);
  const keyword = useDebouncedValue(
    keywordInput.trim(),
    DOCUMENT_SEARCH_DEBOUNCE_MS,
  );

  useEffect(() => {
    setPage(1);
  }, [keyword, mode, targetId]);

  const query = useQuery({
    queryKey: documentQueryKeys.collection(tenantId, mode, targetId, {
      page,
      size: pageSize,
      keyword,
    }),
    queryFn: ({ signal }) =>
      mode === 'instance'
        ? documentsApi.listByInstance(
            targetId,
            { page, size: pageSize, keyword: keyword || undefined },
            { signal },
          )
        : documentsApi.listBySession(
            targetId,
            { page, size: pageSize, keyword: keyword || undefined },
            { signal },
          ),
    enabled: Boolean(targetId),
  });
  const foldersQuery = useQuery({
    queryKey: documentQueryKeys.folders(tenantId),
    queryFn: ({ signal }) => documentsApi.folders({ signal }),
    enabled: movingDocument != null,
  });
  const records = query.data?.records ?? [];
  const total = query.data?.total ?? 0;
  const searchLabel = intl.formatMessage({
    id: 'documents.collection.searchPlaceholder',
  });

  const invalidateCollection = () => {
    void queryClient.invalidateQueries({
      queryKey: documentQueryKeys.collection(tenantId, mode, targetId, {
        page,
        size: pageSize,
        keyword,
      }),
    });
    void queryClient.invalidateQueries({
      queryKey: documentQueryKeys.all(tenantId),
    });
  };

  const openPreview = (doc: DocumentSummaryVO) => {
    setPreview({ id: doc.id, summary: doc });
    onOpenDocument?.(doc);
  };

  const handleCommentsChanged = () => {
    invalidateCollection();
  };

  const submitMove = async (folderId: number | null) => {
    if (!movingDocument) return;
    try {
      await documentsApi.moveDocument(movingDocument.id, folderId);
      message.success(intl.formatMessage({ id: 'documents.document.moved' }));
      setMovingDocument(null);
      invalidateCollection();
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.document.moveFailed' }),
        ),
      );
    }
  };

  const confirmDelete = (doc: DocumentSummaryVO) => {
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
          setPreview((previous) => (previous?.id === doc.id ? null : previous));
          setEditingDocument((previous) =>
            previous?.id === doc.id ? null : previous,
          );
          invalidateCollection();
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

  return (
    <div className={`doc-collection ${compact ? 'is-compact' : ''}`}>
      <div className="doc-collection-toolbar">
        <Input
          allowClear
          size="small"
          value={keywordInput}
          prefix={<SearchOutlined />}
          placeholder={searchLabel}
          aria-label={searchLabel}
          onChange={(event) => setKeywordInput(event.target.value)}
        />
        <Button
          size="small"
          icon={<ReloadOutlined />}
          title={intl.formatMessage({ id: 'common.refresh' })}
          aria-label={intl.formatMessage({ id: 'common.refresh' })}
          loading={query.isFetching}
          onClick={() => void query.refetch()}
        />
      </div>

      {query.isLoading && records.length === 0 ? (
        <div className="doc-state compact">
          <span className="doc-spinner" aria-hidden="true" />
          <span>{intl.formatMessage({ id: 'common.loading' })}</span>
        </div>
      ) : query.isError ? (
        <div className="doc-state compact">
          <span>
            {intl.formatMessage({ id: 'documents.collection.loadFailed' })}
          </span>
          <Button size="small" onClick={() => void query.refetch()}>
            {intl.formatMessage({ id: 'common.retry' })}
          </Button>
        </div>
      ) : records.length === 0 ? (
        <div className="doc-state compact">
          <span>
            {intl.formatMessage({
              id:
                mode === 'instance'
                  ? 'documents.collection.emptyInstance'
                  : 'documents.collection.emptySession',
            })}
          </span>
        </div>
      ) : (
        <div className="doc-collection-list">
          {records.map((doc) => {
            const previewText = documentPreviewText(doc.preview, 140);
            return (
              <article
                key={doc.id}
                className="doc-collection-item"
                onClick={() => openPreview(doc)}
              >
                <div className="doc-collection-item-head">
                  <button
                    type="button"
                    className="doc-collection-title"
                    onClick={(event) => {
                      event.stopPropagation();
                      openPreview(doc);
                    }}
                  >
                    <FileTextOutlined />
                    <span>
                      {doc.title ||
                        intl.formatMessage({ id: 'documents.untitled' })}
                    </span>
                  </button>
                  <span className="doc-collection-time">
                    {documentUpdatedAt(doc.updatedAt)}
                  </span>
                </div>
                {previewText ? (
                  <p className="doc-collection-preview">{previewText}</p>
                ) : null}
                <div className="doc-collection-meta">
                  <span>
                    {intl.formatMessage(
                      { id: 'documents.card.commentCount' },
                      { count: doc.commentCount ?? 0 },
                    )}
                  </span>
                  {mode === 'instance' && doc.sessionId != null ? (
                    onOpenSession ? (
                      <button
                        type="button"
                        className="doc-link-btn"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenSession(doc.sessionId as number);
                        }}
                      >
                        {intl.formatMessage(
                          { id: 'documents.collection.session' },
                          { id: doc.sessionId },
                        )}
                      </button>
                    ) : (
                      <span>
                        {intl.formatMessage(
                          { id: 'documents.collection.session' },
                          { id: doc.sessionId },
                        )}
                      </span>
                    )
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {records.length > 0 || total > 0 ? (
        <BackendPagination
          page={page}
          pageSize={pageSize}
          total={total}
          onChange={setPage}
        />
      ) : null}

      {preview ? (
        <DocumentPreviewDrawer
          open
          documentId={preview.id}
          document={preview.summary}
          onClose={() => setPreview(null)}
          onEdit={(detail) => setEditingDocument(detail)}
          onMove={(doc) => setMovingDocument(doc)}
          onDelete={(doc) => confirmDelete(doc)}
          onCommentsChanged={handleCommentsChanged}
        />
      ) : null}
      <DocumentEditDrawer
        open={editingDocument != null}
        document={editingDocument}
        onClose={() => setEditingDocument(null)}
        onSaved={() => {
          setEditingDocument(null);
          invalidateCollection();
        }}
      />
      <DocumentMoveModal
        open={movingDocument != null}
        document={movingDocument}
        folders={foldersQuery.data ?? []}
        onClose={() => setMovingDocument(null)}
        onSubmit={submitMove}
      />
    </div>
  );
}
