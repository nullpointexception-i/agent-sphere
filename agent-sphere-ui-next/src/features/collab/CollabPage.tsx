import {
  ContactsOutlined,
  MessageOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { history, useIntl, useLocation, useParams } from '@umijs/max';
import { useEffect, useMemo, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import {
  WorkspaceRightWorkspaceSurface,
  useWorkspace,
} from '@/features/workspace';
import { workspaceReducer } from '@/features/workspace/workspaceModel';
import { parsePositiveInt } from '@/utils/number';
import { AvatarDetailTab, AvatarWorkspaceSidePanel } from './AvatarWorkspace';
import {
  CollabWorkspaceFloatingLayer,
  CollabWorkspaceRoot,
  CollabWorkspaceTabStrip,
  useCollabRouteTab,
} from './CollabWorkspace';
import {
  COLLAB_WORKSPACE_TAB_KIND,
  collabDetailTargetFromTab,
  nextCollabRouteAfterRemoval,
  resolveCollabDetailTarget,
  resolveCollabRouteContext,
  resolveCollabRouteTab,
} from './collabWorkspaceAdapter';
import { AvatarsTab } from './components/AvatarsTab';
import { ContactsTab } from './components/ContactsTab';
import { ConversationsTab } from './components/ConversationsTab';
import { COLLAB_TAB, type CollabTab } from './constants';
import { useCollabNarrow } from './hooks/useCollabNarrow';
import { normalizeConversationId } from './model';
import './collab.css';

const TABS: { key: CollabTab; labelId: string; icon: React.ReactNode }[] = [
  {
    key: COLLAB_TAB.CONVERSATIONS,
    labelId: 'collab.tabConversations',
    icon: <MessageOutlined />,
  },
  {
    key: COLLAB_TAB.AVATARS,
    labelId: 'collab.tabAvatars',
    icon: <TeamOutlined />,
  },
  {
    key: COLLAB_TAB.CONTACTS,
    labelId: 'collab.tabContacts',
    icon: <ContactsOutlined />,
  },
];

function CollabPageContent() {
  const intl = useIntl();
  const params = useParams<{ conversationId?: string }>();
  const location = useLocation();
  const workspace = useWorkspace();
  const routeConversationId = normalizeConversationId(params.conversationId);
  const routeContext = useMemo(
    () => resolveCollabRouteContext(params.conversationId, location.search),
    [params.conversationId, location.search],
  );
  const descriptor = useMemo(
    () => resolveCollabRouteTab(params.conversationId, location.search),
    [params.conversationId, location.search],
  );
  const routeTarget = useMemo(
    () => (descriptor ? collabDetailTargetFromTab(descriptor) : undefined),
    [descriptor],
  );
  useCollabRouteTab(descriptor);

  const search = new URLSearchParams(location.search || '');
  const queryAgentId = parsePositiveInt(search.get('agentId'));
  const queryTab = search.get('tab');
  const initialTab: CollabTab =
    queryAgentId != null || queryTab === COLLAB_TAB.AVATARS
      ? COLLAB_TAB.AVATARS
      : COLLAB_TAB.CONVERSATIONS;
  const [activeTab, setActiveTab] = useState<CollabTab>(initialTab);
  const { shellRef, narrow } = useCollabNarrow();

  useEffect(() => {
    if (routeConversationId !== undefined) {
      setActiveTab(COLLAB_TAB.CONVERSATIONS);
      return;
    }
    const nextSearch = new URLSearchParams(location.search || '');
    const nextAgentId = parsePositiveInt(nextSearch.get('agentId'));
    const nextTab = nextSearch.get('tab');
    if (nextAgentId != null || nextTab === COLLAB_TAB.AVATARS) {
      setActiveTab(COLLAB_TAB.AVATARS);
    }
  }, [routeConversationId, location.search]);

  const openConversation = (id: number) => {
    setActiveTab(COLLAB_TAB.CONVERSATIONS);
    history.push(ROUTES.COLLAB_DETAIL(id));
  };

  const closeConversation = () => {
    setActiveTab(COLLAB_TAB.CONVERSATIONS);
    history.push(ROUTES.COLLAB);
  };

  const openAvatar = (id: number) => {
    setActiveTab(COLLAB_TAB.AVATARS);
    history.push(ROUTES.COLLAB_AVATAR(id));
  };

  const {
    tabs,
    activeTabId,
    floatingWindows,
    focusedSurface,
  } = workspace;
  const avatarTarget = resolveCollabDetailTarget({
    tabs,
    activeTabId,
    floatingWindows,
    focusedSurface,
    routeTarget:
      routeContext.kind === 'avatar' ? routeTarget : undefined,
    kindFilter: COLLAB_WORKSPACE_TAB_KIND.AVATAR,
  });
  const activeDockedAvatarTab =
    tabs.find(
      (tab) =>
        tab.id === activeTabId &&
        tab.kind === COLLAB_WORKSPACE_TAB_KIND.AVATAR,
    ) ??
    tabs
      .filter((tab) => tab.kind === COLLAB_WORKSPACE_TAB_KIND.AVATAR)
      .slice(-1)[0];
  const avatarAgentId =
    avatarTarget?.agentId ??
    (routeContext.kind === 'avatar' ? routeContext.agentId : undefined);
  const avatarWorkspaceMode =
    activeTab === COLLAB_TAB.AVATARS &&
    Boolean(avatarAgentId || activeDockedAvatarTab);

  const closeAvatarTab = (tabId: string) => {
    const nextState = workspaceReducer(workspace.state, {
      type: 'removeTab',
      tabId,
    });
    workspace.closeTab(tabId);
    history.push(
      nextCollabRouteAfterRemoval(
        nextState.tabs,
        nextState.activeTabId,
        `${ROUTES.COLLAB}?tab=${COLLAB_TAB.AVATARS}`,
      ),
    );
  };

  const acceptTab = (tab: { kind: string }) => {
    if (activeTab === COLLAB_TAB.CONVERSATIONS) {
      return tab.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION;
    }
    if (activeTab === COLLAB_TAB.AVATARS) {
      return (
        tab.kind === COLLAB_WORKSPACE_TAB_KIND.AVATAR ||
        tab.kind === COLLAB_WORKSPACE_TAB_KIND.TRAINING
      );
    }
    return false;
  };
  const sectionHasTabs =
    tabs.some(acceptTab) || floatingWindows.some((window) => acceptTab(window));
  const showStrip = activeTab !== COLLAB_TAB.CONTACTS && sectionHasTabs;

  return (
    <div className="page-surface collab-page collab-workspace">
      <div
        ref={shellRef}
        className={`collab-shell ${narrow ? 'is-narrow' : ''}`.trim()}
      >
        <nav
          className="collab-rail"
          aria-label={intl.formatMessage({ id: 'collab.tabsAria' })}
        >
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`collab-rail-item ${activeTab === tab.key ? 'active' : ''}`}
              aria-current={activeTab === tab.key ? 'page' : undefined}
              onClick={() => setActiveTab(tab.key)}
            >
              <span className="collab-rail-icon">{tab.icon}</span>
              <span>{intl.formatMessage({ id: tab.labelId })}</span>
            </button>
          ))}
        </nav>
        <div className="collab-stage">
          {showStrip ? (
            <div className="collab-workspace-bar">
              <CollabWorkspaceTabStrip
                routeTabId={descriptor?.id}
                acceptTab={acceptTab}
              />
            </div>
          ) : null}
          {activeTab === COLLAB_TAB.CONVERSATIONS ? (
            <ConversationsTab
              activeConversationId={routeConversationId}
              narrow={narrow}
              onSelect={openConversation}
              onCloseConversation={closeConversation}
            />
          ) : null}
          {activeTab === COLLAB_TAB.AVATARS ? (
            avatarWorkspaceMode ? (
              <div
                className={`collab-workspace-body${activeDockedAvatarTab ? '' : ' is-full-width'}`}
              >
                {activeDockedAvatarTab && avatarAgentId ? (
                  <main
                    className="collab-workspace-main"
                    onPointerDownCapture={() => workspace.focusWorkspace()}
                  >
                    <AvatarDetailTab
                      key={activeDockedAvatarTab.id}
                      agentId={avatarAgentId}
                      onClose={() => closeAvatarTab(activeDockedAvatarTab.id)}
                      onTitleChange={(title) =>
                        workspace.updateTab(activeDockedAvatarTab.id, {
                          title,
                        })
                      }
                    />
                  </main>
                ) : null}
                <WorkspaceRightWorkspaceSurface
                  className={`collab-workspace-right${activeDockedAvatarTab ? '' : ' is-full-width'}`}
                  aria-label={intl.formatMessage({
                    id: 'collab.workspace.details',
                  })}
                >
                  <AvatarWorkspaceSidePanel agentId={avatarAgentId} />
                </WorkspaceRightWorkspaceSurface>
              </div>
            ) : (
              <AvatarsTab
                onOpenConversation={openConversation}
                onOpenAvatar={openAvatar}
                initialAgentId={queryAgentId}
              />
            )
          ) : null}
          {activeTab === COLLAB_TAB.CONTACTS ? (
            <ContactsTab
              narrow={narrow}
              onOpenConversation={openConversation}
            />
          ) : null}
        </div>
      </div>
      <CollabWorkspaceFloatingLayer />
    </div>
  );
}

export default function CollabPage() {
  return (
    <CollabWorkspaceRoot>
      <CollabPageContent />
    </CollabWorkspaceRoot>
  );
}
