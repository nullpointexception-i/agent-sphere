import {
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ObservabilityDock,
  type ObsTab,
} from '@/features/chat/components/ObservabilityDock';
import { SessionConversationView } from '@/features/chat/components/SessionConversationView';
import {
  readSessionObservability,
  writeSessionObservability,
} from '@/features/chat/sessionObservability';
import {
  browserSessionKey,
  useDesktopTabs,
} from '@/features/desktop/DesktopTabsContext';
import { isLocalFilesTab } from '@/features/desktop/desktopTabModel';
import { setDesktopTaskbarWorking } from '@/features/desktop/desktopTaskbar';
import { FloatingBrowserDock } from '@/features/desktop/FloatingBrowserDock';
import { FloatingLocalFilesDock } from '@/features/desktop/FloatingLocalFilesDock';
import '../chat.css';

/** Keep the popout chat column at least as narrow as the docked main-chat browser layout. */
const POPOUT_BROWSER_MIN_CHAT_WIDTH = 320;

function clampPopoutDockWidth(
  value: number,
  containerWidth: number,
  allowWide = false,
): number {
  const safeContainer = Math.max(1, containerWidth);
  const min = Math.min(200, safeContainer * 0.35);
  const max = Math.max(
    min,
    allowWide
      ? safeContainer - POPOUT_BROWSER_MIN_CHAT_WIDTH
      : Math.min(safeContainer - 280, safeContainer * 0.65),
  );
  return Math.min(max, Math.max(min, value));
}

