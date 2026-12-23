import { useIntl } from '@umijs/max';
import { Modal } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import type { DocumentFolderVO } from '@/services/agentSphere/documents';
import { DOCUMENT_FOLDER, DOCUMENT_SYSTEM_KEY } from '../constants';
import { folderMoveOptions } from '../wikiModel';

interface DocumentFolderMoveModalProps {
  open: boolean;
  folder: DocumentFolderVO | null;
  folders: DocumentFolderVO[];
  onClose: () => void;
  onSubmit: (parentId: number | null) => Promise<void>;
}

export function DocumentFolderMoveModal({
  open,
  folder,
  folders,
  onClose,
  onSubmit,
}: DocumentFolderMoveModalProps) {
  const intl = useIntl();
  const [target, setTarget] = useState<number>(
    DOCUMENT_FOLDER.ROOT_TARGET_VALUE,
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setTarget(folder?.parentId ?? DOCUMENT_FOLDER.ROOT_TARGET_VALUE);
    }
  }, [open, folder]);

  const options = useMemo(
    () =>
      folderMoveOptions(folders, folder?.id).map((option) => ({
        value: option.value,
        label: `${'\u00A0\u00A0'.repeat(option.depth)}${
          option.systemKey === DOCUMENT_SYSTEM_KEY.INSTANCE_ROOT
            ? intl.formatMessage({ id: 'documents.folder.instanceRoot' })
            : option.label
        }`,
      })),
    [folders, folder?.id, intl],
  );

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await onSubmit(
        target === DOCUMENT_FOLDER.ROOT_TARGET_VALUE ? null : target,
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      title={intl.formatMessage({ id: 'documents.folder.moveTitle' })}
      okText={intl.formatMessage({ id: 'documents.actions.move' })}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={onClose}
      destroyOnHidden
    >
      <div className="doc-field">
        <span className="doc-field-label">
          {intl.formatMessage({ id: 'documents.folder.moveTarget' })}
        </span>
        <select
          className="doc-select"
          value={target}
          aria-label={intl.formatMessage({
            id: 'documents.folder.moveTarget',
          })}
          onChange={(event) => setTarget(Number(event.target.value))}
        >
          <option value={DOCUMENT_FOLDER.ROOT_TARGET_VALUE}>
            {intl.formatMessage({ id: 'documents.folder.root' })}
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
