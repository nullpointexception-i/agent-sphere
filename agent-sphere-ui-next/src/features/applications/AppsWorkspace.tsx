import { history, useIntl } from '@umijs/max';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/contexts/AuthContext';
import {
  useWorkspace,
  WorkspaceFloatingLayer,
  type WorkspaceFloatingWindow,
  WorkspaceProvider,
  WorkspaceRightWorkspaceSurface,
  type WorkspaceTabDescriptor,
  WorkspaceTabStrip,
} from '@/features/workspace';
import { workspaceReducer } from '@/features/workspace/workspaceModel';
import { openWorkspacePopout } from '@/features/workspace/workspacePopout';
import { useTenantId } from '@/hooks/useTenantId';
import { AppDetailPage } from './AppDetailPage';
import { AppDetailSidePanel } from './AppDetailSidePanel';
import {
  APP_DETAIL_SIDE_PANEL_ID,
  AppDetailSidePanelToggle,
} from './AppDetailSidePanelControl';
import {
  APPS_WORKSPACE_NAMESPACE,
  APPS_WORKSPACE_TAB_KIND,
  type AppsDetailTarget,
  appsDetailTargetFromTab,
  appsDetailTargetFromWindow,
  appsTabAddress,
  appsTabPayloadPatch,
  ensureAppsRouteTab,
  nextAppsRouteAfterRemoval,
  resolveAppsDetailTarget,
} from './appsWorkspaceAdapter';
import { SceneChatContent } from './SceneChatContent';
import './apps.css';

