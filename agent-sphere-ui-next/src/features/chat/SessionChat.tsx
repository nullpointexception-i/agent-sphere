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
import { clampDockWidth, parsePositiveInt } from '@/features/chat/model';
import { shouldFallbackToChatOnSessionError } from '@/features/chat/routeSession';
import {
  type OpenSessionTab,
  readStoredActiveSessionMap,
  readStoredSessionTabs,
  writeStoredActiveSessionMap,
  writeStoredSessionTabs,
} from '@/features/chat/tabStorage';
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
import {
  useDesktopBrowserActivated,
  useDesktopConsoleCollapsed,
  useDesktopTabs,
} from '@/features/desktop/DesktopTabsContext';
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
  const [obsTabs, setObsTabs] = useState<ObsTab[]>([]);
  const [obsActiveTab, setObsActiveTab] = useState<ObsTab>('usage');
  const [dockWidth, setDockWidth] = useState<number>(readStoredDockWidth);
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
  const activeSessionId = routeSession?.id;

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

  const hasDockedSessions = currentDockedTabs.length > 0;
  useDesktopConsoleCollapsed(
    desktopTabs.enabled &&
      desktopTabs.browserSplitActive &&
      !hasDockedSessions,
  );
  const hasAnyOpenSession =
    openTabs.length > 0 ||
    workspace.tabs.length > 0 ||
    floatingWindows.length > 0;
  const hasDock =
    !minimal &&
    obsTabs.length > 0 &&
    dockSessionId != null &&
    !embedded &&
    hasAnyOpenSession &&
    workspace.rightWorkspaceMode !== RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER;
  const showInlineDock = hasDock && !compactDock;
  const showDockDrawer = hasDock && compactDock;
  const showDockedMain = hasDockedSessions || (!hasAnyOpenSession && !hasDock);
  const showFullWidthDock = showInlineDock && !showDockedMain;

  useEffect(() => {
    if (!desktopTabs.enabled) return;
    if (!desktopTabs.browserSplitActive) {
      void desktopTabs.setBrowserOcclusion(false);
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
    desktopTabs.setBrowserOcclusion,
    workspace.floatingWindows,
    workspace.focusedSurface,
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
          const previous = openTabsRef.current;
          const nextTabs = previous.some((tab) => tab.id === nextTab.id)
            ? previous.map((tab) =>
                tab.id === nextTab.id ? { ...tab, ...nextTab } : tab,
              )
            : [...previous, nextTab];
          openTabsRef.current = nextTabs;
          writeStoredSessionTabs(nextTabs);
          setOpenTabs(nextTabs);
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
      removeOpenTabs(new Set([closedId]));
      const remainingDocked = dockedSessionTabsFromWorkspace(
        workspaceRef.current,
      ).filter((tab) => tab.id !== closedId);
      syncRememberedAfterTabRemoval(new Set([closedId]), remainingDocked);
      if (closedId !== activeDocked) return;
      navigateAfterClosingActive(new Set([closedId]), closingInstanceId);
    },
    [navigateAfterClosingActive, removeOpenTabs, syncRememberedAfterTabRemoval],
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
      if (obsTabs.includes(tab)) {
        if (obsActiveTab === tab) {
          const next = obsTabs.filter((item) => item !== tab);
          setObsTabs(next);
          if (next.length) {
            setObsActiveTab(next[next.length - 1]);
            workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.OBSERVABILITY);
          } else {
            workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.NONE);
          }
        } else {
          setObsActiveTab(tab);
          workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.OBSERVABILITY);
        }
        return;
      }
      setObsTabs([...obsTabs, tab]);
      setObsActiveTab(tab);
      workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.OBSERVABILITY);
    },
    [obsTabs, obsActiveTab, workspace.setRightWorkspaceMode],
  );

  const closeObsTab = useCallback(
    (tab: ObsTab) => {
      const next = obsTabs.filter((item) => item !== tab);
      setObsTabs(next);
      if (obsActiveTab === tab) {
        setObsActiveTab(next.length ? next[next.length - 1] : 'usage');
      }
      if (!next.length) {
        workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.NONE);
      }
    },
    [obsTabs, obsActiveTab, workspace.setRightWorkspaceMode],
  );

  const closeAllObsTabs = useCallback(() => {
    setObsTabs([]);
    workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.NONE);
  }, [workspace.setRightWorkspaceMode]);

  const handleToolbarConsoleClick = useCallback(() => {
    closeAllObsTabs();
  }, [closeAllObsTabs]);

  const handleBrowserTabActivate = useCallback(() => {
    setObsTabs([]);
    workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER);
  }, [workspace.setRightWorkspaceMode]);

  useDesktopBrowserActivated(handleBrowserTabActivate);

  useEffect(() => {
    if (!desktopTabs.enabled) {
      if (workspace.rightWorkspaceMode === RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER) {
        workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.NONE);
      }
      return;
    }
    if (desktopTabs.browserSplitActive) {
      if (workspace.rightWorkspaceMode !== RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER) {
        workspace.setRightWorkspaceMode(RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER);
      }
      return;
    }
    if (workspace.rightWorkspaceMode === RIGHT_WORKSPACE_MODE.DESKTOP_BROWSER) {
      workspace.setRightWorkspaceMode(
        obsTabs.length > 0
          ? RIGHT_WORKSPACE_MODE.OBSERVABILITY
          : RIGHT_WORKSPACE_MODE.NONE,
      );
    }
  }, [
    desktopTabs.enabled,
    desktopTabs.browserSplitActive,
    desktopTabs.activeTabId,
    workspace.rightWorkspaceMode,
    workspace.setRightWorkspaceMode,
    obsTabs.length,
  ]);

  const startResize = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const startX = event.clientX;
      const startWidth = dockWidth;
      let latestWidth = startWidth;
      const onMove = (moveEvent: PointerEvent) => {
        const next = clampDockWidth(
          startWidth + (startX - moveEvent.clientX),
          window.innerWidth,
        );
        latestWidth = next;
        setDockWidth(next);
      };
      const finish = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', finish);
        window.removeEventListener('pointercancel', finish);
        try {
          window.localStorage.setItem(
            UI_STORAGE_KEYS.DOCK_WIDTH,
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
    [dockWidth],
  );

  const handleTabDetached = useCallback(
    (
      tab: WorkspaceTabDescriptor,
      _window: WorkspaceFloatingWindow,
      nextState: WorkspaceContextValue['state'],
    ) => {
      const detachedId = Number(tab.id);
      if (detachedId !== activeSessionIdRef.current) return;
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
    [rememberActiveSession, rememberSelectedInstance],
  );

  const handleWindowClosed = useCallback(
    (closedWindow: WorkspaceFloatingWindow) => {
      const closedId = Number(closedWindow.tabId);
      const closingInstanceId = Number(
        closedWindow.payload?.agentInstanceId ??
          currentInstanceIdRef.current ??
          0,
      );
      handleCloseTab({
        id: closedId,
        agentInstanceId: closingInstanceId || undefined,
      });
    },
    [handleCloseTab],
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
        onRenameSession={handleRenameSession}
        onCloseSessionPermanent={handleCloseSessionPermanent}
        onBatchCloseSessions={handleBatchCloseSessions}
        onNewSession={() => void createSession(currentInstanceId)}
        onManageInstances={() => history.push(ROUTES.INSTANCES)}
        onCreateInstance={() => history.push(`${ROUTES.INSTANCES}?create=1`)}
      />
      <div className="chat-workspace">
        {!showDockedMain && !minimal && !embedded ? (
          <div className="chat-workspace-toolbar">
            <ObservabilityToolbar
              tabs={obsTabs}
              activeTab={obsActiveTab}
              contextPercent={0}
              tokenText="-"
              onToggle={toggleObsTab}
              onConsoleClick={handleToolbarConsoleClick}
              consoleActive={
                obsTabs.length === 0 &&
                !(desktopTabs.enabled && desktopTabs.browserSplitActive)
              }
              onBrowserTabActivate={handleBrowserTabActivate}
            />
          </div>
        ) : null}
        <div
          className="chat-main"
          onPointerDownCapture={() => workspace.focusWorkspace()}
        >
          <div
            className={`chat-layout ${showInlineDock ? 'with-dock' : ''}${!showDockedMain ? ' full-width' : ''}`}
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
                          obsTabs.length === 0 &&
                          !(desktopTabs.enabled && desktopTabs.browserSplitActive),
                        onBrowserTabActivate: handleBrowserTabActivate,
                      }
                }
                onSseStatusChange={onSseStatusChange}
                onSessionLoaded={handleSessionLoaded}
                onSessionCreated={handleSessionCreated}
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
                <ObservabilityDock
                  sessionId={dockSessionId as number}
                  tabs={obsTabs}
                  activeTab={obsActiveTab}
                  width={dockWidth}
                  fill={showFullWidthDock}
                  maxInputTokens={maxInputTokensForDock}
                  onTabChange={setObsActiveTab}
                  onCloseTab={closeObsTab}
                  onCloseAll={closeAllObsTabs}
                />
              </WorkspaceRightWorkspaceSurface>
            ) : null}
          </div>
        </div>
      </div>
      <WorkspaceFloatingLayer
        labels={floatingLabels}
        renderContent={(window) => {
          const sessionId = Number(window.payload?.sessionId ?? window.tabId);
          const instanceId = Number(
            window.payload?.agentInstanceId ?? currentInstanceId ?? 0,
          );
          return (
            <SessionConversationView
              key={window.id}
              sessionId={sessionId}
              instanceId={instanceId || undefined}
              variant="floating"
              surface={surface}
              basePath={basePath}
              onSessionLoaded={handleSessionLoaded}
              onSessionCreated={handleSessionCreated}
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
          onClose={closeAllObsTabs}
          styles={{ body: { padding: 0, overflow: 'hidden', height: '100%' } }}
          destroyOnHidden
        >
          <ObservabilityDock
            sessionId={dockSessionId as number}
            tabs={obsTabs}
            activeTab={obsActiveTab}
            width={DOCK_LAYOUT.COMPACT_DRAWER_WIDTH}
            maxInputTokens={maxInputTokensForDock}
            onTabChange={setObsActiveTab}
            onCloseTab={closeObsTab}
            onCloseAll={closeAllObsTabs}
          />
        </Drawer>
      ) : null}
    </div>
  );
}
