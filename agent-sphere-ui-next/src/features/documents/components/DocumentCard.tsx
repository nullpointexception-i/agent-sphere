import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  FileTextOutlined,
  FolderOutlined,
  MessageOutlined,
  ShareAltOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import type { DocumentSummaryVO } from '@/services/agentSphere/documents';
import {
  documentKind,
  documentKindLabelKey,
  documentPreviewText,
  documentUpdatedAt,
  formatDocumentSize,
} from '../documentModel';

export interface DocumentCardProps {
  document: DocumentSummaryVO;
  folderName?: string | null;
  selectable?: boolean;
  selected?: boolean;
  canWrite?: boolean;
  canDelete?: boolean;
  canShare?: boolean;
  canMove?: boolean;
  onToggleSelect?: () => void;
  onPreview: () => void;
  onEdit: () => void;
  onMove: () => void;
  onExport: () => void;
  onShare: () => void;
  onDelete: () => void;
}

export function DocumentCard(props: DocumentCardProps) {
  const intl = useIntl();
  const { document } = props;
  const kind = documentKind(document);
  const preview = documentPreviewText(document.preview);
  const updatedAt = documentUpdatedAt(document.updatedAt);
  const size = formatDocumentSize(document.contentLength);
  const title =
    document.title || intl.formatMessage({ id: 'documents.untitled' });
  const folderLabel =
    props.folderName || intl.formatMessage({ id: 'documents.folder.unfiled' });

  return (
    <article
      className={`doc-card ${props.selected ? 'is-selected' : ''}`}
      data-doc-id={document.id}
    >
      {props.selectable ? (
        <label className="doc-card-check">
          <input
            type="checkbox"
            checked={Boolean(props.selected)}
            aria-label={intl.formatMessage(
              { id: 'documents.card.selectNamed' },
              { title },
            )}
            onChange={() => props.onToggleSelect?.()}
          />
        </label>
      ) : null}
      <div className={`doc-type-badge kind-${kind}`}>
        <FileTextOutlined />
        <span>{intl.formatMessage({ id: documentKindLabelKey(kind) })}</span>
      </div>
      <div className="doc-card-main">
        <div className="doc-card-head">
          <button
            type="button"
            className="doc-card-title"
            title={title}
            onClick={props.onPreview}
          >
            {title}
          </button>
          <span className="doc-card-folder" title={folderLabel}>
            <FolderOutlined />
            <span>{folderLabel}</span>
          </span>
        </div>
        <p className="doc-card-preview">
          {preview || intl.formatMessage({ id: 'documents.card.noPreview' })}
        </p>
        <div className="doc-card-meta">
          <span>
            {intl.formatMessage(
              { id: 'documents.card.updatedAt' },
              { time: updatedAt },
            )}
          </span>
          <span className="doc-card-comments">
            <MessageOutlined />
            {intl.formatMessage(
              { id: 'documents.card.commentCount' },
              { count: document.commentCount ?? 0 },
            )}
          </span>
          {size ? (
            <span>
              {intl.formatMessage(
                { id: 'documents.card.characters' },
                { count: size },
              )}
            </span>
          ) : null}
          {document.createdBy ? (
            <span className="doc-card-owner">{document.createdBy}</span>
          ) : null}
        </div>
      </div>
      <div className="doc-card-actions">
        <button
          type="button"
          className="doc-icon-btn"
          aria-label={intl.formatMessage({ id: 'documents.actions.preview' })}
          title={intl.formatMessage({ id: 'documents.actions.preview' })}
          onClick={props.onPreview}
        >
          <EyeOutlined />
        </button>
        {props.canWrite ? (
          <button
            type="button"
            className="doc-icon-btn"
            aria-label={intl.formatMessage({ id: 'common.edit' })}
            title={intl.formatMessage({ id: 'common.edit' })}
            onClick={props.onEdit}
          >
            <EditOutlined />
          </button>
        ) : null}
        {props.canMove ? (
          <button
            type="button"
            className="doc-icon-btn"
            aria-label={intl.formatMessage({ id: 'documents.actions.move' })}
            title={intl.formatMessage({ id: 'documents.actions.move' })}
            onClick={props.onMove}
          >
            <FolderOutlined />
          </button>
        ) : null}
        <button
          type="button"
          className="doc-icon-btn"
          aria-label={intl.formatMessage({ id: 'documents.actions.export' })}
          title={intl.formatMessage({ id: 'documents.actions.export' })}
          onClick={props.onExport}
        >
          <DownloadOutlined />
        </button>
        {props.canShare ? (
          <button
            type="button"
            className="doc-icon-btn"
            aria-label={intl.formatMessage({
              id: 'documents.actions.copyShareLink',
            })}
            title={intl.formatMessage({
              id: 'documents.actions.copyShareLink',
            })}
            onClick={props.onShare}
          >
            <ShareAltOutlined />
          </button>
        ) : null}
        {props.canDelete ? (
          <button
            type="button"
            className="doc-icon-btn danger"
            aria-label={intl.formatMessage({ id: 'common.delete' })}
            title={intl.formatMessage({ id: 'common.delete' })}
            onClick={props.onDelete}
          >
            <DeleteOutlined />
          </button>
        ) : null}
      </div>
    </article>
  );
}
