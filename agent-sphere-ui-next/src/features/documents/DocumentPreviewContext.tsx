import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { DocumentPreviewDrawer } from './components/DocumentPreviewDrawer';

interface DocumentPreviewContextValue {
  openDocumentPreview: (documentId: number) => void;
}

const DocumentPreviewContext = createContext<
  DocumentPreviewContextValue | undefined
>(undefined);

/** Returns the shared document-preview opener, or undefined outside chat timelines. */
export function useDocumentPreviewOptional() {
  return useContext(DocumentPreviewContext);
}

export function DocumentPreviewProvider({ children }: { children: ReactNode }) {
  const [documentId, setDocumentId] = useState<number | null>(null);
  const openDocumentPreview = useCallback((id: number) => {
    if (Number.isFinite(id) && id > 0) {
      setDocumentId(Math.trunc(id));
    }
  }, []);
  const closeDocumentPreview = useCallback(() => setDocumentId(null), []);
  const value = useMemo(() => ({ openDocumentPreview }), [openDocumentPreview]);
  return (
    <DocumentPreviewContext.Provider value={value}>
      {children}
      <DocumentPreviewDrawer
        open={documentId != null}
        documentId={documentId}
        onClose={closeDocumentPreview}
      />
    </DocumentPreviewContext.Provider>
  );
}
