import { FileTextOutlined } from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import type { DocumentRef } from '../documentRef';

interface DocumentRefChipProps {
  documentRef: DocumentRef;
  onOpen: (documentId: number) => void;
}

export function DocumentRefChip({ documentRef, onOpen }: DocumentRefChipProps) {
  const intl = useIntl();
  const label =
    documentRef.version != null
      ? intl.formatMessage(
          { id: 'documents.inlineRef.labelWithVersion' },
          { id: documentRef.documentId, version: documentRef.version },
        )
      : intl.formatMessage(
          { id: 'documents.inlineRef.label' },
          { id: documentRef.documentId },
        );
  const title = intl.formatMessage(
    { id: 'documents.inlineRef.openHint' },
    { id: documentRef.documentId },
  );
  return (
    <button
      type="button"
      className="doc-inline-ref"
      title={title}
      aria-label={title}
      onClick={() => onOpen(documentRef.documentId)}
    >
      <FileTextOutlined />
      <span>{label}</span>
    </button>
  );
}
