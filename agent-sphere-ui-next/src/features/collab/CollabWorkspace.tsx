import { history, useIntl } from '@umijs/max';
import { type ReactNode, useEffect, useMemo, useRef } from 'react';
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
import { AvatarDetailTab, AvatarWorkspaceSidePanel } from './AvatarWorkspace';
import { CollabWorkspaceTitleSync } from './CollabWorkspaceTitleSync';
import { ConversationDetailPane } from './ConversationDetailPane';
import { CollabRealtimeProvider } from './collabRealtime';
import {
  COLLAB_WORKSPACE_NAMESPACE,
  COLLAB_WORKSPACE_TAB_KIND,
  type CollabDetailTarget,
  collabDetailTargetFromTab,
  collabFallbackRouteForTabKind,
  collabTabRoute,
  ensureCollabRouteTab,
  nextCollabRouteAfterRemoval,
  resolveCollabDetailTarget,
} from './collabWorkspaceAdapter';
import { ConversationDetailPanel } from './components/ConversationDetailPanel';
import { TrainingTabContent } from './TrainingTabContent';
import './collab.css';

export function CollabWorkspaceRoot({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const tenantId = useTenantId();
  return (
    <WorkspaceProvider
      namespace={COLLAB_WORKSPACE_NAMESPACE}
      tenantId={tenantId}
      userId={user?.id ?? user?.username ?? 'anonymous'}
    >
      <CollabRealtimeProvider>
        <CollabWorkspaceTitleSync />
        {children}
      </CollabRealtimeProvider>
    </WorkspaceProvider>
  );
}

export function useCollabRouteTab(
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
    ensureCollabRouteTab(workspaceRef.current, current);
  }, [descriptorId, descriptorKind, descriptorTitle, payloadKey]);
}

export interface CollabWorkspaceTabStripProps {
  routeTabId?: string;
  acceptTab?: (tab: WorkspaceTabDescriptor) => boolean;
}

export function CollabWorkspaceTabStrip({
  routeTabId,
  acceptTab,
}: CollabWorkspaceTabStripProps) {
  const intl = useIntl();
  const workspace = useWorkspace();
  const visibleTabs = acceptTab
    ? workspace.tabs.filter(acceptTab)
    : workspace.tabs;
  const removeTabAndNavigate = (tab: WorkspaceTabDescriptor) => {
    const nextState = workspaceReducer(workspace.state, {
      type: 'removeTab',
      tabId: tab.id,
    });
    const closingActive = workspace.activeTabId === tab.id;
    const closingRoute = routeTabId === tab.id;
    workspace.closeTab(tab.id);
    if (closingActive || closingRoute) {
      const nextVisibleTabs = acceptTab
        ? nextState.tabs.filter(acceptTab)
        : nextState.tabs;
      const nextActive = nextVisibleTabs.some(
        (item) => item.id === nextState.activeTabId,
      )
        ? nextState.activeTabId
        : undefined;
      history.push(
        nextCollabRouteAfterRemoval(
          nextVisibleTabs,
          nextActive,
          collabFallbackRouteForTabKind(tab.kind),
        ),
      );
    }
  };
  if (visibleTabs.length === 0) return null;
  const activeVisibleTabId = visibleTabs.some(
    (tab) => tab.id === workspace.activeTabId,
  )
    ? workspace.activeTabId
    : undefined;
  return (
    <WorkspaceTabStrip
      className="collab-workspace-tabs"
      tabs={visibleTabs}
      activeTabId={activeVisibleTabId}
      ariaLabel={intl.formatMessage({ id: 'collab.workspace.tabs' })}
      labels={{
        openInNewWindow: intl.formatMessage({
          id: 'collab.workspace.openInNewWindow',
        }),
        openInSeparateWindow: intl.formatMessage({
          id: 'collab.workspace.openInSeparateWindow',
        }),
        closeTab: intl.formatMessage({ id: 'collab.workspace.closeTab' }),
        closeMenu: intl.formatMessage({ id: 'collab.workspace.closeTab' }),
        tabStrip: intl.formatMessage({ id: 'collab.workspace.tabs' }),
      }}
      onActivate={(tab) => {
        workspace.activateTab(tab.id);
        workspace.focusWorkspace();
        history.push(collabTabRoute(tab));
      }}
      onPopOutTab={(tab) => {
        const opened = openWorkspacePopout({
          kind: tab.kind,
          title: tab.title,
          payload: tab.payload ?? {},
        });
        if (!opened) return;
        removeTabAndNavigate(tab);
      }}
      onCloseTab={removeTabAndNavigate}
    />
  );
}

