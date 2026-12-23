import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp, Button, Drawer, Input } from 'antd';
import { useEffect, useState } from 'react';
import { useTenantId } from '@/hooks/useTenantId';
import {
  type DocumentSummaryVO,
  type DocumentVO,
  documentsApi,
} from '@/services/agentSphere/documents';
import { toErrorMessage } from '@/services/http';
import { DOCUMENT_TITLE_MAX_LENGTH } from '../constants';
import { documentQueryKeys } from '../queryKeys';
import '../documents.css';

interface DocumentEditDrawerProps {
  open: boolean;
  document?: Pick<DocumentSummaryVO, 'id' | 'title'> | DocumentVO | null;
  onClose: () => void;
  onSaved?: (documentId: number) => void;
}

export function DocumentEditDrawer({
  open,
  document,
  onClose,
  onSaved,
}: DocumentEditDrawerProps) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const tenantId = useTenantId();
  const queryClient = useQueryClient();
  const documentId = document?.id ?? null;
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [initializedId, setInitializedId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  const detailQuery = useQuery({
    queryKey: documentQueryKeys.detail(tenantId, documentId),
    queryFn: ({ signal }) => documentsApi.get(documentId as number, { signal }),
    enabled: open && documentId != null,
  });

  useEffect(() => {
    if (!open) {
      setInitializedId(null);
      return;
    }
    if (
      detailQuery.data &&
      documentId != null &&
      initializedId !== documentId
    ) {
      setTitle(detailQuery.data.title || '');
      setContent(detailQuery.data.content || '');
      setInitializedId(documentId);
    }
  }, [open, documentId, detailQuery.data, initializedId]);

  const handleSave = async () => {
    if (documentId == null) return;
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      message.warning(
        intl.formatMessage({ id: 'documents.edit.titleRequired' }),
      );
      return;
    }
    if (trimmedTitle.length > DOCUMENT_TITLE_MAX_LENGTH) {
      message.warning(
        intl.formatMessage(
          { id: 'documents.edit.titleTooLong' },
          { max: DOCUMENT_TITLE_MAX_LENGTH },
        ),
      );
      return;
    }
    setSaving(true);
    try {
      await documentsApi.update(documentId, {
        title: trimmedTitle,
        content,
      });
      await queryClient.invalidateQueries({
        queryKey: documentQueryKeys.detail(tenantId, documentId),
      });
      void queryClient.invalidateQueries({
        queryKey: documentQueryKeys.all(tenantId),
      });
      message.success(intl.formatMessage({ id: 'documents.edit.saved' }));
      onSaved?.(documentId);
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'documents.edit.saveFailed' }),
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      width={760}
      title={intl.formatMessage({ id: 'documents.edit.title' })}
      rootClassName="doc-edit-drawer"
      destroyOnHidden
      footer={
        <div className="doc-edit-actions">
          <Button onClick={onClose}>
            {intl.formatMessage({ id: 'common.cancel' })}
          </Button>
          <Button
            type="primary"
            loading={saving}
            disabled={saving}
            onClick={() => void handleSave()}
          >
            {intl.formatMessage({ id: 'common.save' })}
          </Button>
        </div>
      }
    >
      {detailQuery.isLoading ? (
        <div className="doc-state">
          <span className="doc-spinner" aria-hidden="true" />
          <span>{intl.formatMessage({ id: 'common.loading' })}</span>
        </div>
      ) : detailQuery.isError ? (
        <div className="doc-state">
          <span>{intl.formatMessage({ id: 'documents.edit.loadFailed' })}</span>
          <Button size="small" onClick={() => void detailQuery.refetch()}>
            {intl.formatMessage({ id: 'common.retry' })}
          </Button>
        </div>
      ) : (
        <div className="doc-edit-form">
          <div className="doc-field">
            <span className="doc-field-label">
              {intl.formatMessage({ id: 'documents.edit.titleLabel' })}
            </span>
            <Input
              value={title}
              maxLength={DOCUMENT_TITLE_MAX_LENGTH}
              placeholder={intl.formatMessage({
                id: 'documents.edit.titlePlaceholder',
              })}
              aria-label={intl.formatMessage({
                id: 'documents.edit.titleLabel',
              })}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="doc-field">
            <span className="doc-field-label">
              {intl.formatMessage({ id: 'documents.edit.contentLabel' })}
            </span>
            <Input.TextArea
              className="doc-edit-content"
              rows={18}
              value={content}
              placeholder={intl.formatMessage({
                id: 'documents.edit.contentPlaceholder',
              })}
              aria-label={intl.formatMessage({
                id: 'documents.edit.contentLabel',
              })}
              onChange={(event) => setContent(event.target.value)}
            />
          </div>
        </div>
      )}
    </Drawer>
  );
}
