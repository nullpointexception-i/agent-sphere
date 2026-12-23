import { useIntl } from '@umijs/max';
import { Input, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { DOCUMENT_FOLDER_NAME_MAX_LENGTH } from '../constants';

interface DocumentFolderFormModalProps {
  open: boolean;
  mode: 'create' | 'rename';
  initialName?: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}

export function DocumentFolderFormModal({
  open,
  mode,
  initialName = '',
  onClose,
  onSubmit,
}: DocumentFolderFormModalProps) {
  const intl = useIntl();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setError('');
    }
  }, [open, initialName, mode]);

  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(intl.formatMessage({ id: 'documents.folder.nameRequired' }));
      return;
    }
    if (trimmed.length > DOCUMENT_FOLDER_NAME_MAX_LENGTH) {
      setError(
        intl.formatMessage(
          { id: 'documents.folder.nameTooLong' },
          { max: DOCUMENT_FOLDER_NAME_MAX_LENGTH },
        ),
      );
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmit(trimmed);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      title={intl.formatMessage({
        id:
          mode === 'rename'
            ? 'documents.folder.renameTitle'
            : 'documents.folder.createTitle',
      })}
      okText={intl.formatMessage({ id: 'common.save' })}
      cancelText={intl.formatMessage({ id: 'common.cancel' })}
      confirmLoading={submitting}
      onOk={() => void handleSubmit()}
      onCancel={onClose}
      destroyOnHidden
    >
      <div className="doc-field">
        <span className="doc-field-label">
          {intl.formatMessage({ id: 'documents.folder.nameLabel' })}
        </span>
        <Input
          autoFocus
          value={name}
          maxLength={DOCUMENT_FOLDER_NAME_MAX_LENGTH}
          placeholder={intl.formatMessage({
            id: 'documents.folder.namePlaceholder',
          })}
          aria-label={intl.formatMessage({
            id: 'documents.folder.nameLabel',
          })}
          onChange={(event) => {
            setName(event.target.value);
            if (error) setError('');
          }}
          onPressEnter={() => void handleSubmit()}
        />
        {error ? <div className="doc-field-error">{error}</div> : null}
      </div>
    </Modal>
  );
}
