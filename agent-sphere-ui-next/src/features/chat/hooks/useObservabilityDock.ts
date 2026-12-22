import { useCallback, useState } from 'react';
import type { ObsTab } from '@/features/chat/components/ObservabilityDock';

const DEFAULT_ACTIVE_TAB: ObsTab = 'usage';

export function useObservabilityDock() {
  const [tabs, setTabs] = useState<ObsTab[]>([]);
  const [activeTab, setActiveTab] = useState<ObsTab>(DEFAULT_ACTIVE_TAB);

  const toggleTab = useCallback(
    (tab: ObsTab) => {
      if (tabs.includes(tab)) {
        if (activeTab === tab) {
          const next = tabs.filter((item) => item !== tab);
          setTabs(next);
          setActiveTab(
            next.length ? next[next.length - 1] : DEFAULT_ACTIVE_TAB,
          );
        } else {
          setActiveTab(tab);
        }
        return;
      }
      setTabs([...tabs, tab]);
      setActiveTab(tab);
    },
    [activeTab, tabs],
  );

  const closeTab = useCallback(
    (tab: ObsTab) => {
      const next = tabs.filter((item) => item !== tab);
      setTabs(next);
      if (activeTab === tab) {
        setActiveTab(next.length ? next[next.length - 1] : DEFAULT_ACTIVE_TAB);
      }
    },
    [activeTab, tabs],
  );

  const closeAll = useCallback(() => {
    setTabs([]);
    setActiveTab(DEFAULT_ACTIVE_TAB);
  }, []);

  return {
    tabs,
    activeTab,
    setActiveTab,
    toggleTab,
    closeTab,
    closeAll,
  };
}
