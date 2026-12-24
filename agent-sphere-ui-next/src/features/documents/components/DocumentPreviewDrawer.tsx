import {
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  ExportOutlined,
  FolderOutlined,
  ShareAltOutlined,
} from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { history, useIntl } from '@umijs/max';
import { App as AntApp, Button, Drawer } from 'antd';
import { useMemo, useRef, useState } from 'react';
import { Markdown } from '@/components/ui/Markdown';
import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/contexts/AuthContext';
import { useTenantId } from '@/hooks/useTenantId';
import {
  type DocumentSummaryVO,
  type DocumentVO,
  documentsApi,
} from '@/services/agentSphere/documents';
import { isSuperAdminUser } from '@/services/auth';
import { toErrorMessage } from '@/services/http';
import { DOCUMENT_DEEP_LINK_PARAM } from '../constants';
import {
  canWriteDocument,
  documentDownloadName,
  documentUpdatedAt,
  downloadDocumentText,
  formatDocumentSize,
} from '../documentModel';
import { documentQueryKeys } from '../queryKeys';
import { copyDocumentShareLink } from '../share';
import { extractToc } from '../wikiModel';
import { DocumentCommentList } from './DocumentCommentList';
import { DocumentToc } from './DocumentToc';
import '../documents.css';

export interface DocumentPreviewDrawerProps {
  open: boolean;
  documentId?: number | null;
  document?: DocumentSummaryVO | DocumentVO | null;
  readOnly?: boolean;
  onClose: () => void;
  onEdit?: (document: DocumentVO) => void;
  onMove?: (document: DocumentSummaryVO) => void;
  onDelete?: (document: DocumentSummaryVO) => void;
  onCommentsChanged?: () => void;
  onOpenInCenter?: () => void;
}

function detailFromProps(
  document: DocumentSummaryVO | DocumentVO | null | undefined,
): DocumentVO | null {
  if (!document) return null;
  if ('content' in document) return document as DocumentVO;
  return null;
}

