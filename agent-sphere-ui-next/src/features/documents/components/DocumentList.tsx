import { DeleteOutlined, ReloadOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { Button } from 'antd';
import { BackendPagination } from '@/components/ui/BackendPagination';
import type { DocumentSummaryVO } from '@/services/agentSphere/documents';
import { DOCUMENT_SCOPE, type DocumentScopeValue } from '../constants';
import { DocumentCard } from './DocumentCard';

export type DocumentCardAction =
  'preview' | 'edit' | 'move' | 'export' | 'share' | 'delete';

interface DocumentListProps {
  scope: DocumentScopeValue;
  onScopeChange: (scope: DocumentScopeValue) => void;
  canViewTeam: boolean;
  heading: string;
  emptyLabelId: string;
  loading: boolean;
  error: boolean;
  records: DocumentSummaryVO[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  onRetry: () => void;
  canUpdate: boolean;
  canDelete: boolean;
  canShare: boolean;
  canModify: (doc: DocumentSummaryVO) => boolean;
  folderNameFor: (doc: DocumentSummaryVO) => string | null;
  selectedIds: Set<number>;
  onToggleSelect: (id: number) => void;
  onToggleSelectAll: () => void;
  onClearSelection: () => void;
  onBatchDelete: () => void;
  onAction: (action: DocumentCardAction, doc: DocumentSummaryVO) => void;
}

export function DocumentList(props: DocumentListProps) {
  const intl = useIntl();
  const selectableRecords = props.records.filter(
    (doc) =>
      props.scope === DOCUMENT_SCOPE.MINE &&
      props.canDelete &&
      props.canModify(doc),
  );
  const allSelected =
    selectableRecords.length > 0 &&
    selectableRecords.every((doc) => props.selectedIds.has(doc.id));

  return (
    <section className="doc-list-pane">
      <div className="doc-list-top">
        <div className="pill-tabs doc-scope-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={props.scope === DOCUMENT_SCOPE.MINE}
            className={props.scope === DOCUMENT_SCOPE.MINE ? 'active' : ''}
            onClick={() => props.onScopeChange(DOCUMENT_SCOPE.MINE)}
          >
            {intl.formatMessage({ id: 'documents.scope.mine' })}
          </button>
          {props.canViewTeam ? (
            <button
              type="button"
              role="tab"
              aria-selected={props.scope === DOCUMENT_SCOPE.TEAM}
              className={props.scope === DOCUMENT_SCOPE.TEAM ? 'active' : ''}
              onClick={() => props.onScopeChange(DOCUMENT_SCOPE.TEAM)}
            >
              {intl.formatMessage({ id: 'documents.scope.team' })}
            </button>
          ) : null}
        </div>
        <div className="doc-list-head-right">
          {selectableRecords.length ? (
            <label className="doc-select-all">
              <input
                type="checkbox"
                checked={allSelected}
                aria-label={intl.formatMessage({
                  id: 'documents.list.selectAll',
                })}
                onChange={props.onToggleSelectAll}
              />
              <span>
                {intl.formatMessage({ id: 'documents.list.selectAll' })}
              </span>
            </label>
          ) : null}
          <span className="doc-list-heading">{props.heading}</span>
        </div>
      </div>

      {props.selectedIds.size > 0 ? (
        <div className="doc-batch-bar">
          <span>
            {intl.formatMessage(
              { id: 'documents.list.selectedCount' },
              { count: props.selectedIds.size },
            )}
          </span>
          <span className="doc-batch-actions">
            <button
              type="button"
              className="doc-link-btn"
              onClick={props.onClearSelection}
            >
              {intl.formatMessage({ id: 'documents.list.clearSelection' })}
            </button>
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={props.onBatchDelete}
            >
              {intl.formatMessage({ id: 'documents.list.batchDelete' })}
            </Button>
          </span>
        </div>
      ) : null}

      {props.loading && props.records.length === 0 ? (
        <div className="doc-state">
          <span className="doc-spinner" aria-hidden="true" />
          <span>{intl.formatMessage({ id: 'common.loading' })}</span>
        </div>
      ) : props.error ? (
        <div className="doc-state">
          <span>{intl.formatMessage({ id: 'documents.error.loadList' })}</span>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={props.onRetry}
          >
            {intl.formatMessage({ id: 'common.retry' })}
          </Button>
        </div>
      ) : props.records.length === 0 ? (
        <div className="doc-state">
          <span>{intl.formatMessage({ id: props.emptyLabelId })}</span>
        </div>
      ) : (
        <div className="doc-card-list">
          {props.records.map((doc) => {
            const owns = props.canModify(doc);
            const canWrite = props.canUpdate && owns;
            const canDelete = props.canDelete && owns;
            const canShare = props.canShare && owns;
            const selectable = props.scope === DOCUMENT_SCOPE.MINE && canDelete;
            return (
              <DocumentCard
                key={doc.id}
                document={doc}
                folderName={props.folderNameFor(doc)}
                selectable={selectable}
                selected={props.selectedIds.has(doc.id)}
                canWrite={canWrite}
                canDelete={canDelete}
                canShare={canShare}
                canMove={canWrite}
                onToggleSelect={() => props.onToggleSelect(doc.id)}
                onPreview={() => props.onAction('preview', doc)}
                onEdit={() => props.onAction('edit', doc)}
                onMove={() => props.onAction('move', doc)}
                onExport={() => props.onAction('export', doc)}
                onShare={() => props.onAction('share', doc)}
                onDelete={() => props.onAction('delete', doc)}
              />
            );
          })}
        </div>
      )}

      {props.records.length > 0 || props.total > 0 ? (
        <BackendPagination
          page={props.page}
          pageSize={props.pageSize}
          total={props.total}
          onChange={props.onPageChange}
        />
      ) : null}
    </section>
  );
}
