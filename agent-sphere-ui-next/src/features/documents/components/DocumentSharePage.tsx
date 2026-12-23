import { CloseCircleOutlined, FileTextOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { useIntl, useParams } from '@umijs/max';
import { useMemo, useRef } from 'react';
import { Markdown } from '@/components/ui/Markdown';
import { documentsApi } from '@/services/agentSphere/documents';
import { documentUpdatedAt, formatDocumentSize } from '../documentModel';
import { documentQueryKeys } from '../queryKeys';
import { extractToc } from '../wikiModel';
import { DocumentToc } from './DocumentToc';
import '../documents.css';

export function DocumentSharePage() {
  const intl = useIntl();
  const params = useParams<{ shareToken?: string }>();
  const token = params.shareToken || '';
  const contentRef = useRef<HTMLDivElement>(null);

  const sharedQuery = useQuery({
    queryKey: documentQueryKeys.shared(token),
    queryFn: ({ signal }) => documentsApi.getShared(token, { signal }),
    enabled: Boolean(token),
    retry: false,
  });
  const detail = sharedQuery.data ?? null;
  const toc = useMemo(
    () => extractToc(detail?.content || ''),
    [detail?.content],
  );

  const jumpToHeading = (index: number) => {
    const headings = contentRef.current?.querySelectorAll<HTMLElement>(
      'h1, h2, h3, h4, h5, h6',
    );
    const target = headings?.[index];
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="doc-share-page">
      <div className="doc-share-shell">
        <div className="doc-share-badge">
          <FileTextOutlined />
          <span>{intl.formatMessage({ id: 'documents.shared.badge' })}</span>
        </div>

        {!token || sharedQuery.isError ? (
          <div className="doc-share-error">
            <CloseCircleOutlined />
            <h1>{intl.formatMessage({ id: 'documents.shared.errorTitle' })}</h1>
            <p>
              {intl.formatMessage({
                id: 'documents.shared.errorDescription',
              })}
            </p>
          </div>
        ) : sharedQuery.isLoading ? (
          <div className="doc-state">
            <span className="doc-spinner" aria-hidden="true" />
            <span>{intl.formatMessage({ id: 'common.loading' })}</span>
          </div>
        ) : detail ? (
          <>
            <header className="doc-share-header">
              <h1>
                {detail.title ||
                  intl.formatMessage({ id: 'documents.untitled' })}
              </h1>
              <div className="doc-share-meta">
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
                <span className="doc-readonly-badge">
                  {intl.formatMessage({ id: 'documents.readonly' })}
                </span>
              </div>
            </header>
            <div className="doc-share-body">
              <div className="doc-share-content" ref={contentRef}>
                {detail.content ? (
                  <Markdown text={detail.content} />
                ) : (
                  <div className="doc-empty-content">
                    {intl.formatMessage({
                      id: 'documents.preview.emptyContent',
                    })}
                  </div>
                )}
              </div>
              <DocumentToc items={toc} onJump={jumpToHeading} />
            </div>
          </>
        ) : (
          <div className="doc-share-error">
            <CloseCircleOutlined />
            <h1>{intl.formatMessage({ id: 'documents.shared.errorTitle' })}</h1>
            <p>
              {intl.formatMessage({
                id: 'documents.shared.errorDescription',
              })}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