export function PopoutSessionView({ sessionId }: { sessionId: number }) {
  const desktopTabs = useDesktopTabs();
  const [observability, setObservability] = useState<{
    tabs: ObsTab[];
    active: ObsTab;
  }>(() => readSessionObservability(sessionId));
  useEffect(() => {
    writeSessionObservability(sessionId, observability);
  }, [observability, sessionId]);
  const [dockWidth, setDockWidth] = useState<number | null>(null);
  const [working, setWorking] = useState(false);
  const handleWorkingChange = useCallback(
    (targetSessionId: number | undefined, nextWorking: boolean) => {
      if (
        targetSessionId != null &&
        Number(targetSessionId) !== Number(sessionId)
      ) {
        return;
      }
      setWorking(nextWorking);
    },
    [sessionId],
  );
  useEffect(() => {
    setDesktopTaskbarWorking(working);
  }, [working]);
  useEffect(() => {
    return () => {
      setDesktopTaskbarWorking(false);
    };
  }, []);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const browserWasActiveRef = useRef(false);
  const desktopTabsRef = useRef(desktopTabs);
  desktopTabsRef.current = desktopTabs;

  const sessionActiveTabId =
    desktopTabs.activeTabIdBySession[browserSessionKey(sessionId)] || 'console';
  const sessionActiveTab =
    desktopTabs.tabs.find((tab) => tab.id === sessionActiveTabId) || null;
  const browserActive =
    desktopTabs.enabled && sessionActiveTab?.kind === 'BROWSER';
  const localFilesActive =
    desktopTabs.enabled && isLocalFilesTab(sessionActiveTab);
  const showBrowserDock = browserActive && desktopTabs.browserHost === 'chat';
  const showLocalFilesDock =
    localFilesActive && desktopTabs.browserHost === 'chat';
  const showDesktopDock = showBrowserDock || showLocalFilesDock;
  const showObsDock = !showDesktopDock && observability.tabs.length > 0;
  const showDock = showDesktopDock || showObsDock;

  useEffect(() => {
    if (!desktopTabs.enabled) return;
    if (browserActive || localFilesActive) {
      if (desktopTabs.browserHost === 'main') {
        // A freshly opened standalone window takes over the session's active desktop dock.
        desktopTabs.setBrowserHost('chat');
      }
      if (desktopTabs.browserHost === 'chat') {
        browserWasActiveRef.current = true;
      }
      if (
        sessionActiveTab?.id &&
        desktopTabs.activeTabId !== sessionActiveTab.id
      ) {
        void desktopTabs.activateTab(sessionActiveTab.id, sessionId);
      }
      return;
    }
    if (desktopTabs.browserHost === 'chat' && browserWasActiveRef.current) {
      browserWasActiveRef.current = false;
      desktopTabs.setBrowserHost('main');
    }
  }, [
    browserActive,
    localFilesActive,
    desktopTabs.activeTabId,
    desktopTabs.activateTab,
    desktopTabs.enabled,
    desktopTabs.browserHost,
    desktopTabs.setBrowserHost,
    sessionActiveTab?.id,
    sessionId,
  ]);

  useEffect(() => {
    return () => {
      const tabs = desktopTabsRef.current;
      if (!tabs.enabled || tabs.browserHost !== 'chat') return;
      tabs.setBrowserHost('main');
      void tabs.showConsole(sessionId);
    };
  }, [sessionId]);

  const toggleObsTab = useCallback((tab: ObsTab) => {
    setObservability((previous) => {
      if (!previous.tabs.includes(tab)) {
        return { tabs: [...previous.tabs, tab], active: tab };
      }
      if (previous.active === tab) {
        const tabs = previous.tabs.filter((item) => item !== tab);
        return {
          tabs,
          active: tabs[tabs.length - 1] ?? previous.active,
        };
      }
      return { ...previous, active: tab };
    });
  }, []);

  const closeObsTab = useCallback((tab: ObsTab) => {
    setObservability((previous) => {
      const tabs = previous.tabs.filter((item) => item !== tab);
      return {
        tabs,
        active:
          previous.active === tab
            ? (tabs[tabs.length - 1] ?? previous.active)
            : previous.active,
      };
    });
  }, []);

  const closeAllObsTabs = useCallback(() => {
    setObservability((previous) => {
      if (previous.tabs.length === 0) return previous;
      return { tabs: [], active: 'usage' };
    });
    setDockWidth(null);
  }, []);

  const startDockResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth =
      dockRef.current?.getBoundingClientRect().width ??
      clampPopoutDockWidth(
        360,
        splitRef.current?.getBoundingClientRect().width ?? 0,
        showDesktopDock,
      );
    setDockWidth(startWidth);
    const onMove = (moveEvent: PointerEvent) => {
      const containerWidth =
        splitRef.current?.getBoundingClientRect().width ?? 0;
      setDockWidth(
        clampPopoutDockWidth(
          startWidth + (startX - moveEvent.clientX),
          containerWidth,
          showDesktopDock,
        ),
      );
    };
    const finish = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);
  };

  const toggleBrowserDock = useCallback(() => {
    if (!desktopTabs.enabled) return;
    if (showBrowserDock) {
      void desktopTabs.showConsole(sessionId);
      return;
    }
    desktopTabs.setBrowserHost('chat');
    if (sessionActiveTab?.kind === 'BROWSER') {
      if (desktopTabs.activeTabId !== sessionActiveTab.id) {
        void desktopTabs.activateTab(sessionActiveTab.id, sessionId);
      }
      return;
    }
    const browserTabs = desktopTabs.tabs.filter(
      (tab) => tab.kind === 'BROWSER' && tab.sessionId === sessionId,
    );
    const target =
      browserTabs.find((tab) => tab.id === sessionActiveTabId) ||
      browserTabs[browserTabs.length - 1];
    if (target) {
      void desktopTabs.activateTab(target.id, sessionId);
    } else {
      void desktopTabs.createBrowserTab({ sessionId });
    }
  }, [
    desktopTabs,
    sessionActiveTab?.id,
    sessionActiveTab?.kind,
    sessionActiveTabId,
    sessionId,
    showBrowserDock,
  ]);

  const toggleLocalFilesDock = useCallback(() => {
    if (!desktopTabs.enabled) return;
    if (showLocalFilesDock) {
      void desktopTabs.showConsole(sessionId);
      return;
    }
    desktopTabs.setBrowserHost('chat');
    void desktopTabs.openWorkspaceDirectory(sessionId);
  }, [desktopTabs, sessionId, showLocalFilesDock]);

  const conversation = (
    <SessionConversationView
      sessionId={sessionId}
      variant="floating"
      onWorkingChange={handleWorkingChange}
      observability={{
        tabs: observability.tabs,
        activeTab: observability.active,
        onToggle: toggleObsTab,
        onConsoleClick: closeAllObsTabs,
        consoleActive: observability.tabs.length === 0 && !showDesktopDock,
        browserActive: showBrowserDock,
        localFilesActive: showLocalFilesDock,
        browserSessionId: sessionId,
        onBrowserToggle: toggleBrowserDock,
        onLocalFilesToggle: toggleLocalFilesDock,
      }}
    />
  );

  const dockStyle = showDesktopDock
    ? dockWidth != null
      ? { flex: '0 0 auto', width: dockWidth }
      : {
          flex: `0 0 calc(100% - ${POPOUT_BROWSER_MIN_CHAT_WIDTH}px)`,
          width: `calc(100% - ${POPOUT_BROWSER_MIN_CHAT_WIDTH}px)`,
        }
    : {
        flex: '0 0 auto',
        width: dockWidth ?? 360,
      };

  return (
    <div className="chat-page popout-session-page">
      <div className="chat-workspace">
        <div className="chat-main">
          <div
            className={`chat-layout${showDock ? ' with-dock' : ''}${showDesktopDock ? ' has-browser-dock' : ''}`}
            ref={splitRef}
          >
            {conversation}
            {showDock ? (
              <div
                ref={dockRef}
                className="chat-right-workspace"
                style={dockStyle}
              >
                <div className="obs-resizer" onPointerDown={startDockResize}>
                  <span />
                </div>
                {showBrowserDock ? (
                  <FloatingBrowserDock
                    sessionId={sessionId}
                    layoutKey={`popout:${sessionId}:${dockWidth ?? 'auto'}`}
                    onClose={() => void desktopTabs.showConsole(sessionId)}
                  />
                ) : showLocalFilesDock ? (
                  <FloatingLocalFilesDock
                    sessionId={sessionId}
                    onClose={() => void desktopTabs.showConsole(sessionId)}
                  />
                ) : (
                  <ObservabilityDock
                    sessionId={sessionId}
                    tabs={observability.tabs}
                    activeTab={observability.active}
                    width={360}
                    onTabChange={(tab) =>
                      setObservability((previous) => ({
                        ...previous,
                        active: tab,
                      }))
                    }
                    onCloseTab={closeObsTab}
                    onCloseAll={closeAllObsTabs}
                  />
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
