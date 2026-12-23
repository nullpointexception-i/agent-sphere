import { useIntl } from '@umijs/max';
import { Modal } from 'antd';
import { useEffect, useState } from 'react';
import type { DocumentFolderVO } from '@/services/agentSphere/documents';
import {
  DOCUMENT_FOLDER_DELETE_MODE,
  type DocumentFolderDeleteModeValue,
} from '../constants';

interface DocumentFolderDeleteModalProps {
  open: boolean;
  folder: DocumentFolderVO | null;
  onClose: () => void;
  onSubmit: (mode: DocumentFolderDeleteModeValue) => Promise<void>;
}

export function DocumentFolderDeleteModal({
  open,
  folder,
  onClose,
  onSubmit,
}: DocumentFolderDeleteModalProps) {
  const intl = useIntl();
  const [mode, setMode] = useState<DocumentFolderDeleteModeValue>(
    DOCUMENT_FOLDER_DELETE_MODE.MOVE,
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(DOCUMENT_FOLDER_DELETE_MODE.MOVE);
    }
  }, [open, folder?.id]);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await onSubmit(mode);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      title={intl.formatMessage(
        { id: 'documents.folder.deleteTitle' },
        { name: folder?.name || '' },
      )}
      okText={intl.formatMessage({ id: 'common.delete' })}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
      okButtonProps={{ danger: true }}
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={onClose}
      destroyOnHidden
    >
      <div className="doc-folder-delete">
        <p className="doc-folder-delete-hint">
          {intl.formatMessage({ id: 'documents.folder.deleteHint' })}
        </p>
        <div className="doc-radio-list">
          <label className="doc-radio-option">
            <input
              type="radio"
              name="doc-folder-delete-mode"
              value={DOCUMENT_FOLDER_DELETE_MODE.MOVE}
              checked={mode === DOCUMENT_FOLDER_DELETE_MODE.MOVE}
              onChange={() => setMode(DOCUMENT_FOLDER_DELETE_MODE.MOVE)}
            />
            <span className="doc-radio-text">
              <strong>
                {intl.formatMessage({
                  id: 'documents.folder.deleteMove',
                })}
              </strong>
              <span className="doc-radio-desc">
                {intl.formatMessage({
                  id: 'documents.folder.deleteMoveHint',
                })}
              </span>
            </span>
          </label>
          <label className="doc-radio-option danger">
            <input
              type="radio"
              name="doc-folder-delete-mode"
              value={DOCUMENT_FOLDER_DELETE_MODE.PURGE}
              checked={mode === DOCUMENT_FOLDER_DELETE_MODE.PURGE}
              onChange={() => setMode(DOCUMENT_FOLDER_DELETE_MODE.PURGE)}
            />
            <span className="doc-radio-text">
              <strong>
                {intl.formatMessage({
                  id: 'documents.folder.deletePurge',
                })}
              </strong>
              <span className="doc-radio-desc">
                {intl.formatMessage({
                  id: 'documents.folder.deletePurgeHint',
                })}
              </span>
            </span>
          </label>
        </div>
      </div>
    </Modal>
  );
}