export function AppsWorkspaceRoot({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const tenantId = useTenantId();
  return (
    <WorkspaceProvider
      namespace={APPS_WORKSPACE_NAMESPACE}
      tenantId={tenantId}
      userId={user?.id ?? user?.username ?? 'anonymous'}
    >
      {children}
    </WorkspaceProvider>
  );
}

export function useAppsRouteTab(
  descriptor: WorkspaceTabDescriptor | undefined,
) {
  const workspace = useWorkspace();
  const workspaceRef = useRef(workspace);
  workspaceRef.current = workspace;
  const descriptorRef = useRef(descriptor);
  descriptorRef.current = descriptor;
  const payloadKey = descriptor ? JSON.stringify(descriptor.payload ?? {}) : '';
  const descriptorId = descriptor?.id;
  const descriptorKind = descriptor?.kind;
  const descriptorTitle = descriptor?.title;

  useEffect(() => {
    const current = descriptorRef.current;
    if (!current) return;
    ensureAppsRouteTab(workspaceRef.current, current);
  }, [descriptorId, descriptorKind, descriptorTitle, payloadKey]);
}

function isAppsTab(tab: WorkspaceTabDescriptor): boolean {
  return (
    tab.kind === APPS_WORKSPACE_TAB_KIND.APPLICATION ||
    tab.kind === APPS_WORKSPACE_TAB_KIND.SCENE
  );
}

export interface AppsWorkspaceShellProps {
  routeDescriptor?: WorkspaceTabDescriptor;
  routeTarget?: AppsDetailTarget;
  indexContent?: ReactNode;
}

export function AppsWorkspaceShell({
  routeDescriptor,
  routeTarget,
  indexContent,
}: AppsWorkspaceShellProps) {
  const intl = useIntl();
  const workspace = useWorkspace();
  const { tabs, activeTabId, floatingWindows, focusedSurface } = workspace;
  const [detailPanelOpen, setDetailPanelOpen] = useState(false);

  const activeDockedTab =
    tabs.find((tab) => tab.id === activeTabId && isAppsTab(tab)) ??
    tabs.filter(isAppsTab).slice(-1)[0];
  const isDetailRoute = Boolean(routeTarget);
  const showStrip = tabs.length > 0;

  const lastTargetRef = useRef<AppsDetailTarget | undefined>(routeTarget);
  const target = resolveAppsDetailTarget({
    tabs,
    activeTabId,
    floatingWindows,
    focusedSurface,
    routeTarget,
    lastTarget: lastTargetRef.current,
  });
  useEffect(() => {
    if (target) lastTargetRef.current = target;
  }, [target]);

  const stripLabels = useMemo(
    () => ({
      openInNewWindow: intl.formatMessage({
        id: 'apps.workspace.openInNewWindow',
      }),
      openInSeparateWindow: intl.formatMessage({
        id: 'apps.workspace.openInSeparateWindow',
      }),
      closeTab: intl.formatMessage({ id: 'apps.workspace.closeTab' }),
      closeMenu: intl.formatMessage({ id: 'apps.workspace.closeTab' }),
      tabStrip: intl.formatMessage({ id: 'apps.workspace.tabs' }),
    }),
    [intl],
  );

  const floatingLabels = useMemo(
    () => ({
      minimize: intl.formatMessage({ id: 'apps.workspace.minimize' }),
      maximize: intl.formatMessage({ id: 'apps.workspace.maximize' }),
      restore: intl.formatMessage({ id: 'apps.workspace.restore' }),
      dockBack: intl.formatMessage({ id: 'apps.workspace.dockBack' }),
      closeWindow: intl.formatMessage({ id: 'apps.workspace.closeWindow' }),
      popOut: intl.formatMessage({ id: 'apps.workspace.openInNewWindow' }),
      minimizedBar: intl.formatMessage({ id: 'apps.workspace.minimizedBar' }),
      restoreWindow: intl.formatMessage({
        id: 'apps.workspace.restoreWindow',
      }),
    }),
    [intl],
  );

  const renderDockedTab = (tab: WorkspaceTabDescriptor) => {
    const tabTarget = appsDetailTargetFromTab(tab);
    if (!tabTarget) return null;
    if (tab.kind === APPS_WORKSPACE_TAB_KIND.SCENE) {
      return (
        <SceneChatContent
          key={tab.id}
          appKey={tabTarget.appKey ?? ''}
          sceneId={tabTarget.sceneId}
          sessionId={tabTarget.sessionId}
          variant="docked"
          onBack={() =>
            history.push(
              tabTarget.appKey
                ? ROUTES.APP_DETAIL(tabTarget.appKey)
                : ROUTES.APPS,
            )
          }
          onOpenSession={(sessionId) => {
            const payload = appsTabPayloadPatch(tab, { sessionId });
            workspace.updateTab(tab.id, { payload });
            history.push(
              `${ROUTES.APP_SCENE_CHAT(tabTarget.appKey ?? '', tabTarget.sceneId as number)}?sessionId=${sessionId}`,
            );
          }}
          onTitleChange={(title) => workspace.updateTab(tab.id, { title })}
        />
      );
    }
    return (
      <AppDetailPage
        key={tab.id}
        appKey={tabTarget.appKey}
        appId={tabTarget.appId}
        sceneKey={tabTarget.sceneKey}
        sceneId={tabTarget.sceneId}
        projectId={tabTarget.projectId}
        requirementId={tabTarget.requirementId}
        hideRuns
        onTitleChange={(title) => workspace.updateTab(tab.id, { title })}
      />
    );
  };

  const renderFloatingContent = (window: WorkspaceFloatingWindow) => {
    const windowTarget = appsDetailTargetFromWindow(window);
    if (!windowTarget) return null;
    if (window.kind === APPS_WORKSPACE_TAB_KIND.SCENE) {
      return (
        <SceneChatContent
          key={window.id}
          appKey={windowTarget.appKey ?? ''}
          sceneId={windowTarget.sceneId}
          sessionId={windowTarget.sessionId}
          variant="floating"
          onBack={() => workspace.closeWindow(window.id)}
          onOpenSession={(sessionId) => {
            const payload = appsTabPayloadPatch(
              {
                id: window.tabId,
                kind: window.kind,
                title: window.title,
                payload: window.payload,
              },
              { sessionId },
            );
            workspace.updateTab(window.tabId, { payload });
          }}
          onTitleChange={(title) =>
            workspace.updateTab(window.tabId, { title })
          }
        />
      );
    }
    return (
      <AppDetailPage
        key={window.id}
        appKey={windowTarget.appKey}
        appId={windowTarget.appId}
        sceneKey={windowTarget.sceneKey}
        sceneId={windowTarget.sceneId}
        projectId={windowTarget.projectId}
        requirementId={windowTarget.requirementId}
        variant="floating"
        onTitleChange={(title) => workspace.updateTab(window.tabId, { title })}
      />
    );
  };

  const handleActivateTab = (tab: WorkspaceTabDescriptor) => {
    workspace.activateTab(tab.id);
    workspace.focusWorkspace();
    history.push(appsTabAddress(tab));
  };

  const handleCloseTab = (tab: WorkspaceTabDescriptor) => {
    const nextState = workspaceReducer(workspace.state, {
      type: 'removeTab',
      tabId: tab.id,
    });
    const closingRouteTab = routeDescriptor?.id === tab.id;
    const closingActiveTab = workspace.activeTabId === tab.id;
    workspace.closeTab(tab.id);
    if (isDetailRoute && (closingRouteTab || closingActiveTab)) {
      history.push(
        nextAppsRouteAfterRemoval(nextState.tabs, nextState.activeTabId),
      );
    }
  };

  const handlePopOutTab = (tab: WorkspaceTabDescriptor) => {
    const opened = openWorkspacePopout({
      kind: tab.kind,
      title: tab.title,
      payload: tab.payload ?? {},
    });
    if (!opened) return;
    handleCloseTab(tab);
  };

  const handleDetachTab = (tab: WorkspaceTabDescriptor) => {
    if (routeDescriptor?.id !== tab.id) return;
    const nextState = workspaceReducer(workspace.state, {
      type: 'detachTab',
      tabId: tab.id,
    });
    history.push(
      nextAppsRouteAfterRemoval(nextState.tabs, nextState.activeTabId),
    );
  };

  const handleCloseFloatingWindow = (window: WorkspaceFloatingWindow) => {
    const nextState = workspaceReducer(workspace.state, {
      type: 'closeWindow',
      windowId: window.id,
    });
    workspace.closeWindow(window.id);
    if (routeDescriptor?.id !== window.tabId) return;
    history.push(
      nextAppsRouteAfterRemoval(nextState.tabs, nextState.activeTabId),
    );
  };

  const handleDockFloatingWindow = (window: WorkspaceFloatingWindow) => {
    const nextState = workspaceReducer(workspace.state, {
      type: 'dockWindow',
      windowId: window.id,
    });
    workspace.dockWindow(window.id);
    const dockedTab =
      nextState.tabs.find((tab) => tab.id === nextState.activeTabId) ??
      nextState.tabs[nextState.tabs.length - 1];
    if (dockedTab) history.push(appsTabAddress(dockedTab));
  };

  const showDetail = isDetailRoute && Boolean(activeDockedTab);
  useEffect(() => {
    if (!showDetail) setDetailPanelOpen(false);
  }, [showDetail]);

  return (
    <div className={`apps-workspace${showDetail ? ' is-detail' : ' is-index'}`}>
      {showStrip ? (
        <div className="apps-workspace-bar">
          <WorkspaceTabStrip
            className="apps-workspace-tabs"
            tabs={tabs}
            activeTabId={activeTabId}
            ariaLabel={intl.formatMessage({ id: 'apps.workspace.tabs' })}
            labels={stripLabels}
            onActivate={handleActivateTab}
            onCloseTab={handleCloseTab}
            onDetachTab={handleDetachTab}
            onPopOutTab={handlePopOutTab}
          />
          {showDetail ? (
            <AppDetailSidePanelToggle
              open={detailPanelOpen}
              onToggle={() => setDetailPanelOpen((previous) => !previous)}
              className="apps-workspace-info-toggle"
            />
          ) : null}
        </div>
      ) : null}
      <div className="apps-workspace-body">
        {showDetail && activeDockedTab ? (
          <>
            <main
              className="apps-workspace-main"
              onPointerDownCapture={() => workspace.focusWorkspace()}
            >
              {renderDockedTab(activeDockedTab)}
            </main>
            {detailPanelOpen && target ? (
              <WorkspaceRightWorkspaceSurface
                id={APP_DETAIL_SIDE_PANEL_ID}
                className="apps-workspace-right"
                aria-label={intl.formatMessage({
                  id: 'apps.workspace.rightPanel',
                })}
              >
                <AppDetailSidePanel
                  target={target}
                  onClose={() => setDetailPanelOpen(false)}
                />
              </WorkspaceRightWorkspaceSurface>
            ) : null}
          </>
        ) : (
          <main className="apps-workspace-main apps-workspace-index">
            {indexContent}
          </main>
        )}
      </div>
      <WorkspaceFloatingLayer
        labels={floatingLabels}
        renderContent={renderFloatingContent}
        onCloseWindow={handleCloseFloatingWindow}
        onDockWindow={handleDockFloatingWindow}
        onPopOutWindow={handleCloseFloatingWindow}
      />
    </div>
  );
}
