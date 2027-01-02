import { DesktopOutlined, RobotOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { history, useIntl, useParams } from '@umijs/max';
import { App as AntApp, Button, Drawer } from 'antd';
import {
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ROUTES } from '@/constants/routes';
import { RUN_MODE } from '@/constants/status';
import { DOCK_LAYOUT, UI_STORAGE_KEYS } from '@/constants/ui';
import { useAuth } from '@/contexts/AuthContext';
import {
  buildSessionPath,
  CHAT_SURFACE_BASE_PATH,
  type ChatSurface,
  normalizeChatBasePath,
} from '@/features/chat/chatSurface';
import {
  ObservabilityDock,
  type ObsTab,
} from '@/features/chat/components/ObservabilityDock';
import { ObservabilityToolbar } from '@/features/chat/components/ObservabilityToolbar';
import {
  type LockedInstance,
  type LockedRoute,
  type SessionComposerPreferences,
  SessionConversationView,
} from '@/features/chat/components/SessionConversationView';
import { SessionStrip } from '@/features/chat/components/SessionStrip';
import { useMediaQuery } from '@/features/chat/hooks/useMediaQuery';
import {
  BROWSER_DOCK_MIN_CHAT_WIDTH,
  clampBrowserDockWidth,
  clampDockWidth,
  parsePositiveInt,
} from '@/features/chat/model';
import { shouldFallbackToChatOnSessionError } from '@/features/chat/routeSession';
import { seedNewSessionCaches } from '@/features/chat/sessionCache';
import {
  readSessionObservability,
  type SessionObservabilityState,
  writeSessionObservability,
} from '@/features/chat/sessionObservability';
import {
  type OpenSessionTab,
  readStoredActiveSessionMap,
  readStoredSessionTabs,
  writeStoredActiveSessionMap,
  writeStoredSessionTabs,
} from '@/features/chat/tabStorage';
import {
  browserSessionKey,
  useDesktopBrowserActivated,
  useDesktopConsoleCollapsed,
  useDesktopTabs,
} from '@/features/desktop/DesktopTabsContext';
import { isLocalFilesTab } from '@/features/desktop/desktopTabModel';
import { setDesktopTaskbarWorking } from '@/features/desktop/desktopTaskbar';
import { FloatingBrowserDock } from '@/features/desktop/FloatingBrowserDock';
import { FloatingLocalFilesDock } from '@/features/desktop/FloatingLocalFilesDock';
import {
  fetchPersonalChatInstances,
  fetchPersonalModelRoutes,
} from '@/features/instances/chatQueries';
import { PERSONAL_INSTANCE_SCOPE } from '@/features/instances/constants';
import {
  buildPersonalInstanceSubtitles,
  filterPersonalChatInstances,
} from '@/features/instances/model';
import { instanceQueryKeys } from '@/features/instances/queryKeys';
import {
  boundsOverlap,
  RIGHT_WORKSPACE_MODE,
  useWorkspace,
  type WorkspaceContextValue,
  WorkspaceFloatingLayer,
  type WorkspaceFloatingWindow,
  WorkspaceProvider,
  WorkspaceRightWorkspaceSurface,
  type WorkspaceTabDescriptor,
  windowDisplayBounds,
} from '@/features/workspace';
import { openWorkspacePopout } from '@/features/workspace/workspacePopout';
import { useTenantId } from '@/hooks/useTenantId';
import { applicationApi } from '@/services/agentSphere/applications';
import { sessionApi } from '@/services/agentSphere/sessions';
import { toErrorMessage } from '@/services/http';
import { tenantQueryKey } from '@/utils/queryKeys';
import { desktopOverlayClassName } from '@/utils/runtimeEnv';
import './chat.css';

export type {
  LockedInstance,
  LockedRoute,
} from '@/features/chat/components/SessionConversationView';

function currentViewportWidth(): number {
  return typeof window === 'undefined'
    ? DOCK_LAYOUT.DEFAULT_WIDTH / DOCK_LAYOUT.MAX_RATIO
    : window.innerWidth;
}

function readStoredInstanceId(): number | undefined {
  if (typeof window === 'undefined') return undefined;
  try {
    const raw = window.sessionStorage.getItem(
      UI_STORAGE_KEYS.SELECTED_INSTANCE,
    );
    const value = Number(raw);
    return raw != null && raw !== '' && Number.isFinite(value) && value > 0
      ? value
      : undefined;
  } catch {
    return undefined;
  }
}

function readStoredDockWidth(): number {
  const viewportWidth = currentViewportWidth();
  try {
    const raw = window.localStorage.getItem(UI_STORAGE_KEYS.DOCK_WIDTH);
    const value = Number(raw);
    if (raw != null && raw !== '' && Number.isFinite(value)) {
      return clampDockWidth(value, viewportWidth);
    }
  } catch {
    // Ignore unavailable storage.
  }
  return clampDockWidth(DOCK_LAYOUT.DEFAULT_WIDTH, viewportWidth);
}

function defaultBrowserDockWidth(viewportWidth: number): number {
  const viewport = Math.max(1, viewportWidth);
  const preferred = Math.max(
    DOCK_LAYOUT.MIN_WIDTH,
    viewport - BROWSER_DOCK_MIN_CHAT_WIDTH,
  );
  return clampBrowserDockWidth(preferred, viewport);
}

const EMPTY_SESSION_OBSERVABILITY: SessionObservabilityState = {
  tabs: [],
  active: 'usage',
};

function sameObservabilityState(
  left: SessionObservabilityState,
  right: SessionObservabilityState,
): boolean {
  return (
    left.active === right.active &&
    left.tabs.length === right.tabs.length &&
    left.tabs.every((tab, index) => tab === right.tabs[index])
  );
}

interface SessionChatProps {
  sessionId?: number;
  trainingMode?: boolean;
  embedded?: boolean;
  /** Visual surface: console keeps full chrome; minimal hides console-only panels. */
  surface?: ChatSurface;
  /** Route base path for session navigation; defaults by surface. */
  basePath?: string;
  /** Scene-scoped chat locks the instance and hides the instance switcher. */
  lockedInstance?: LockedInstance;
  /** Optional route metadata for the locked instance's model route. */
  lockedRoute?: LockedRoute;
  onSseStatusChange?: (connected: boolean) => void;
}

interface WorkspaceEventHandlers {
  onTabDetached?: (
    tab: WorkspaceTabDescriptor,
    window: WorkspaceFloatingWindow,
    state: WorkspaceContextValue['state'],
  ) => void;
  onWindowClosed?: (
    window: WorkspaceFloatingWindow,
    state: WorkspaceContextValue['state'],
  ) => void;
  onWindowDocked?: (
    window: WorkspaceFloatingWindow,
    tab: WorkspaceTabDescriptor,
    state: WorkspaceContextValue['state'],
  ) => void;
}

function descriptorToSessionTab(
  descriptor: WorkspaceTabDescriptor,
): OpenSessionTab {
  return {
    id: Number(descriptor.id),
    title: descriptor.title,
    agentInstanceId: Number(descriptor.payload?.agentInstanceId ?? 0),
  };
}

function dockedSessionTabsFromWorkspace(
  workspace: WorkspaceContextValue,
): OpenSessionTab[] {
  return workspace.tabs
    .filter((tab) => tab.kind === 'session')
    .map(descriptorToSessionTab)
    .filter((tab) => Number.isFinite(tab.id) && tab.id > 0);
}

function EmbeddedSessionChat({
  routeSessionId,
  trainingMode = false,
  embedded = false,
  surface = 'console',
  basePath,
  lockedInstance,
  lockedRoute,
  onSseStatusChange,
}: SessionChatProps & { routeSessionId?: number }) {
  const intl = useIntl();
  const minimal = surface === 'minimal';
  return (
    <div
      className={`chat-page${trainingMode ? ' chat-page-training' : ''}${embedded ? ' chat-page-embedded' : ''}${minimal ? ' chat-page-minimal' : ''}`}
    >
      {minimal && !routeSessionId ? (
        <div className="chat-minimal-topbar">
          <span className="chat-minimal-brand">
            <RobotOutlined />
            {intl.formatMessage({ id: 'chat.liteTitle' })}
          </span>
          <Button
            size="small"
            icon={<DesktopOutlined />}
            onClick={() => history.push(CHAT_SURFACE_BASE_PATH.console)}
          >
            {intl.formatMessage({ id: 'chat.liteConsole' })}
          </Button>
        </div>
      ) : null}
      <div className="chat-workspace">
        <div className="chat-main">
          <div className="chat-layout">
            <SessionConversationView
              sessionId={routeSessionId}
              trainingMode={trainingMode}
              embedded={embedded}
              minimal={minimal}
              surface={surface}
              basePath={basePath}
              lockedInstance={lockedInstance}
              lockedRoute={lockedRoute}
              variant="docked"
              onSseStatusChange={onSseStatusChange}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function SessionChat(props: SessionChatProps = {}) {
  const params = useParams<{ sessionId?: string }>();
  const routeSessionId = props.sessionId ?? parsePositiveInt(params.sessionId);
  if (props.trainingMode || props.embedded) {
    return <EmbeddedSessionChat {...props} routeSessionId={routeSessionId} />;
  }
  return <ChatWorkspaceShell {...props} routeSessionId={routeSessionId} />;
}

function ChatWorkspaceShell({
  routeSessionId,
  trainingMode = false,
  embedded = false,
  surface = 'console',
  basePath,
  lockedInstance,
  lockedRoute,
  onSseStatusChange,
}: SessionChatProps & { routeSessionId?: number }) {
  const { user } = useAuth();
  const tenantId = useTenantId();
  const handlersRef = useRef<WorkspaceEventHandlers>({});
  const initialTabs = useMemo<WorkspaceTabDescriptor[]>(
    () =>
      readStoredSessionTabs().map((tab) => ({
        id: String(tab.id),
        kind: 'session',
        title: tab.title,
        payload: {
          sessionId: tab.id,
          agentInstanceId: tab.agentInstanceId,
        },
        closable: true,
        detachable: true,
      })),
    [],
  );
  const handleTabDetached = useCallback(
    (
      tab: WorkspaceTabDescriptor,
      window: WorkspaceFloatingWindow,
      state: WorkspaceContextValue['state'],
    ) => {
      handlersRef.current.onTabDetached?.(tab, window, state);
    },
    [],
  );
  const handleWindowClosed = useCallback(
    (
      window: WorkspaceFloatingWindow,
      state: WorkspaceContextValue['state'],
    ) => {
      handlersRef.current.onWindowClosed?.(window, state);
    },
    [],
  );
  const handleWindowDocked = useCallback(
    (
      window: WorkspaceFloatingWindow,
      tab: WorkspaceTabDescriptor,
      state: WorkspaceContextValue['state'],
    ) => {
      handlersRef.current.onWindowDocked?.(window, tab, state);
    },
    [],
  );
  return (
    <WorkspaceProvider
      namespace="chat"
      tenantId={tenantId}
      userId={user?.id ?? user?.username ?? 'anonymous'}
      initialTabs={initialTabs}
      onTabDetached={handleTabDetached}
      onWindowClosed={handleWindowClosed}
      onWindowDocked={handleWindowDocked}
    >
      <ChatWorkspaceContent
        handlersRef={handlersRef}
        routeSessionId={routeSessionId}
        trainingMode={trainingMode}
        embedded={embedded}
        surface={surface}
        basePath={basePath}
        lockedInstance={lockedInstance}
        lockedRoute={lockedRoute}
        onSseStatusChange={onSseStatusChange}
      />
    </WorkspaceProvider>
  );
}

interface FloatingSessionWorkspaceProps {
  floatingWindow: WorkspaceFloatingWindow;
  instanceId?: number;
  surface?: ChatSurface;
  basePath?: string;
  enableObservability: boolean;
  onWorkingChange?: (sessionId: number | undefined, working: boolean) => void;
  onSessionLoaded?: (session: {
    id: number;
    title: string;
    agentInstanceId?: number;
  }) => void;
  onSessionCreated?: (session: {
    id: number;
    title: string;
    agentInstanceId: number;
  }) => void;
  preserveBrowserOnUnmount?: () => boolean;
}

function clampFloatingDockWidth(
  value: number,
  containerWidth: number,
  allowWide = false,
): number {
  const safeContainer = Math.max(1, containerWidth);
  const min = Math.min(180, safeContainer * 0.45);
  const max = Math.max(
    min,
    Math.min(
      safeContainer - 200,
      allowWide ? safeContainer : safeContainer * 0.65,
    ),
  );
  return Math.min(max, Math.max(min, value));
}

const FLOATING_OVERLAY_MAX_WIDTH = 560;
const FLOATING_AUTO_SPLIT_BELOW = 760;

function FloatingSessionWorkspace({
  floatingWindow,
  instanceId,
  surface,
  basePath,
  enableObservability,
  onSessionLoaded,
  onSessionCreated,
  onWorkingChange,
  preserveBrowserOnUnmount,
}: FloatingSessionWorkspaceProps) {
  const desktopTabs = useDesktopTabs();
  const workspace = useWorkspace();
  const sessionId = Number(
    floatingWindow.payload?.sessionId ?? floatingWindow.tabId,
  );
  const [observability, setObservability] = useState<{
    tabs: ObsTab[];
    active: ObsTab;
  }>(() => readSessionObservability(sessionId));
  useEffect(() => {
    writeSessionObservability(sessionId, observability);
  }, [observability, sessionId]);
  const [dockWidth, setDockWidth] = useState<number | null>(null);
  const [browserDockOpen, setBrowserDockOpen] = useState(false);
  const pendingBrowserRef = useRef(false);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const dockRef = useRef<HTMLDivElement | null>(null);
  const browserDockOpenRef = useRef(false);
  browserDockOpenRef.current = browserDockOpen;
  const setBrowserHost = desktopTabs.setBrowserHost;
  const desktopShowConsole = desktopTabs.showConsole;
  const setBrowserHostRef = useRef(setBrowserHost);
  setBrowserHostRef.current = setBrowserHost;
  const desktopShowConsoleRef = useRef(desktopShowConsole);
  desktopShowConsoleRef.current = desktopShowConsole;
  const preserveBrowserOnUnmountRef = useRef(preserveBrowserOnUnmount);
  preserveBrowserOnUnmountRef.current = preserveBrowserOnUnmount;

  const sessionActiveTabId =
    desktopTabs.activeTabIdBySession[browserSessionKey(sessionId)] || 'console';
  const sessionActiveTab =
    desktopTabs.tabs.find((tab) => tab.id === sessionActiveTabId) || null;
  const browserActive =
    desktopTabs.enabled && sessionActiveTab?.kind === 'BROWSER';
  const localFilesActive =
    desktopTabs.enabled && isLocalFilesTab(sessionActiveTab);
  const browserHostedHere =
    browserActive &&
    desktopTabs.browserHost === 'floating' &&
    desktopTabs.browserHostWindowId === floatingWindow.id;
  const localFilesHostedHere =
    localFilesActive &&
    desktopTabs.browserHost === 'floating' &&
    desktopTabs.browserHostWindowId === floatingWindow.id;
  const showBrowserDock = enableObservability && browserHostedHere;
  const showLocalFilesDock = enableObservability && localFilesHostedHere;
  const showDesktopDock = showBrowserDock || showLocalFilesDock;
  const showObsDock =
    !showDesktopDock && enableObservability && observability.tabs.length > 0;
  const showDock = showDesktopDock || showObsDock;
  const windowWidth = floatingWindow.maximized
    ? Math.max(0, workspace.viewport.width - 24)
    : floatingWindow.bounds.width;
  const narrowOverlay =
    !floatingWindow.maximized &&
    showDock &&
    windowWidth < FLOATING_OVERLAY_MAX_WIDTH;
  const floatingFocused =
    workspace.focusedSurface === `floating:${floatingWindow.id}`;

  useEffect(() => {
    if (!desktopTabs.enabled) return;
    if (browserActive) {
      if (!enableObservability) return;
      const shouldAutoHost =
        pendingBrowserRef.current ||
        (floatingFocused &&
          (desktopTabs.browserHost === 'main' ||
            desktopTabs.browserHost === 'chat' ||
            desktopTabs.browserHost === 'floating'));
      if (!shouldAutoHost) return;
      pendingBrowserRef.current = false;
      if (!browserHostedHere) {
        setBrowserDockOpen(true);
        setBrowserHost('floating', floatingWindow.id);
        if (desktopTabs.activeTabId !== sessionActiveTabId) {
          void desktopTabs.activateTab(sessionActiveTabId, sessionId);
        }
      }
      return;
    }
    if (localFilesActive) {
      pendingBrowserRef.current = false;
      if (!enableObservability) return;
      const shouldAutoHost =
        floatingFocused &&
        (desktopTabs.browserHost === 'main' ||
          desktopTabs.browserHost === 'chat' ||
          desktopTabs.browserHost === 'floating');
      if (!shouldAutoHost) return;
      if (!localFilesHostedHere) {
        setBrowserDockOpen(true);
        setBrowserHost('floating', floatingWindow.id);
      }
      return;
    }
    pendingBrowserRef.current = false;
    setBrowserDockOpen(false);
    setBrowserHost('main');
  }, [
    desktopTabs.enabled,
    desktopTabs.browserHost,
    desktopTabs.activeTabId,
    desktopTabs.activateTab,
    browserActive,
    browserHostedHere,
    localFilesActive,
    localFilesHostedHere,
    enableObservability,
    floatingFocused,
    floatingWindow.id,
    sessionActiveTabId,
    sessionId,
    setBrowserHost,
  ]);

  useEffect(() => {
    if (!desktopTabs.enabled || !enableObservability) return;
    if (!browserHostedHere && !localFilesHostedHere) return;
    setBrowserDockOpen(true);
  }, [
    browserHostedHere,
    desktopTabs.enabled,
    enableObservability,
    localFilesHostedHere,
  ]);

  useEffect(() => {
    return () => {
      if (preserveBrowserOnUnmountRef.current?.()) return;
      if (!browserDockOpenRef.current) return;
      browserDockOpenRef.current = false;
      setBrowserHostRef.current('main');
      void desktopShowConsoleRef.current(sessionId);
    };
  }, [sessionId]);

  useEffect(() => {
    if (!browserDockOpen || (!browserActive && !localFilesActive)) return;
    if (browserHostedHere || localFilesHostedHere) return;
    setBrowserDockOpen(false);
  }, [
    browserActive,
    browserDockOpen,
    browserHostedHere,
    localFilesActive,
    localFilesHostedHere,
  ]);

  useEffect(() => {
    if (!floatingWindow.minimized) return;
    if (!browserDockOpenRef.current) return;
    pendingBrowserRef.current = false;
    browserDockOpenRef.current = false;
    setBrowserDockOpen(false);
    setBrowserHost('main');
    void desktopShowConsole(sessionId);
  }, [desktopShowConsole, floatingWindow.minimized, sessionId, setBrowserHost]);

  useEffect(() => {
    setDockWidth(null);
  }, [showBrowserDock, showLocalFilesDock]);

  useEffect(() => {
    if (!showDock || floatingWindow.maximized) return;
    const currentWidth = floatingWindow.bounds.width;
    if (
      currentWidth < FLOATING_OVERLAY_MAX_WIDTH ||
      currentWidth >= FLOATING_AUTO_SPLIT_BELOW
    ) {
      return;
    }
    const availableWidth = Math.max(0, workspace.viewport.width - 24);
    const targetWidth = Math.min(FLOATING_AUTO_SPLIT_BELOW, availableWidth);
    if (targetWidth - currentWidth < 2) return;
    const nextX = Math.min(
      floatingWindow.bounds.x,
      Math.max(12, workspace.viewport.width - 12 - targetWidth),
    );
    workspace.resizeWindow(floatingWindow.id, {
      ...floatingWindow.bounds,
      x: nextX,
      width: targetWidth,
    });
  }, [
    floatingWindow.bounds,
    floatingWindow.id,
    floatingWindow.maximized,
    showDock,
    workspace.resizeWindow,
    workspace.viewport.width,
  ]);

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
    setObservability({ tabs: [], active: 'usage' });
  }, []);

  useEffect(() => {
    if (!showDesktopDock) return;
    closeAllObsTabs();
  }, [closeAllObsTabs, showDesktopDock]);

  const toggleFloatingBrowserDock = useCallback(() => {
    if (!desktopTabs.enabled || !enableObservability) return;
    if (showBrowserDock) {
      pendingBrowserRef.current = false;
      setBrowserDockOpen(false);
      void desktopShowConsole(sessionId);
      return;
    }
    setBrowserHost('floating', floatingWindow.id);
    if (browserActive) {
      pendingBrowserRef.current = false;
      setBrowserDockOpen(true);
      if (sessionActiveTabId !== 'console') {
        void desktopTabs.activateTab(sessionActiveTabId, sessionId);
      }
      return;
    }
    pendingBrowserRef.current = true;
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
    browserActive,
    desktopShowConsole,
    desktopTabs,
    enableObservability,
    floatingWindow.id,
    sessionActiveTabId,
    sessionId,
    setBrowserHost,
    showBrowserDock,
  ]);

  const toggleFloatingLocalFilesDock = useCallback(() => {
    if (!desktopTabs.enabled || !enableObservability) return;
    if (showLocalFilesDock) {
      pendingBrowserRef.current = false;
      setBrowserDockOpen(false);
      void desktopShowConsole(sessionId);
      return;
    }
    setBrowserHost('floating', floatingWindow.id);
    setBrowserDockOpen(true);
    void desktopTabs.openWorkspaceDirectory(sessionId);
  }, [
    desktopShowConsole,
    desktopTabs,
    enableObservability,
    floatingWindow.id,
    sessionId,
    setBrowserHost,
    showLocalFilesDock,
  ]);

  const startDockResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (narrowOverlay) return;
    event.preventDefault();
    event.stopPropagation();
    const startX = event.clientX;
    const startWidth =
      dockRef.current?.getBoundingClientRect().width ??
      clampFloatingDockWidth(
        320,
        splitRef.current?.getBoundingClientRect().width ?? 0,
        showDesktopDock,
      );
    setDockWidth(startWidth);
    const onMove = (moveEvent: PointerEvent) => {
      const containerWidth =
        splitRef.current?.getBoundingClientRect().width ?? 0;
      const next = clampFloatingDockWidth(
        startWidth + (startX - moveEvent.clientX),
        containerWidth,
        showDesktopDock,
      );
      setDockWidth(next);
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

  const conversation = (
    <SessionConversationView
      key={floatingWindow.id}
      sessionId={sessionId}
      instanceId={instanceId}
      variant="floating"
      surface={surface}
      basePath={basePath}
      observability={
        enableObservability
          ? {
              tabs: observability.tabs,
              activeTab: observability.active,
              onToggle: toggleObsTab,
              onConsoleClick: closeAllObsTabs,
              consoleActive:
                observability.tabs.length === 0 && !showDesktopDock,
              browserActive: showBrowserDock,
              localFilesActive: showLocalFilesDock,
              browserSessionId: sessionId,
              onBrowserToggle: toggleFloatingBrowserDock,
              onLocalFilesToggle: toggleFloatingLocalFilesDock,
            }
          : undefined
      }
      onSessionLoaded={onSessionLoaded}
      onSessionCreated={onSessionCreated}
      onWorkingChange={onWorkingChange}
    />
  );

  const closeFloatingBrowserDock = () => {
    pendingBrowserRef.current = false;
    setBrowserDockOpen(false);
    void desktopShowConsole(sessionId);
  };

  if (!showDock) return conversation;

  const splitClassName = [
    'chat-floating-split',
    'has-dock',
    narrowOverlay ? 'is-overlay' : 'is-half',
  ].join(' ');

  return (
    <div className={splitClassName} ref={splitRef}>
      {conversation}
      {narrowOverlay ? null : (
        <div
          className="obs-resizer chat-floating-resizer"
          onPointerDown={startDockResize}
        >
          <span />
        </div>
      )}
      <div
        ref={dockRef}
        className="chat-floating-dock"
        style={
          !narrowOverlay
            ? dockWidth != null
              ? { flex: '0 0 auto', width: dockWidth }
              : showDesktopDock
                ? {
                    flex: `0 0 calc(100% - ${BROWSER_DOCK_MIN_CHAT_WIDTH}px)`,
                    width: `calc(100% - ${BROWSER_DOCK_MIN_CHAT_WIDTH}px)`,
                  }
                : undefined
            : undefined
        }
      >
        {showBrowserDock ? (
          <FloatingBrowserDock
            sessionId={sessionId}
            layoutKey={[
              floatingWindow.id,
              floatingWindow.bounds.x,
              floatingWindow.bounds.y,
              floatingWindow.bounds.width,
              floatingWindow.bounds.height,
              floatingWindow.maximized ? 'max' : 'normal',
              narrowOverlay ? 'overlay' : 'split',
            ].join(':')}
            onClose={closeFloatingBrowserDock}
          />
        ) : showLocalFilesDock ? (
          <FloatingLocalFilesDock
            sessionId={sessionId}
            onClose={closeFloatingBrowserDock}
          />
        ) : (
          <ObservabilityDock
            sessionId={sessionId}
            tabs={observability.tabs}
            activeTab={observability.active}
            width={320}
            onTabChange={(tab) =>
              setObservability((previous) => ({ ...previous, active: tab }))
            }
            onCloseTab={closeObsTab}
            onCloseAll={closeAllObsTabs}
          />
        )}
      </div>
    </div>
  );
}

function ChatWorkspaceContent({
  handlersRef,
  routeSessionId,
  trainingMode = false,
  embedded = false,
  surface = 'console',
  basePath,
  lockedInstance,
  lockedRoute,
  onSseStatusChange,
}: SessionChatProps & {
  handlersRef: MutableRefObject<WorkspaceEventHandlers>;
  routeSessionId?: number;
}) {
  const intl = useIntl();
  const { message } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const tenantId = useTenantId();
  const workspace = useWorkspace();
  const desktopTabs = useDesktopTabs();
  const minimal = surface === 'minimal';
  const resolvedBasePath = normalizeChatBasePath(
    basePath ?? CHAT_SURFACE_BASE_PATH[surface],
  );
  const compactDock = useMediaQuery(
    `(max-width: ${DOCK_LAYOUT.COMPACT_BREAKPOINT}px)`,
  );
  const locked = Boolean(lockedInstance?.id);

  const [selectedInstanceId, setSelectedInstanceId] = useState<
    number | undefined
  >(readStoredInstanceId);
  const [openTabs, setOpenTabs] = useState<OpenSessionTab[]>(
    readStoredSessionTabs,
  );
  const [observabilityBySession, setObservabilityBySession] = useState<
    Record<string, SessionObservabilityState>
  >({});
  const [workingSessionMap, setWorkingSessionMap] = useState<
    Record<number, boolean>
  >({});
  const [obsDockWidth, setObsDockWidth] = useState<number>(readStoredDockWidth);
  const [browserDockWidth, setBrowserDockWidth] = useState<number>(() =>
    defaultBrowserDockWidth(currentViewportWidth()),
  );
  const [activeModelRouteId, setActiveModelRouteId] = useState<
    number | undefined
  >(undefined);

  const activeSessionByInstanceRef = useRef<Record<string, number>>(
    readStoredActiveSessionMap(),
  );
  const preferencesRef = useRef<SessionComposerPreferences>({
    runMode: RUN_MODE.WRITE,
    activeInputMode: '',
    deviceConnectionId: undefined,
  });
  const lastKnownSessionIdRef = useRef<number | undefined>(undefined);
  const popoutFloatingWindowIdsRef = useRef<Set<string>>(new Set());
  const updateSessionObservability = useCallback(
    (
      targetSessionId: number | null | undefined,
      updater: (
        previous: SessionObservabilityState,
      ) => SessionObservabilityState,
    ) => {
      if (
        targetSessionId == null ||
        !Number.isFinite(Number(targetSessionId))
      ) {
        return;
      }
      const key = String(Number(targetSessionId));
      setObservabilityBySession((previous) => {
        const current = previous[key] ?? EMPTY_SESSION_OBSERVABILITY;
        const next = updater(current);
        if (sameObservabilityState(current, next)) return previous;
        return { ...previous, [key]: next };
      });
    },
    [],
  );
  const handleSessionWorkingChange = useCallback(
    (sessionId: number | undefined, working: boolean) => {
      if (sessionId == null || !Number.isFinite(Number(sessionId))) return;
      const key = Number(sessionId);
      setWorkingSessionMap((previous) => {
        if (working) {
          if (previous[key]) return previous;
          return { ...previous, [key]: true };
        }
        if (!(key in previous)) return previous;
        const next = { ...previous };
        delete next[key];
        return next;
      });
    },
    [],
  );
  const workingSessionIds = useMemo(
    () => Object.keys(workingSessionMap).map(Number),
    [workingSessionMap],
  );
  const anySessionWorking = workingSessionIds.length > 0;
  useEffect(() => {
    setDesktopTaskbarWorking(anySessionWorking);
    return () => {
      if (anySessionWorking) setDesktopTaskbarWorking(false);
    };
  }, [anySessionWorking]);

  const rememberSelectedInstance = useCallback((id?: number) => {
    if (id == null) return;
    setSelectedInstanceId(Number(id));
    try {
      window.sessionStorage.setItem(
        UI_STORAGE_KEYS.SELECTED_INSTANCE,
        String(Math.round(Number(id))),
      );
    } catch {
      // Ignore unavailable storage.
    }
  }, []);

  const rememberActiveSession = useCallback(
    (instanceId: number | undefined, sessionId: number | undefined) => {
      if (instanceId == null) return;
      const key = String(Math.round(Number(instanceId)));
      const nextMap = { ...activeSessionByInstanceRef.current };
      if (sessionId == null) {
        if (!(key in nextMap)) return;
        delete nextMap[key];
      } else {
        const nextId = Number(sessionId);
        if (nextMap[key] === nextId) return;
        nextMap[key] = nextId;
      }
      activeSessionByInstanceRef.current = nextMap;
      writeStoredActiveSessionMap(nextMap);
    },
    [],
  );

  const syncRememberedAfterTabRemoval = useCallback(
    (removedIds: Set<number>, remainingTabs: OpenSessionTab[]) => {
      const nextMap = { ...activeSessionByInstanceRef.current };
      let changed = false;
      for (const key of Object.keys(nextMap)) {
        if (!removedIds.has(Number(nextMap[key]))) continue;
        const fallback = remainingTabs
          .filter((tab) => String(tab.agentInstanceId) === key)
          .slice(-1)[0];
        if (fallback) nextMap[key] = fallback.id;
        else delete nextMap[key];
        changed = true;
      }
      if (!changed) return;
      activeSessionByInstanceRef.current = nextMap;
      writeStoredActiveSessionMap(nextMap);
    },
    [],
  );

  useEffect(() => {
    writeStoredSessionTabs(openTabs);
  }, [openTabs]);

  const instancesQuery = useQuery({
    queryKey: instanceQueryKeys.all(tenantId),
    queryFn: async ({ signal }) => {
      const rows = await fetchPersonalChatInstances({ signal });
      return filterPersonalChatInstances(rows, user?.username);
    },
    enabled: !locked,
  });
  const routeSessionQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'session-detail', routeSessionId),
    queryFn: ({ signal }) =>
      sessionApi.get(routeSessionId as number, { signal }),
    enabled: Boolean(routeSessionId),
  });
  const sceneRedirectQuery = useQuery({
    queryKey: tenantQueryKey(
      tenantId,
      'scene-session-redirect',
      routeSessionQuery.data?.sceneId,
    ),
    queryFn: async () => {
      const scene = await applicationApi.sceneDetail(
        Number(routeSessionQuery.data?.sceneId),
      );
      return applicationApi.detail(Number(scene?.applicationId));
    },
    enabled: Boolean(routeSessionQuery.data?.sceneId && !locked),
  });
  const routesQuery = useQuery({
    queryKey: tenantQueryKey(tenantId, 'model-routes', PERSONAL_INSTANCE_SCOPE),
    queryFn: ({ signal }) => fetchPersonalModelRoutes({ signal }),
  });

  const instances = useMemo(() => {
    if (lockedInstance?.id) {
      return [
        {
          id: lockedInstance.id,
          name: lockedInstance.name,
          modelRouteId: lockedInstance.modelRouteId,
        },
      ];
    }
    return instancesQuery.data || [];
  }, [
    instancesQuery.data,
    lockedInstance?.id,
    lockedInstance?.name,
    lockedInstance?.modelRouteId,
  ]);
  const routes = useMemo(() => {
    const personalRoutes = routesQuery.data || [];
    if (
      !lockedRoute?.id ||
      personalRoutes.some(
        (route: any) => Number(route.id) === Number(lockedRoute.id),
      )
    ) {
      return personalRoutes;
    }
    return [lockedRoute, ...personalRoutes];
  }, [routesQuery.data, lockedRoute]);
  const routeSession = routeSessionId
    ? routeSessionQuery.data || undefined
    : undefined;
  const selectedInstanceAvailable =
    selectedInstanceId != null &&
    instances.some((item) => Number(item.id) === Number(selectedInstanceId));
  const resolvedInstanceId =
    routeSession?.agentInstanceId ??
    (selectedInstanceAvailable ? selectedInstanceId : undefined) ??
    instances[0]?.id;
  const currentInstanceId = routeSession?.agentInstanceId ?? resolvedInstanceId;
  const activeInstance = instances.find(
    (item) => item.id === currentInstanceId,
  );
  const activeSessionId = routeSessionQuery.isError
    ? routeSession?.id
    : (routeSession?.id ?? routeSessionId);

  const sessionDescriptors = useMemo<WorkspaceTabDescriptor[]>(
    () =>
      openTabs.map((tab) => ({
        id: String(tab.id),
        kind: 'session',
        title: tab.title,
        payload: {
          sessionId: tab.id,
          agentInstanceId: tab.agentInstanceId,
        },
        closable: true,
        detachable: true,
      })),
    [openTabs],
  );

  const { reconcileTabs, activateTab } = workspace;
  useEffect(() => {
    reconcileTabs(sessionDescriptors);
  }, [sessionDescriptors, reconcileTabs]);

  useEffect(() => {
    activateTab(activeSessionId != null ? String(activeSessionId) : undefined);
  }, [activeSessionId, activateTab]);

  useEffect(() => {
    if (
      shouldFallbackToChatOnSessionError({
        embeddedMode: false,
        routeSessionId,
        sessionQueryFailed: routeSessionQuery.isError,
        tenantId,
      })
    ) {
      history.replace(ROUTES.CHAT);
    }
  }, [routeSessionId, routeSessionQuery.isError, tenantId]);

  useEffect(() => {
    if (locked || !routeSession?.sceneId) return;
    const appKey = sceneRedirectQuery.data?.appKey;
    if (!appKey) return;
    history.replace(
      `${ROUTES.APP_SCENE_CHAT(appKey, routeSession.sceneId)}?sessionId=${routeSession.id}`,
    );
  }, [
    locked,
    routeSession?.id,
    routeSession?.sceneId,
    sceneRedirectQuery.data?.appKey,
  ]);

  useEffect(() => {
    if (
      routeSession?.agentInstanceId != null &&
      Number(routeSession.agentInstanceId) !== Number(selectedInstanceId)
    ) {
      rememberSelectedInstance(routeSession.agentInstanceId);
    }
  }, [
    routeSession?.agentInstanceId,
    selectedInstanceId,
    rememberSelectedInstance,
  ]);

  useEffect(() => {
    if (!routeSession?.id) return;
    if (routeSession.agentInstanceId != null) {
      rememberActiveSession(
        Number(routeSession.agentInstanceId),
        Number(routeSession.id),
      );
    }
    setOpenTabs((previous) => {
      const nextTab: OpenSessionTab = {
        id: routeSession.id,
        title: routeSession.title || '',
        agentInstanceId: routeSession.agentInstanceId,
      };
      const index = previous.findIndex((tab) => tab.id === nextTab.id);
      if (index < 0) return [...previous, nextTab];
      const current = previous[index];
      if (
        current.title === nextTab.title &&
        current.agentInstanceId === nextTab.agentInstanceId
      ) {
        return previous;
      }
      const next = [...previous];
      next[index] = nextTab;
      return next;
    });
  }, [
    routeSession?.id,
    routeSession?.title,
    routeSession?.agentInstanceId,
    rememberActiveSession,
  ]);

  useEffect(() => {
    if (!locked) return;
    if (!instances.length) return;
    const exists =
      selectedInstanceId != null &&
      instances.some(
        (item: any) => Number(item.id) === Number(selectedInstanceId),
      );
    if (!exists) rememberSelectedInstance(instances[0].id);
  }, [locked, instances, selectedInstanceId, rememberSelectedInstance]);

  const openTabsRef = useRef(openTabs);
  openTabsRef.current = openTabs;
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const activeSessionIdRef = useRef<number | undefined>(activeSessionId);
  activeSessionIdRef.current = activeSessionId;
  const currentInstanceIdRef = useRef<number | undefined>(currentInstanceId);
  currentInstanceIdRef.current = currentInstanceId;
  const resolvedBasePathRef = useRef(resolvedBasePath);
  resolvedBasePathRef.current = resolvedBasePath;

  const handleSessionLoaded = useCallback(
    (session: { id: number; title: string; agentInstanceId?: number }) => {
      setOpenTabs((previous) => {
        const index = previous.findIndex(
          (tab) => tab.id === Number(session.id),
        );
        if (index < 0) {
          if (session.agentInstanceId == null) return previous;
          return [
            ...previous,
            {
              id: Number(session.id),
              title: session.title || '',
              agentInstanceId: Number(session.agentInstanceId),
            },
          ];
        }
        const current = previous[index];
        const nextTitle = session.title || current.title;
        const nextInstanceId =
          session.agentInstanceId ?? current.agentInstanceId;
        if (
          current.title === nextTitle &&
          current.agentInstanceId === nextInstanceId
        ) {
          return previous;
        }
        const next = [...previous];
        next[index] = {
          ...current,
          title: nextTitle,
          agentInstanceId: nextInstanceId,
        };
        return next;
      });
    },
    [],
  );

  const handleSessionCreated = useCallback(
    (session: { id: number; title: string; agentInstanceId: number }) => {
      const createdTabId = String(Number(session.id));
      setOpenTabs((previous) => {
        const nextTab: OpenSessionTab = {
          id: Number(session.id),
          title: session.title || '',
          agentInstanceId: Number(session.agentInstanceId),
        };
        const index = previous.findIndex((tab) => tab.id === nextTab.id);
        if (index < 0) return [...previous, nextTab];
        const next = [...previous];
        next[index] = nextTab;
        return next;
      });
      if (!workspaceRef.current.tabs.some((tab) => tab.id === createdTabId)) {
        workspaceRef.current.addTab(
          {
            id: createdTabId,
            kind: 'session',
            title: session.title || '',
            payload: {
              sessionId: Number(session.id),
              agentInstanceId: Number(session.agentInstanceId),
            },
            closable: true,
            detachable: true,
          },
          true,
        );
      }
      rememberActiveSession(
        Number(session.agentInstanceId),
        Number(session.id),
      );
      rememberSelectedInstance(Number(session.agentInstanceId));
    },
    [rememberActiveSession, rememberSelectedInstance],
  );

  const handlePreferencesChange = useCallback(
    (preferences: SessionComposerPreferences) => {
      preferencesRef.current = preferences;
    },
    [],
  );

  const floatingWindows = workspace.floatingWindows;
  const floatingTabIds = useMemo(
    () => new Set(floatingWindows.map((window) => window.tabId)),
    [floatingWindows],
  );
  const dockedTabs = useMemo(
    () => workspace.tabs.filter((tab) => tab.kind === 'session'),
    [workspace.tabs],
  );
  const currentDockedTabs = useMemo(
    () =>
      dockedTabs
        .filter(
          (tab) =>
            String(tab.payload?.agentInstanceId) === String(currentInstanceId),
        )
        .map(descriptorToSessionTab)
        .filter((tab) => tab.id > 0),
    [dockedTabs, currentInstanceId],
  );
  const activeDockedSessionId =
    activeSessionId != null && !floatingTabIds.has(String(activeSessionId))
      ? activeSessionId
      : undefined;
  const routeFloatingWindow = useMemo(
    () =>
      routeSession
        ? floatingWindows.find(
            (window) => Number(window.tabId) === Number(routeSession.id),
          )
        : undefined,
    [routeSession, floatingWindows],
  );

  const focusedFloatingWindow = useMemo(() => {
    if (!workspace.focusedSurface.startsWith('floating:')) return undefined;
    const focusedId = workspace.focusedSurface.slice('floating:'.length);
    return floatingWindows.find((window) => window.id === focusedId);
  }, [floatingWindows, workspace.focusedSurface]);
  const focusedFloatingSessionId = focusedFloatingWindow
    ? Number(
        focusedFloatingWindow.payload?.sessionId ?? focusedFloatingWindow.tabId,
      )
    : undefined;

  useEffect(() => {
    if (activeDockedSessionId != null) {
      lastKnownSessionIdRef.current = activeDockedSessionId;
    } else if (focusedFloatingSessionId != null) {
      lastKnownSessionIdRef.current = focusedFloatingSessionId;
    }
  }, [activeDockedSessionId, focusedFloatingSessionId]);

  const dockSessionId =
    activeDockedSessionId ??
    focusedFloatingSessionId ??
    (floatingWindows.length
      ? Number(
          floatingWindows[floatingWindows.length - 1].payload?.sessionId ??
            floatingWindows[floatingWindows.length - 1].tabId,
        )
      : undefined) ??
    lastKnownSessionIdRef.current;
  const currentObservability =
    dockSessionId != null
      ? (observabilityBySession[String(dockSessionId)] ??
        EMPTY_SESSION_OBSERVABILITY)
      : EMPTY_SESSION_OBSERVABILITY;
  const obsTabs = currentObservability.tabs;
  const obsActiveTab = currentObservability.active;

  const hasDockedSessions = currentDockedTabs.length > 0;
  useDesktopConsoleCollapsed(
    desktopTabs.enabled &&
      desktopTabs.browserSplitActive &&
      desktopTabs.browserHost === 'main' &&
      !hasDockedSessions,
  );
  const hasAnyOpenSession =
    openTabs.length > 0 ||
    workspace.tabs.length > 0 ||
    floatingWindows.length > 0;
  const floatingOnlyMode = !hasDockedSessions && floatingWindows.length > 0;
  const canHostChatBrowser = !minimal && !embedded && !floatingOnlyMode;
  const mainBrowserSessionKey = browserSessionKey(dockSessionId);
  const mainSessionActiveTabId =
    dockSessionId != null
      ? desktopTabs.activeTabIdBySession[mainBrowserSessionKey] || 'console'
      : 'console';
  const mainSessionActiveTab =
    desktopTabs.tabs.find((tab) => tab.id === mainSessionActiveTabId) || null;
  const browserHostedInChat =
    canHostChatBrowser &&
    desktopTabs.enabled &&
    dockSessionId != null &&
    mainSessionActiveTab?.kind === 'BROWSER' &&
    desktopTabs.browserHost === 'chat';
  const localFilesHostedInChat =
    canHostChatBrowser &&
    desktopTabs.enabled &&
    dockSessionId != null &&
    isLocalFilesTab(mainSessionActiveTab) &&
    desktopTabs.browserHost === 'chat';
  const desktopDockHostedInChat = browserHostedInChat || localFilesHostedInChat;
  const dockWidth = desktopDockHostedInChat ? browserDockWidth : obsDockWidth;
  const hasObsDock =
    !minimal &&
    !floatingOnlyMode &&
    obsTabs.length > 0 &&
    dockSessionId != null &&
    !embedded &&
    hasAnyOpenSession &&
    workspace.rightWorkspaceMode !== RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER &&
    !desktopDockHostedInChat;
  const hasDock = desktopDockHostedInChat || hasObsDock;
  const showInlineDock = hasDock && !compactDock;
  const showDockDrawer = hasDock && compactDock;
  const showDockedMain = hasDockedSessions || (!hasAnyOpenSession && !hasDock);
  const showFullWidthDock = showInlineDock && !showDockedMain;
  const browserWasHostedRef = useRef(false);

  useEffect(() => {
    if (!desktopDockHostedInChat) {
      browserWasHostedRef.current = false;
      return;
    }
    if (browserWasHostedRef.current) return;
    browserWasHostedRef.current = true;
    // Match the popout window: every time a desktop surface opens in the main
    // window, start with the chat column at its minimum width.
    setBrowserDockWidth(defaultBrowserDockWidth(currentViewportWidth()));
  }, [desktopDockHostedInChat]);

  useEffect(() => {
    if (!desktopTabs.enabled) return;
    if (!desktopTabs.browserSplitActive) {
      void desktopTabs.setBrowserOcclusion(false);
      return;
    }
    if (
      desktopTabs.browserHost === 'floating' ||
      desktopTabs.browserHost === 'external'
    ) {
      void desktopTabs.setBrowserOcclusion(false);
      return;
    }
    if (desktopTabs.browserHost === 'chat') {
      const occluded = Object.values(workspace.overlapByWindow).some(Boolean);
      void desktopTabs.setBrowserOcclusion(occluded);
      return;
    }
    const focusedSurface = workspace.focusedSurface;
    const focusedWindowId = focusedSurface.startsWith('floating:')
      ? focusedSurface.slice('floating:'.length)
      : null;
    const focusedWindow = focusedWindowId
      ? workspace.floatingWindows.find(
          (window) => window.id === focusedWindowId,
        )
      : undefined;
    const auxPane =
      typeof document === 'undefined'
        ? null
        : (document.querySelector('.desktop-aux-pane') as HTMLElement | null);
    let occluded = false;
    if (focusedWindow && !focusedWindow.minimized && auxPane) {
      const rect = auxPane.getBoundingClientRect();
      const bounds = windowDisplayBounds(focusedWindow, workspace.viewport);
      occluded = boundsOverlap(bounds, {
        x: rect.left,
        y: rect.top,
        width: rect.width,
        height: rect.height,
      });
    }
    void desktopTabs.setBrowserOcclusion(occluded);
    return () => {
      void desktopTabs.setBrowserOcclusion(false);
    };
  }, [
    desktopTabs.enabled,
    desktopTabs.browserSplitActive,
    desktopTabs.browserHost,
    desktopTabs.setBrowserOcclusion,
    workspace.floatingWindows,
    workspace.focusedSurface,
    workspace.overlapByWindow,
    workspace.viewport,
  ]);

  const dockModelRouteId = activeModelRouteId ?? activeInstance?.modelRouteId;
  const dockRoute = routes.find(
    (route: any) => Number(route.id) === Number(dockModelRouteId),
  );
  const maxInputTokensForDock = dockRoute?.maxInputTokens;

  const floatingLabels = useMemo(
    () => ({
      minimize: intl.formatMessage({ id: 'chat.workspace.minimize' }),
      maximize: intl.formatMessage({ id: 'chat.workspace.maximize' }),
      restore: intl.formatMessage({ id: 'chat.workspace.restore' }),
      dockBack: intl.formatMessage({ id: 'chat.workspace.dockBack' }),
      closeWindow: intl.formatMessage({ id: 'chat.workspace.closeWindow' }),
      popOut: intl.formatMessage({ id: 'chat.workspace.openInNewWindow' }),
      minimizedBar: intl.formatMessage({ id: 'chat.workspace.minimizedBar' }),
      restoreWindow: intl.formatMessage({ id: 'chat.workspace.restoreWindow' }),
    }),
    [intl],
  );

  const removeOpenTabs = useCallback((ids: Set<number>) => {
    const nextTabs = openTabsRef.current.filter(
      (tab) => !ids.has(Number(tab.id)),
    );
    openTabsRef.current = nextTabs;
    writeStoredSessionTabs(nextTabs);
    setOpenTabs(nextTabs);
    return nextTabs;
  }, []);

  const navigateAfterClosingActive = useCallback(
    (closedIds: Set<number>, closingInstanceId?: number) => {
      const activeId = activeSessionIdRef.current;
      if (activeId == null || !closedIds.has(Number(activeId))) return;
      const instanceId =
        closingInstanceId ?? currentInstanceIdRef.current ?? undefined;
      if (instanceId != null) {
        rememberSelectedInstance(Number(instanceId));
      }
      const remainingDocked = dockedSessionTabsFromWorkspace(
        workspaceRef.current,
      )
        .filter((tab) => !closedIds.has(Number(tab.id)))
        .filter((tab) => String(tab.agentInstanceId) === String(instanceId));
      if (remainingDocked.length) {
        const target = remainingDocked[remainingDocked.length - 1];
        rememberActiveSession(Number(instanceId), target.id);
        history.push(buildSessionPath(resolvedBasePathRef.current, target.id));
      } else {
        rememberActiveSession(Number(instanceId), undefined);
        history.push(resolvedBasePathRef.current);
      }
    },
    [rememberActiveSession, rememberSelectedInstance],
  );

  const handleSelectSession = useCallback((id: number) => {
    const floating = workspaceRef.current.floatingWindows.find(
      (window) => Number(window.tabId) === Number(id),
    );
    if (floating) {
      if (floating.minimized) {
        workspaceRef.current.restoreWindow(floating.id);
      } else {
        workspaceRef.current.focusWindow(floating.id);
      }
      return;
    }
    history.push(buildSessionPath(resolvedBasePathRef.current, id));
  }, []);

  const createSession = useCallback(
    async (targetInstanceId?: number): Promise<any> => {
      const id =
        targetInstanceId || currentInstanceIdRef.current || instances[0]?.id;
      if (!id) {
        message.warning(intl.formatMessage({ id: 'chat.noAgentsAvailable' }));
        return null;
      }
      try {
        const preferences = preferencesRef.current;
        const created = await sessionApi.create({
          agentInstanceId: id,
          title: intl.formatMessage({ id: 'chat.newSessionTitle' }),
          deviceConnectionId: preferences.deviceConnectionId,
        });
        if (created?.id) {
          if (!activeSessionIdRef.current) {
            try {
              if (preferences.runMode !== RUN_MODE.WRITE) {
                await sessionApi.updateRunMode(created.id, preferences.runMode);
              }
              if (preferences.activeInputMode) {
                await sessionApi.updateActiveInputMode(
                  created.id,
                  preferences.activeInputMode,
                );
              }
            } catch {
              // Persisting pre-session overrides is best-effort.
            }
          }
          const nextTab: OpenSessionTab = {
            id: Number(created.id),
            title:
              created.title ||
              intl.formatMessage({ id: 'chat.newSessionTitle' }),
            agentInstanceId: Number(created.agentInstanceId ?? id),
          };
          seedNewSessionCaches(queryClient, tenantId, {
            ...created,
            ...nextTab,
          });
          const previous = openTabsRef.current;
          const nextTabs = previous.some((tab) => tab.id === nextTab.id)
            ? previous.map((tab) =>
                tab.id === nextTab.id ? { ...tab, ...nextTab } : tab,
              )
            : [...previous, nextTab];
          openTabsRef.current = nextTabs;
          writeStoredSessionTabs(nextTabs);
          setOpenTabs(nextTabs);
          if (
            !workspaceRef.current.tabs.some(
              (tab) => tab.id === String(nextTab.id),
            )
          ) {
            workspaceRef.current.addTab(
              {
                id: String(nextTab.id),
                kind: 'session',
                title: nextTab.title,
                payload: {
                  sessionId: nextTab.id,
                  agentInstanceId: nextTab.agentInstanceId,
                },
                closable: true,
                detachable: true,
              },
              true,
            );
          }
          rememberActiveSession(nextTab.agentInstanceId, nextTab.id);
          void queryClient.invalidateQueries({
            queryKey: tenantQueryKey(tenantId, 'session-search'),
          });
          void queryClient.invalidateQueries({
            queryKey: tenantQueryKey(tenantId, 'session-detail', created.id),
          });
          rememberSelectedInstance(nextTab.agentInstanceId);
          history.push(buildSessionPath(resolvedBasePath, nextTab.id));
        }
        return created;
      } catch (error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'chat.sessionCreateFailed' }),
          ),
        );
        return null;
      }
    },
    [
      instances,
      intl,
      message,
      queryClient,
      rememberActiveSession,
      rememberSelectedInstance,
      resolvedBasePath,
      tenantId,
    ],
  );

  const handleCloseTab = useCallback(
    (session: any) => {
      const closedId = Number(session.id);
      const activeDocked = activeSessionIdRef.current;
      const closingInstanceId =
        session.agentInstanceId ?? currentInstanceIdRef.current;
      void desktopTabs.releaseSession(closedId);
      removeOpenTabs(new Set([closedId]));
      const remainingDocked = dockedSessionTabsFromWorkspace(
        workspaceRef.current,
      ).filter((tab) => tab.id !== closedId);
      syncRememberedAfterTabRemoval(new Set([closedId]), remainingDocked);
      if (closedId !== activeDocked) return;
      navigateAfterClosingActive(new Set([closedId]), closingInstanceId);
    },
    [
      desktopTabs.releaseSession,
      navigateAfterClosingActive,
      removeOpenTabs,
      syncRememberedAfterTabRemoval,
    ],
  );

  const removeSessionForPopout = useCallback(
    (id: number, instanceId: number) => {
      const activeDocked = activeSessionIdRef.current;
      if (id === activeDocked) {
        setObservabilityBySession((previous) => ({
          ...previous,
          [String(id)]: EMPTY_SESSION_OBSERVABILITY,
        }));
        workspaceRef.current.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.NONE);
      }
      const closedIds = new Set([id]);
      const remainingDocked = dockedSessionTabsFromWorkspace(
        workspaceRef.current,
      ).filter((tab) => tab.id !== id);
      removeOpenTabs(closedIds);
      syncRememberedAfterTabRemoval(closedIds, remainingDocked);
      if (id === activeDocked) {
        navigateAfterClosingActive(closedIds, instanceId || undefined);
      }
      if (!remainingDocked.length) {
        lastKnownSessionIdRef.current = undefined;
      }
    },
    [navigateAfterClosingActive, removeOpenTabs, syncRememberedAfterTabRemoval],
  );

  const handlePopOutSession = useCallback(
    (session: any) => {
      const id = Number(session.id);
      if (!Number.isFinite(id) || id <= 0) return;
      const instanceId = Number(
        session.agentInstanceId ?? currentInstanceIdRef.current ?? 0,
      );
      const activeDocked = activeSessionIdRef.current;
      if (id === activeDocked) {
        writeSessionObservability(id, {
          tabs: obsTabs,
          active: obsActiveTab,
        });
      }
      const opened = openWorkspacePopout({
        kind: 'session',
        title: session.title || `#${id}`,
        payload: {
          sessionId: id,
          ...(instanceId ? { agentInstanceId: instanceId } : {}),
        },
      });
      if (!opened) {
        message.error(
          intl.formatMessage({ id: 'chat.workspace.popoutBlocked' }),
        );
        return;
      }
      const presentedTab = desktopTabs.tabs.find(
        (tab) => tab.id === desktopTabs.activeTabId,
      );
      if (
        presentedTab?.kind === 'BROWSER' &&
        Number(presentedTab.sessionId) === id
      ) {
        desktopTabs.setBrowserHost('external');
      }
      workspaceRef.current.closeTab(String(id));
      removeSessionForPopout(id, instanceId);
    },
    [desktopTabs, intl, message, obsActiveTab, obsTabs, removeSessionForPopout],
  );

  const handleFloatingPopOutWindow = useCallback(
    (floatingWindow: WorkspaceFloatingWindow) => {
      const id = Number(
        floatingWindow.payload?.sessionId ?? floatingWindow.tabId,
      );
      const presentedTab = desktopTabs.tabs.find(
        (tab) => tab.id === desktopTabs.activeTabId,
      );
      const browserOwnedByWindow =
        desktopTabs.browserHost === 'floating' &&
        desktopTabs.browserHostWindowId === floatingWindow.id;
      const browserPresentedForSession =
        presentedTab?.kind === 'BROWSER' &&
        Number(presentedTab.sessionId) === id;
      if (browserOwnedByWindow || browserPresentedForSession) {
        desktopTabs.setBrowserHost('external');
      }
      popoutFloatingWindowIdsRef.current.add(floatingWindow.id);
      workspaceRef.current.closeWindow(floatingWindow.id);
    },
    [desktopTabs],
  );

  const handleRenameSession = useCallback(
    async (sessionId: number, title: string): Promise<boolean> => {
      try {
        const updated = await sessionApi.update(sessionId, title);
        const nextTitle = updated?.title || title;
        setOpenTabs((previous) =>
          previous.map((tab) =>
            tab.id === sessionId ? { ...tab, title: nextTitle } : tab,
          ),
        );
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-search'),
        });
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-detail', sessionId),
        });
        message.success(intl.formatMessage({ id: 'chat.renamed' }));
        return true;
      } catch (error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'chat.renameFailed' }),
          ),
        );
        return false;
      }
    },
    [intl, message, queryClient, tenantId],
  );

  const handleCloseSessionPermanent = useCallback(
    async (session: any): Promise<boolean> => {
      try {
        const closedId = Number(session.id);
        await sessionApi.close(closedId);
        void desktopTabs.releaseSession(closedId);
        removeOpenTabs(new Set([closedId]));
        const remainingDocked = dockedSessionTabsFromWorkspace(
          workspaceRef.current,
        ).filter((tab) => tab.id !== closedId);
        syncRememberedAfterTabRemoval(new Set([closedId]), remainingDocked);
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-search'),
        });
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-detail', closedId),
        });
        message.success(intl.formatMessage({ id: 'chat.sessionClosed' }));
        navigateAfterClosingActive(
          new Set([closedId]),
          session.agentInstanceId ?? currentInstanceIdRef.current,
        );
        return true;
      } catch (error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'chat.sessionCloseFailed' }),
          ),
        );
        return false;
      }
    },
    [
      desktopTabs.releaseSession,
      intl,
      message,
      navigateAfterClosingActive,
      queryClient,
      removeOpenTabs,
      syncRememberedAfterTabRemoval,
      tenantId,
    ],
  );

  const handleBatchCloseSessions = useCallback(
    async (ids: number[]): Promise<boolean> => {
      if (!ids.length) return false;
      try {
        await sessionApi.batchClose(ids);
        for (const closedId of ids) {
          void desktopTabs.releaseSession(Number(closedId));
        }
        const idSet = new Set(ids.map(Number));
        removeOpenTabs(idSet);
        const remainingDocked = dockedSessionTabsFromWorkspace(
          workspaceRef.current,
        ).filter((tab) => !idSet.has(Number(tab.id)));
        syncRememberedAfterTabRemoval(idSet, remainingDocked);
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-search'),
        });
        void queryClient.invalidateQueries({
          queryKey: tenantQueryKey(tenantId, 'session-detail'),
        });
        message.success(
          intl.formatMessage(
            { id: 'chat.batchCloseSuccess' },
            { count: ids.length },
          ),
        );
        navigateAfterClosingActive(idSet, currentInstanceIdRef.current);
        return true;
      } catch (error) {
        message.error(
          toErrorMessage(
            error,
            intl.formatMessage({ id: 'chat.batchCloseFailed' }),
          ),
        );
        return false;
      }
    },
    [
      desktopTabs.releaseSession,
      intl,
      message,
      navigateAfterClosingActive,
      queryClient,
      removeOpenTabs,
      syncRememberedAfterTabRemoval,
      tenantId,
    ],
  );

  const handleInstanceChange = useCallback(
    (nextId: number) => {
      rememberSelectedInstance(nextId);
      const targetTabs = workspaceRef.current.tabs.filter(
        (tab) =>
          tab.kind === 'session' &&
          String(tab.payload?.agentInstanceId) === String(nextId),
      );
      if (!targetTabs.length) {
        history.push(resolvedBasePathRef.current);
        return;
      }
      const rememberedId = activeSessionByInstanceRef.current[String(nextId)];
      const target =
        targetTabs.find((tab) => Number(tab.id) === Number(rememberedId)) ||
        targetTabs[targetTabs.length - 1];
      rememberActiveSession(nextId, Number(target.id));
      history.push(
        buildSessionPath(resolvedBasePathRef.current, Number(target.id)),
      );
    },
    [rememberActiveSession, rememberSelectedInstance],
  );

  const toggleObsTab = useCallback(
    (tab: ObsTab) => {
      if (dockSessionId == null) return;
      if (obsTabs.includes(tab)) {
        if (obsActiveTab === tab) {
          const next = obsTabs.filter((item) => item !== tab);
          updateSessionObservability(dockSessionId, () => ({
            tabs: next,
            active: next[next.length - 1] ?? obsActiveTab,
          }));
          if (next.length) {
            workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.OBSERVABILITY);
          } else {
            workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.NONE);
          }
        } else {
          updateSessionObservability(dockSessionId, () => ({
            tabs: obsTabs,
            active: tab,
          }));
          workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.OBSERVABILITY);
        }
        return;
      }
      updateSessionObservability(dockSessionId, () => ({
        tabs: [...obsTabs, tab],
        active: tab,
      }));
      workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.OBSERVABILITY);
    },
    [
      dockSessionId,
      obsTabs,
      obsActiveTab,
      updateSessionObservability,
      workspace.setRightWorkspaceMode,
    ],
  );

  const closeObsTab = useCallback(
    (tab: ObsTab) => {
      if (dockSessionId == null) return;
      const next = obsTabs.filter((item) => item !== tab);
      updateSessionObservability(dockSessionId, () => ({
        tabs: next,
        active:
          obsActiveTab === tab
            ? (next[next.length - 1] ?? 'usage')
            : obsActiveTab,
      }));
      if (!next.length) {
        workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.NONE);
      }
    },
    [
      dockSessionId,
      obsTabs,
      obsActiveTab,
      updateSessionObservability,
      workspace.setRightWorkspaceMode,
    ],
  );

  const closeAllObsTabs = useCallback(() => {
    if (dockSessionId != null) {
      updateSessionObservability(dockSessionId, () => ({
        tabs: [],
        active: 'usage',
      }));
    }
    workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.NONE);
  }, [
    dockSessionId,
    updateSessionObservability,
    workspace.setRightWorkspaceMode,
  ]);

  const handleObsTabChange = useCallback(
    (tab: ObsTab) => {
      if (dockSessionId == null) return;
      updateSessionObservability(dockSessionId, (previous) => ({
        ...previous,
        active: tab,
      }));
    },
    [dockSessionId, updateSessionObservability],
  );

  const handleToolbarConsoleClick = useCallback(() => {
    closeAllObsTabs();
  }, [closeAllObsTabs]);

  const activateChatBrowserDock = useCallback(() => {
    if (!canHostChatBrowser) return;
    desktopTabs.setBrowserHost('chat');
  }, [canHostChatBrowser, desktopTabs.setBrowserHost]);

  useEffect(() => {
    if (
      !desktopTabs.enabled ||
      dockSessionId == null ||
      !canHostChatBrowser ||
      workspace.focusedSurface.startsWith('floating:')
    ) {
      return;
    }
    if (desktopTabs.browserHost === 'external') return;
    if (
      mainSessionActiveTab &&
      (mainSessionActiveTab.kind === 'BROWSER' ||
        isLocalFilesTab(mainSessionActiveTab))
    ) {
      if (desktopTabs.browserHost !== 'chat') {
        desktopTabs.setBrowserHost('chat');
      }
      if (desktopTabs.activeTabId !== mainSessionActiveTab.id) {
        void desktopTabs.activateTab(mainSessionActiveTab.id, dockSessionId);
      }
      return;
    }
    const activeGlobal = desktopTabs.tabs.find(
      (tab) => tab.id === desktopTabs.activeTabId,
    );
    if (
      desktopTabs.activeTabId !== 'console' &&
      activeGlobal &&
      activeGlobal.kind !== 'CONSOLE'
    ) {
      const ownerSession =
        activeGlobal.sessionId != null ? Number(activeGlobal.sessionId) : null;
      const belongsToOtherSession =
        ownerSession != null
          ? ownerSession !== Number(dockSessionId)
          : isLocalFilesTab(activeGlobal) &&
            activeGlobal.id !== mainSessionActiveTab?.id;
      if (belongsToOtherSession) {
        void desktopTabs.showConsole(dockSessionId);
      }
    }
  }, [
    canHostChatBrowser,
    desktopTabs.enabled,
    desktopTabs.browserHost,
    desktopTabs.activeTabId,
    desktopTabs.tabs,
    desktopTabs.activateTab,
    desktopTabs.showConsole,
    desktopTabs.setBrowserHost,
    dockSessionId,
    mainSessionActiveTab?.id,
    mainSessionActiveTab?.kind,
    workspace.focusedSurface,
  ]);

  useEffect(() => {
    if (!desktopDockHostedInChat) return;
    workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.NONE);
  }, [desktopDockHostedInChat, workspace.setRightWorkspaceMode]);

  const toggleChatBrowserDock = useCallback(() => {
    if (!desktopTabs.enabled) return;
    if (browserHostedInChat) {
      void desktopTabs.showConsole(dockSessionId);
      return;
    }
    if (!canHostChatBrowser) return;
    setBrowserDockWidth(defaultBrowserDockWidth(currentViewportWidth()));
    desktopTabs.setBrowserHost('chat');
    if (mainSessionActiveTab?.kind === 'BROWSER') {
      if (desktopTabs.activeTabId !== mainSessionActiveTab.id) {
        void desktopTabs.activateTab(mainSessionActiveTab.id, dockSessionId);
      }
      return;
    }
    const browserTabs = desktopTabs.tabs.filter(
      (tab) =>
        tab.kind === 'BROWSER' &&
        (dockSessionId == null || tab.sessionId === dockSessionId),
    );
    const target =
      browserTabs.find((tab) => tab.id === mainSessionActiveTabId) ||
      browserTabs[browserTabs.length - 1];
    if (target) {
      void desktopTabs.activateTab(target.id, dockSessionId);
    } else {
      void desktopTabs.createBrowserTab({ sessionId: dockSessionId });
    }
  }, [
    browserHostedInChat,
    canHostChatBrowser,
    desktopTabs,
    dockSessionId,
    mainSessionActiveTab?.id,
    mainSessionActiveTab?.kind,
    mainSessionActiveTabId,
  ]);

  const toggleChatLocalFilesDock = useCallback(() => {
    if (!desktopTabs.enabled) return;
    if (localFilesHostedInChat) {
      void desktopTabs.showConsole(dockSessionId);
      return;
    }
    if (!canHostChatBrowser) return;
    setBrowserDockWidth(defaultBrowserDockWidth(currentViewportWidth()));
    desktopTabs.setBrowserHost('chat');
    void desktopTabs.openWorkspaceDirectory(dockSessionId);
  }, [canHostChatBrowser, desktopTabs, dockSessionId, localFilesHostedInChat]);

  useDesktopBrowserActivated((event) => {
    if (!desktopTabs.enabled) return;
    if (
      event?.sessionId != null &&
      dockSessionId != null &&
      event.sessionId !== dockSessionId
    ) {
      return;
    }
    if (event?.tabId) {
      const eventTab = desktopTabs.tabs.find((tab) => tab.id === event.tabId);
      // The tab list may not have caught up with the activation event yet;
      // only reject when the tab is known to be a non-browser tab.
      if (eventTab && eventTab.kind !== 'BROWSER') return;
    } else if (desktopTabs.activeTab?.kind !== 'BROWSER') {
      if (desktopTabs.browserHost === 'chat') {
        desktopTabs.setBrowserHost('main');
      }
      return;
    }
    if (desktopTabs.browserHost === 'external') return;
    if (desktopTabs.browserHost === 'floating') return;
    activateChatBrowserDock();
    if (event?.tabId && desktopTabs.activeTabId !== event.tabId) {
      void desktopTabs.activateTab(
        event.tabId,
        event.sessionId ?? dockSessionId,
      );
    }
  });

  const chatBrowserWasActiveRef = useRef(false);
  useEffect(() => {
    if (!desktopTabs.enabled) return;
    if (desktopTabs.browserSplitActive) {
      if (desktopTabs.browserHost === 'chat') {
        chatBrowserWasActiveRef.current = true;
      }
      return;
    }
    if (desktopTabs.browserHost === 'chat' && chatBrowserWasActiveRef.current) {
      chatBrowserWasActiveRef.current = false;
      desktopTabs.setBrowserHost('main');
    }
  }, [
    desktopTabs.enabled,
    desktopTabs.browserSplitActive,
    desktopTabs.browserHost,
    desktopTabs.setBrowserHost,
  ]);

  const setBrowserHostRef = useRef(desktopTabs.setBrowserHost);
  setBrowserHostRef.current = desktopTabs.setBrowserHost;
  const desktopShowConsoleRef = useRef(desktopTabs.showConsole);
  desktopShowConsoleRef.current = desktopTabs.showConsole;
  const browserDockOwnedRef = useRef(false);
  browserDockOwnedRef.current =
    canHostChatBrowser &&
    desktopTabs.enabled &&
    desktopTabs.browserHost === 'chat';
  useEffect(() => {
    return () => {
      if (!browserDockOwnedRef.current) return;
      browserDockOwnedRef.current = false;
      setBrowserHostRef.current('main');
      void desktopShowConsoleRef.current();
    };
  }, []);

  const closeChatBrowserDock = useCallback(() => {
    void desktopTabs.showConsole(dockSessionId);
  }, [desktopTabs.showConsole, dockSessionId]);

  useEffect(() => {
    if (!desktopTabs.enabled) {
      if (
        workspace.rightWorkspaceMode === RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER
      ) {
        workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.NONE);
      }
      return;
    }
    if (desktopTabs.browserSplitActive && desktopTabs.browserHost === 'main') {
      if (
        workspace.rightWorkspaceMode !== RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER
      ) {
        workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER);
      }
      return;
    }
    if (workspace.rightWorkspaceMode === RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER) {
      workspace.setRightWorkspaceMode(
        obsTabs.length > 0 && !desktopDockHostedInChat
          ? RIGHT_WORKSPACE_MODE.OBSERVABILITY
          : RIGHT_WORKSPACE_MODE.NONE,
      );
    }
  }, [
    desktopTabs.enabled,
    desktopTabs.browserSplitActive,
    desktopTabs.browserHost,
    desktopTabs.activeTabId,
    desktopDockHostedInChat,
    workspace.rightWorkspaceMode,
    workspace.setRightWorkspaceMode,
    obsTabs.length,
  ]);

  const startResize = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = dockWidth;
      const updateDockWidth = desktopDockHostedInChat
        ? setBrowserDockWidth
        : setObsDockWidth;
      let latestWidth = startWidth;
      const clampWidth = desktopDockHostedInChat
        ? clampBrowserDockWidth
        : clampDockWidth;
      const onMove = (moveEvent: PointerEvent) => {
        const next = clampWidth(
          startWidth + (startX - moveEvent.clientX),
          window.innerWidth,
        );
        latestWidth = next;
        updateDockWidth(next);
      };
      const finish = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        try {
          window.localStorage.setItem(
            desktopDockHostedInChat
              ? UI_STORAGE_KEYS.BROWSER_DOCK_WIDTH
              : UI_STORAGE_KEYS.DOCK_WIDTH,
            String(Math.round(latestWidth)),
          );
        } catch {
          // Ignore unavailable storage.
        }
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', finish);
      window.addEventListener('pointercancel', finish);
    },
    [desktopDockHostedInChat, dockWidth],
  );

  const handleTabDetached = useCallback(
    (
      tab: WorkspaceTabDescriptor,
      _window: WorkspaceFloatingWindow,
      nextState: WorkspaceContextValue['state'],
    ) => {
      const detachedId = Number(tab.id);
      if (detachedId !== activeSessionIdRef.current) return;
      const presentedTab = desktopTabs.tabs.find(
        (item) => item.id === desktopTabs.activeTabId,
      );
      if (
        presentedTab?.kind === 'BROWSER' &&
        Number(presentedTab.sessionId) === detachedId &&
        (desktopTabs.browserHost === 'chat' ||
          desktopTabs.browserHost === 'main')
      ) {
        // The browser dock moves with the session into the floating window instead of
        // leaving the native browser view behind at its old main-dock bounds.
        desktopTabs.setBrowserHost('floating', _window.id);
      }
      const detachedInstanceId = Number(
        tab.payload?.agentInstanceId ?? currentInstanceIdRef.current ?? 0,
      );
      if (detachedInstanceId) rememberSelectedInstance(detachedInstanceId);
      const previousTabs = workspaceRef.current.tabs;
      const detachedIndex = previousTabs.findIndex(
        (item) => Number(item.id) === detachedId,
      );
      const sameInstance = (item: WorkspaceTabDescriptor) =>
        item.kind === 'session' &&
        String(item.payload?.agentInstanceId) === String(detachedInstanceId);
      const candidates = nextState.tabs.filter(sameInstance);
      let target: WorkspaceTabDescriptor | undefined;
      if (detachedIndex >= 0) {
        target = nextState.tabs.find((item) => {
          if (!sameInstance(item)) return false;
          const previousIndex = previousTabs.findIndex(
            (previousTab) => previousTab.id === item.id,
          );
          return previousIndex > detachedIndex;
        });
        if (!target) {
          const earlier = candidates.filter((item) => {
            const previousIndex = previousTabs.findIndex(
              (previousTab) => previousTab.id === item.id,
            );
            return previousIndex >= 0 && previousIndex < detachedIndex;
          });
          target = earlier[earlier.length - 1];
        }
      }
      if (!target) target = candidates[candidates.length - 1];
      if (detachedInstanceId && target) {
        const targetId = Number(target.id);
        rememberActiveSession(detachedInstanceId, targetId);
        history.push(buildSessionPath(resolvedBasePathRef.current, targetId));
      } else {
        if (detachedInstanceId) {
          rememberActiveSession(detachedInstanceId, undefined);
        }
        history.push(resolvedBasePathRef.current);
      }
    },
    [
      desktopTabs.activeTabId,
      desktopTabs.browserHost,
      desktopTabs.setBrowserHost,
      desktopTabs.tabs,
      rememberActiveSession,
      rememberSelectedInstance,
    ],
  );

  const handleWindowClosed = useCallback(
    (closedWindow: WorkspaceFloatingWindow) => {
      const closedId = Number(closedWindow.tabId);
      const closingInstanceId = Number(
        closedWindow.payload?.agentInstanceId ??
          currentInstanceIdRef.current ??
          0,
      );
      if (popoutFloatingWindowIdsRef.current.has(closedWindow.id)) {
        removeSessionForPopout(closedId, closingInstanceId);
        return;
      }
      handleCloseTab({
        id: closedId,
        agentInstanceId: closingInstanceId || undefined,
      });
    },
    [handleCloseTab, removeSessionForPopout],
  );

  const handleWindowDocked = useCallback(
    (
      _dockedWindow: WorkspaceFloatingWindow,
      tab: WorkspaceTabDescriptor,
      nextState: WorkspaceContextValue['state'],
    ) => {
      const dockedId = Number(tab.id);
      const instanceId = Number(
        tab.payload?.agentInstanceId ?? currentInstanceIdRef.current ?? 0,
      );
      if (instanceId) rememberSelectedInstance(instanceId);
      rememberActiveSession(instanceId || undefined, dockedId);
      const activeId = activeSessionIdRef.current;
      const activeIsDocked =
        activeId != null &&
        nextState.tabs.some((item) => Number(item.id) === Number(activeId));
      if (!activeIsDocked) {
        history.push(buildSessionPath(resolvedBasePathRef.current, dockedId));
      }
    },
    [rememberActiveSession, rememberSelectedInstance],
  );

  useEffect(() => {
    if (!routeFloatingWindow) return;
    const instanceId = Number(
      routeFloatingWindow.payload?.agentInstanceId ??
        currentInstanceIdRef.current ??
        0,
    );
    workspaceRef.current.focusWindow(routeFloatingWindow.id);
    const remaining = workspaceRef.current.tabs.filter(
      (tab) =>
        tab.kind === 'session' &&
        (instanceId
          ? String(tab.payload?.agentInstanceId) === String(instanceId)
          : true),
    );
    if (remaining.length) {
      const target = remaining[remaining.length - 1];
      rememberActiveSession(instanceId || undefined, Number(target.id));
      history.replace(
        buildSessionPath(resolvedBasePathRef.current, Number(target.id)),
      );
    } else {
      rememberActiveSession(instanceId || undefined, undefined);
      history.replace(resolvedBasePathRef.current);
    }
  }, [routeFloatingWindow?.id, rememberActiveSession]);

  handlersRef.current = {
    onTabDetached: handleTabDetached,
    onWindowClosed: handleWindowClosed,
    onWindowDocked: handleWindowDocked,
  };

  const routeSessionFloating = Boolean(routeFloatingWindow);

  return (
    <div
      className={`chat-page${trainingMode ? ' chat-page-training' : ''}${embedded ? ' chat-page-embedded' : ''}${minimal ? ' chat-page-minimal' : ''}`}
    >
      {minimal && !activeSessionId ? (
        <div className="chat-minimal-topbar">
          <span className="chat-minimal-brand">
            <RobotOutlined />
            {intl.formatMessage({ id: 'chat.liteTitle' })}
          </span>
          <Button
            size="small"
            icon={<DesktopOutlined />}
            onClick={() => history.push(CHAT_SURFACE_BASE_PATH.console)}
          >
            {intl.formatMessage({ id: 'chat.liteConsole' })}
          </Button>
        </div>
      ) : null}
      <SessionStrip
        instances={instances}
        sessions={currentDockedTabs}
        activeSessionId={activeDockedSessionId}
        workingSessionIds={workingSessionIds}
        activeInstanceId={currentInstanceId}
        instanceSubtitles={buildPersonalInstanceSubtitles(
          instances,
          routes,
          (id, values) => intl.formatMessage({ id }, values),
        )}
        loadingInstances={instancesQuery.isLoading}
        loadingSessions={false}
        onInstanceChange={handleInstanceChange}
        onSelectSession={handleSelectSession}
        onCloseSession={handleCloseTab}
        onPopOutSession={handlePopOutSession}
        onRenameSession={handleRenameSession}
        onCloseSessionPermanent={handleCloseSessionPermanent}
        onBatchCloseSessions={handleBatchCloseSessions}
        onNewSession={() => void createSession(currentInstanceId)}
        onManageInstances={() => history.push(ROUTES.INSTANCES)}
        onCreateInstance={() => history.push(`${ROUTES.INSTANCES}?create=1`)}
      />
      <div className="chat-workspace">
        {!showDockedMain && !minimal && !embedded && !floatingOnlyMode ? (
          <div className="chat-workspace-toolbar">
            <ObservabilityToolbar
              tabs={obsTabs}
              activeTab={obsActiveTab}
              contextPercent={0}
              tokenText="-"
              onToggle={toggleObsTab}
              onConsoleClick={handleToolbarConsoleClick}
              consoleActive={obsTabs.length === 0 && !desktopDockHostedInChat}
              browserActive={browserHostedInChat}
              localFilesActive={localFilesHostedInChat}
              browserSessionId={dockSessionId}
              onBrowserToggle={toggleChatBrowserDock}
              onLocalFilesToggle={toggleChatLocalFilesDock}
            />
          </div>
        ) : null}
        <div
          className="chat-main"
          onPointerDownCapture={() => workspace.focusWorkspace()}
        >
          <div
            className={`chat-layout ${showInlineDock ? 'with-dock' : ''}${!showDockedMain ? ' full-width' : ''}${desktopDockHostedInChat ? ' has-browser-dock' : ''}`}
          >
            {showDockedMain ? (
              <SessionConversationView
                sessionId={routeSessionFloating ? undefined : routeSessionId}
                selectedInstanceId={selectedInstanceId}
                onSelectInstance={rememberSelectedInstance}
                minimal={minimal}
                surface={surface}
                basePath={basePath}
                lockedInstance={lockedInstance}
                lockedRoute={lockedRoute}
                variant="docked"
                observability={
                  minimal
                    ? undefined
                    : {
                        tabs: obsTabs,
                        activeTab: obsActiveTab,
                        onToggle: toggleObsTab,
                        onConsoleClick: handleToolbarConsoleClick,
                        consoleActive:
                          obsTabs.length === 0 && !desktopDockHostedInChat,
                        browserActive: browserHostedInChat,
                        localFilesActive: localFilesHostedInChat,
                        browserSessionId: dockSessionId,
                        onBrowserToggle: toggleChatBrowserDock,
                        onLocalFilesToggle: toggleChatLocalFilesDock,
                      }
                }
                onSseStatusChange={onSseStatusChange}
                onSessionLoaded={handleSessionLoaded}
                onSessionCreated={handleSessionCreated}
                onWorkingChange={handleSessionWorkingChange}
                onModelRouteChange={setActiveModelRouteId}
                onPreferencesChange={handlePreferencesChange}
              />
            ) : null}
            {showInlineDock ? (
              <WorkspaceRightWorkspaceSurface
                className="chat-right-workspace"
                style={showFullWidthDock ? undefined : { width: dockWidth }}
              >
                {showDockedMain ? (
                  <div className="obs-resizer" onPointerDown={startResize}>
                    <span />
                  </div>
                ) : null}
                {browserHostedInChat ? (
                  <FloatingBrowserDock
                    sessionId={dockSessionId}
                    layoutKey={`chat:${dockSessionId ?? ''}:${dockWidth}:${showFullWidthDock ? 'full' : 'split'}`}
                    onClose={closeChatBrowserDock}
                  />
                ) : localFilesHostedInChat ? (
                  <FloatingLocalFilesDock
                    sessionId={dockSessionId}
                    onClose={closeChatBrowserDock}
                  />
                ) : (
                  <ObservabilityDock
                    sessionId={dockSessionId as number}
                    tabs={obsTabs}
                    activeTab={obsActiveTab}
                    width={dockWidth}
                    fill={showFullWidthDock}
                    maxInputTokens={maxInputTokensForDock}
                    onTabChange={handleObsTabChange}
                    onCloseTab={closeObsTab}
                    onCloseAll={closeAllObsTabs}
                  />
                )}
              </WorkspaceRightWorkspaceSurface>
            ) : null}
          </div>
        </div>
      </div>
      <WorkspaceFloatingLayer
        labels={floatingLabels}
        onPopOutWindow={handleFloatingPopOutWindow}
        renderContent={(window) => {
          const instanceId = Number(
            window.payload?.agentInstanceId ?? currentInstanceId ?? 0,
          );
          return (
            <FloatingSessionWorkspace
              key={window.id}
              floatingWindow={window}
              instanceId={instanceId || undefined}
              surface={surface}
              basePath={basePath}
              enableObservability={!minimal && !embedded}
              onSessionLoaded={handleSessionLoaded}
              onSessionCreated={handleSessionCreated}
              onWorkingChange={handleSessionWorkingChange}
              preserveBrowserOnUnmount={() => {
                if (!popoutFloatingWindowIdsRef.current.has(window.id)) {
                  return false;
                }
                popoutFloatingWindowIdsRef.current.delete(window.id);
                return true;
              }}
            />
          );
        }}
      />
      {showDockDrawer ? (
        <Drawer
          open
          placement="right"
          closable={false}
          width={DOCK_LAYOUT.COMPACT_DRAWER_WIDTH}
          rootClassName={desktopOverlayClassName('chat-dock-drawer')}
          onClose={
            desktopDockHostedInChat ? closeChatBrowserDock : closeAllObsTabs
          }
          styles={{ body: { padding: 0, overflow: 'hidden', height: '100%' } }}
          destroyOnHidden
        >
          {browserHostedInChat ? (
            <FloatingBrowserDock
              sessionId={dockSessionId}
              layoutKey={`chat-drawer:${dockSessionId ?? ''}:${compactDock ? 'compact' : 'wide'}`}
              onClose={closeChatBrowserDock}
            />
          ) : localFilesHostedInChat ? (
            <FloatingLocalFilesDock
              sessionId={dockSessionId}
              onClose={closeChatBrowserDock}
            />
          ) : (
            <ObservabilityDock
              sessionId={dockSessionId as number}
              tabs={obsTabs}
              activeTab={obsActiveTab}
              width={DOCK_LAYOUT.COMPACT_DRAWER_WIDTH}
              maxInputTokens={maxInputTokensForDock}
              onTabChange={handleObsTabChange}
              onCloseTab={closeObsTab}
              onCloseAll={closeAllObsTabs}
            />
          )}
        </Drawer>
      ) : null}
    </div>
  );
}