export function DocumentPreviewDrawer(props: DocumentPreviewDrawerProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const tenantId = useTenantId();
  const { user, permissions } = useAuth();
  const contentRef = useRef<HTMLDivElement>(null);
  const [sharing, setSharing] = useState(false);
  const resolvedId = props.documentId ?? props.document?.id ?? null;

  const detailQuery = useQuery({
    queryKey: documentQueryKeys.detail(tenantId, resolvedId),
    queryFn: ({ signal }) => documentsApi.get(resolvedId as number, { signal }),
    enabled: props.open && resolvedId != null,
  });
  const detail = detailQuery.data ?? detailFromProps(props.document) ?? null;
  const content = detail?.content || '';
  const toc = useMemo(() => extractToc(content), [content]);

  const jumpToHeading = (index: number) => {
    const headings = contentRef.current?.querySelectorAll<HTMLElement>(
      'h1, h2, h3, h4, h5, h6',
    );
    const target = headings?.[index];
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const superAdmin = isSuperAdminUser(user);
  const owns = canWriteDocument(
    detail ?? props.document,
    user?.username,
    superAdmin,
  );
  const canUpdate =
    !props.readOnly &&
    owns &&
    hasPermission(permissions, PERMISSIONS.DOCUMENT_UPDATE);
  const canDelete =
    !props.readOnly &&
    owns &&
    hasPermission(permissions, PERMISSIONS.DOCUMENT_DELETE);
  const canShare =
    !props.readOnly &&
    owns &&
    hasPermission(permissions, PERMISSIONS.DOCUMENT_SHARE);

  const handleExport = () => {
    if (!detail) return;
    downloadDocumentText(documentDownloadName(detail), detail.content || '');
  };

  const handleShare = async () => {
    if (resolvedId == null || sharing) return;
    setSharing(true);
    try {
      const result = await copyDocumentShareLink(resolvedId);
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
    } finally {
      setSharing(false);
    }
  };

  const title =
    detail?.title ||
    props.document?.title ||
    intl.formatMessage({ id: 'documents.untitled' });

  const openInCenter = () => {
    if (props.onOpenInCenter) {
      props.onOpenInCenter();
    } else if (resolvedId != null) {
      history.push(
        `${ROUTES.DOCUMENTS}?${DOCUMENT_DEEP_LINK_PARAM}=${resolvedId}`,
      );
    }
    props.onClose();
  };

  const footer = (
    <div className="doc-preview-actions">
      {resolvedId != null ? (
        <Button icon={<ExportOutlined />} onClick={openInCenter}>
          {intl.formatMessage({ id: 'documents.actions.openInCenter' })}
        </Button>
      ) : null}
      {canUpdate && props.onMove ? (
        <Button
          icon={<FolderOutlined />}
          disabled={!detail}
          onClick={() => detail && props.onMove?.(detail)}
        >
          {intl.formatMessage({ id: 'documents.actions.move' })}
        </Button>
      ) : null}
      <Button
        icon={<DownloadOutlined />}
        disabled={!detail}
        onClick={handleExport}
      >
        {intl.formatMessage({ id: 'documents.actions.export' })}
      </Button>
      {canShare ? (
        <Button
          icon={<ShareAltOutlined />}
          loading={sharing}
          disabled={!detail}
          onClick={() => void handleShare()}
        >
          {intl.formatMessage({ id: 'documents.actions.copyShareLink' })}
        </Button>
      ) : null}
      {canDelete && props.onDelete ? (
        <Button
          danger
          icon={<DeleteOutlined />}
          disabled={!detail}
          onClick={() => detail && props.onDelete?.(detail)}
        >
          {intl.formatMessage({ id: 'common.delete' })}
        </Button>
      ) : null}
      {canUpdate && props.onEdit ? (
        <Button
          type="primary"
          icon={<EditOutlined />}
          disabled={!detail}
          onClick={() => detail && props.onEdit?.(detail)}
        >
          {intl.formatMessage({ id: 'common.edit' })}
        </Button>
      ) : null}
    </div>
  );

  return (
    <Drawer
      open={props.open}
      onClose={props.onClose}
      width={1080}
      title={title}
      footer={footer}
      rootClassName="doc-preview-drawer"
      destroyOnHidden
    >
      {detailQuery.isLoading && !detail ? (
        <div className="doc-state">
          <span className="doc-spinner" aria-hidden="true" />
          <span>{intl.formatMessage({ id: 'common.loading' })}</span>
        </div>
      ) : detailQuery.isError && !detail ? (
        <div className="doc-state">
          <span>
            {intl.formatMessage({ id: 'documents.preview.loadFailed' })}
          </span>
          <Button size="small" onClick={() => void detailQuery.refetch()}>
            {intl.formatMessage({ id: 'common.retry' })}
          </Button>
        </div>
      ) : detail ? (
        <div className="doc-preview-layout">
          <div className="doc-preview-main">
            <div className="doc-preview-meta">
              <span>
                {intl.formatMessage({ id: 'documents.meta.owner' })}:{' '}
                {detail.createdBy || '-'}
              </span>
              <span>
                {intl.formatMessage({ id: 'documents.meta.updatedAt' })}:{' '}
                {documentUpdatedAt(detail.updatedAt)}
              </span>
              <span>
                {intl.formatMessage({ id: 'documents.meta.version' })}:{' '}
                {detail.version ?? 1}
              </span>
              {formatDocumentSize(detail.contentLength) ? (
                <span>
                  {intl.formatMessage(
                    { id: 'documents.meta.characters' },
                    { count: formatDocumentSize(detail.contentLength) },
                  )}
                </span>
              ) : null}
              {props.readOnly || !canUpdate ? (
                <span className="doc-readonly-badge">
                  {intl.formatMessage({ id: 'documents.readonly' })}
                </span>
              ) : null}
            </div>
            <div className="doc-preview-content" ref={contentRef}>
              {content ? (
                <Markdown text={content} />
              ) : (
                <div className="doc-empty-content">
                  {intl.formatMessage({
                    id: 'documents.preview.emptyContent',
                  })}
                </div>
              )}
            </div>
            {resolvedId != null ? (
              <DocumentCommentList
                documentId={resolvedId}
                readOnly={props.readOnly}
                onChanged={props.onCommentsChanged}
              />
            ) : null}
          </div>
          <DocumentToc items={toc} onJump={jumpToHeading} />
        </div>
      ) : null}
    </Drawer>
  );
}
