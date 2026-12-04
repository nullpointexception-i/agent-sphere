import {
  createContext,
  type Dispatch,
  type PropsWithChildren,
  type SetStateAction,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

export type ApprovalTargetType = 'SESSION' | 'CONVERSATION';

export interface ApprovalTarget {
  type: ApprovalTargetType;
  id: number;
}

interface ApprovalViewValue {
  view: ApprovalTarget | null;
  setView: Dispatch<SetStateAction<ApprovalTarget | null>>;
}

const ApprovalViewContext = createContext<ApprovalViewValue | null>(null);

/** Tracks which session/conversation is currently open, so global approval toasts stay quiet there. */
export function ApprovalViewProvider({ children }: PropsWithChildren) {
  const [view, setView] = useState<ApprovalTarget | null>(null);
  const value = useMemo(() => ({ view, setView }), [view]);
  return (
    <ApprovalViewContext.Provider value={value}>
      {children}
    </ApprovalViewContext.Provider>
  );
}

export function useApprovalView() {
  return useContext(ApprovalViewContext);
}

export function useApprovalViewSync(target: ApprovalTarget | null) {
  const setView = useContext(ApprovalViewContext)?.setView;
  const type = target?.type;
  const id = target?.id;
  // Depend on the primitive target and the stable setter only: depending on the
  // context value re-ran this effect after every setView (React error #185).
  useEffect(() => {
    if (!setView || !type || !id) return undefined;
    setView((current) =>
      current?.type === type && current.id === id ? current : { type, id },
    );
    return () => {
      setView((current) =>
        current?.type === type && current.id === id ? null : current,
      );
    };
  }, [setView, type, id]);
}