export function CollabWorkspaceFloatingLayer() {
  const intl = useIntl();
  const workspace = useWorkspace();
  const labels = useMemo(
    () => ({
      minimize: intl.formatMessage({ id: 'collab.workspace.minimize' }),
      maximize: intl.formatMessage({ id: 'collab.workspace.maximize' }),
      restore: intl.formatMessage({ id: 'collab.workspace.restore' }),
      dockBack: intl.formatMessage({ id: 'collab.workspace.dockBack' }),
      closeWindow: intl.formatMessage({ id: 'collab.workspace.closeWindow' }),
      popOut: intl.formatMessage({ id: 'collab.workspace.openInNewWindow' }),
      minimizedBar: intl.formatMessage({ id: 'collab.workspace.minimizedBar' }),
      restoreWindow: intl.formatMessage({
        id: 'collab.workspace.restoreWindow',
      }),
    }),
    [intl],
  );

  const renderContent = (window: WorkspaceFloatingWindow) => {
    const target = collabDetailTargetFromTab({
      id: window.tabId,
      kind: window.kind,
      payload: window.payload,
    });
    if (!target) return null;
    if (window.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION) {
      return (
        <div className="collab-floating-chat">
          <ConversationDetailPane
            key={`${window.id}-${target.conversationId}`}
            conversationId={target.conversationId}
            onTitleChange={(title) =>
              workspace.updateTab(window.tabId, { title })
            }
          />
        </div>
      );
    }
    if (window.kind === COLLAB_WORKSPACE_TAB_KIND.AVATAR && target.agentId) {
      return (
        <AvatarDetailTab
          key={window.id}
          agentId={target.agentId}
          variant="floating"
          onClose={() => workspace.closeWindow(window.id)}
          onTitleChange={(title) =>
            workspace.updateTab(window.tabId, { title })
          }
        />
      );
    }
    if (window.kind === COLLAB_WORKSPACE_TAB_KIND.TRAINING && target.agentId) {
      return (
        <TrainingTabContent
          key={window.id}
          agentId={target.agentId}
          variant="floating"
          onExit={() => workspace.closeWindow(window.id)}
          onTitleChange={(title) =>
            workspace.updateTab(window.tabId, { title })
          }
        />
      );
    }
    return null;
  };

  return (
    <WorkspaceFloatingLayer labels={labels} renderContent={renderContent} />
  );
}

export function CollabTargetSidePanel({
  target,
}: {
  target?: CollabDetailTarget;
}) {
  if (!target) {
    return (
      <div className="collab-detail-side">
        <div className="collab-detail-side-empty">-</div>
      </div>
    );
  }
  if (target.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION) {
    return <ConversationDetailPanel conversationId={target.conversationId} />;
  }
  return <AvatarWorkspaceSidePanel agentId={target.agentId} />;
}

export interface CollabRoutePageShellProps {
  descriptor?: WorkspaceTabDescriptor;
  routeTarget?: CollabDetailTarget;
  acceptTab?: (tab: WorkspaceTabDescriptor) => boolean;
  renderMain: (
    tab: WorkspaceTabDescriptor,
    workspace: ReturnType<typeof useWorkspace>,
  ) => ReactNode;
  renderRight: (target: CollabDetailTarget) => ReactNode;
}

export function CollabRoutePageShell({
  descriptor,
  routeTarget,
  acceptTab,
  renderMain,
  renderRight,
}: CollabRoutePageShellProps) {
  const intl = useIntl();
  const workspace = useWorkspace();
  const { tabs, activeTabId, floatingWindows, focusedSurface } = workspace;
  const candidateTabs = acceptTab ? tabs.filter(acceptTab) : tabs;
  const activeDockedTab =
    candidateTabs.find((tab) => tab.id === activeTabId) ??
    candidateTabs[candidateTabs.length - 1];
  const showDockedMain = Boolean(routeTarget) && Boolean(activeDockedTab);
  const lastTargetRef = useRef<CollabDetailTarget | undefined>(routeTarget);
  const target = resolveCollabDetailTarget({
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

  const visibleTabs = acceptTab ? tabs.filter(acceptTab) : tabs;
  const showStrip = visibleTabs.length > 0;

  return (
    <div
      className={`collab-workspace-page${showDockedMain ? '' : ' is-full-width'}`}
    >
      {showStrip ? (
        <div className="collab-workspace-bar">
          <CollabWorkspaceTabStrip
            routeTabId={descriptor?.id}
            acceptTab={acceptTab}
          />
        </div>
      ) : null}
      <div className="collab-workspace-page-body">
        {showDockedMain && activeDockedTab ? (
          <main
            className="collab-workspace-main"
            onPointerDownCapture={() => workspace.focusWorkspace()}
          >
            {renderMain(activeDockedTab, workspace)}
          </main>
        ) : null}
        <WorkspaceRightWorkspaceSurface
          className={`collab-workspace-right${showDockedMain ? '' : ' is-full-width'}`}
          aria-label={intl.formatMessage({ id: 'collab.workspace.details' })}
        >
          {target ? renderRight(target) : null}
        </WorkspaceRightWorkspaceSurface>
      </div>
      <CollabWorkspaceFloatingLayer />
    </div>
  );
}
