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
  const context = useContext(ApprovalViewContext);
  const type = target?.type;
  const id = target?.id;
  useEffect(() => {
    if (!context || !type || !id) return undefined;
    context.setView({ type, id });
    return () => {
      context.setView((current) =>
        current?.type === type && current.id === id ? null : current,
      );
    };
  }, [context, type, id]);
}
