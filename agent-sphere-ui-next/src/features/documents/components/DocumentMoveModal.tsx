import { useIntl } from '@umijs/max';
import { Modal } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type {
  DocumentFolderVO,
  DocumentSummaryVO,
} from '@/services/agentSphere/documents';
import { DOCUMENT_FOLDER, DOCUMENT_SYSTEM_KEY } from '../constants';
import { folderMoveOptions } from '../wikiModel';

interface DocumentMoveModalProps {
  open: boolean;
  document: DocumentSummaryVO | null;
  folders: DocumentFolderVO[];
  onClose: () => void;
  onSubmit: (folderId: number | null) => Promise<void>;
}

export function DocumentMoveModal({
  open,
  document,
  folders,
  onClose,
  onSubmit,
}: DocumentMoveModalProps) {
  const intl = useIntl();
  const [target, setTarget] = useState<number>(DOCUMENT_FOLDER.UNFILED_ID);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTarget(document?.folderId ?? DOCUMENT_FOLDER.UNFILED_ID);
    }
  }, [open, document]);

  const options = useMemo(
    () =>
      folderMoveOptions(folders).map((option) => ({
        value: option.value,
        label: `${'\u00A0\u00A0'.repeat(option.depth)}${
          option.systemKey === DOCUMENT_SYSTEM_KEY.INSTANCE_ROOT
            ? intl.formatMessage({ id: 'documents.folder.instanceRoot' })
            : option.label
        }`,
      })),
    [folders, intl],
  );

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await onSubmit(target === DOCUMENT_FOLDER.UNFILED_ID ? null : target);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      title={intl.formatMessage({ id: 'documents.document.moveTitle' })}
      okText={intl.formatMessage({ id: 'documents.actions.move' })}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={onClose}
      destroyOnHidden
    >
      <div className="doc-field">
        <span className="doc-field-label">
          {intl.formatMessage({ id: 'documents.document.moveTarget' })}
        </span>
        <select
          className="doc-select"
          value={target}
          aria-label={intl.formatMessage({
            id: 'documents.document.moveTarget',
          })}
          onChange={(event) => setTarget(Number(event.target.value))}
        >
          <option value={DOCUMENT_FOLDER.UNFILED_ID}>
            {intl.formatMessage({ id: 'documents.folder.unfiled' })}
          </option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </Modal>
  );
}
