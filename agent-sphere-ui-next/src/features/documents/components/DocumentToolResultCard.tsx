import { ExportOutlined, FileTextOutlined } from '@ant-design/icons';
import { history, useIntl } from '@umijs/max';
import { Button } from 'antd';
import { useState } from 'react';
import { ROUTES } from '@/constants/routes';
import type { DocumentVO } from '@/services/agentSphere/documents';
import { DOCUMENT_DEEP_LINK_PARAM } from '../constants';
import { useDocumentPreviewOptional } from '../DocumentPreviewContext';
import { documentPreviewText, documentUpdatedAt } from '../documentModel';
import { type DocWriteView, docWriteActionLabelKey } from '../docwriteModel';
import { DocumentPreviewDrawer } from './DocumentPreviewDrawer';
import '../documents.css';

interface DocumentToolResultCardProps {
  view: DocWriteView;
}

export function DocumentToolResultCard({ view }: DocumentToolResultCardProps) {
  const intl = useIntl();
  const previewContext = useDocumentPreviewOptional();
  const [previewOpen, setPreviewOpen] = useState(false);
  const actionKey = view.action && docWriteActionLabelKey(view.action);
  const title =
    view.title || intl.formatMessage({ id: 'chat.documentWrite.untitled' });
  const preview = documentPreviewText(view.preview || view.content);
  const time = view.updatedAt || view.createdAt;
  const hasDocumentId = view.documentId != null;
  const canOpen =
    hasDocumentId || Boolean(view.title) || view.documents.length > 0;

  const openPrimary = () => {
    if (hasDocumentId) {
      if (previewContext) {
        previewContext.openDocumentPreview(Number(view.documentId));
      } else {
        setPreviewOpen(true);
      }
    } else if (canOpen) {
      history.push(ROUTES.DOCUMENTS);
    }
  };

  const openDocumentCenter = () => {
    const target =
      view.documentId != null
        ? `${ROUTES.DOCUMENTS}?${DOCUMENT_DEEP_LINK_PARAM}=${view.documentId}`
        : ROUTES.DOCUMENTS;
    history.push(target);
  };

  const previewDocument: DocumentVO | null =
    view.documentId != null
      ? {
          id: view.documentId,
          title: view.title,
          preview: view.preview,
          content: view.content,
          version: view.version,
          createdAt: view.createdAt,
          updatedAt: view.updatedAt,
        }
      : null;

  return (
    <div className={`doc-write-card ${view.failed ? 'is-error' : ''}`}>
      <div className="doc-write-head">
        <span className="doc-write-icon">
          <FileTextOutlined />
        </span>
        <strong className="doc-write-title" title={title}>
          {title}
        </strong>
        {actionKey ? (
          <span className="doc-write-action">
            {intl.formatMessage({ id: actionKey })}
          </span>
        ) : null}
        {view.version != null ? (
          <span className="doc-write-version">v{view.version}</span>
        ) : null}
      </div>
      {preview ? (
        <p className="doc-write-preview" title={preview}>
          {preview}
        </p>
      ) : null}
      <div className="doc-write-foot">
        {time ? (
          <span className="doc-write-time">{documentUpdatedAt(time)}</span>
        ) : (
          <span />
        )}
        <span className="doc-write-actions">
          {canOpen ? (
            <Button
              size="small"
              type="primary"
              icon={<FileTextOutlined />}
              onClick={openPrimary}
            >
              {hasDocumentId
                ? intl.formatMessage({ id: 'chat.documentWrite.view' })
                : intl.formatMessage({
                    id: 'chat.documentWrite.openDocuments',
                  })}
            </Button>
          ) : null}
          <Button
            size="small"
            icon={<ExportOutlined />}
            title={intl.formatMessage({
              id: 'chat.documentWrite.openInDocuments',
            })}
            aria-label={intl.formatMessage({
              id: 'chat.documentWrite.openInDocuments',
            })}
            onClick={openDocumentCenter}
          />
        </span>
      </div>
      {!previewContext && previewOpen && view.documentId != null ? (
        <DocumentPreviewDrawer
          open={previewOpen}
          documentId={view.documentId}
          document={previewDocument}
          onClose={() => setPreviewOpen(false)}
        />
      ) : null}
    </div>
  );
}
