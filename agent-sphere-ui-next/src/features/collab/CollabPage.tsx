import {
  ContactsOutlined,
  MessageOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { history, useIntl, useLocation, useParams } from '@umijs/max';
import { useEffect, useMemo, useState } from 'react';
import { ROUTES } from '@/constants/routes';
import { useWorkspace } from '@/features/workspace';
import { parsePositiveInt } from '@/utils/number';
import {
  CollabWorkspaceFloatingLayer,
  CollabWorkspaceRoot,
  CollabWorkspaceTabStrip,
  useCollabRouteTab,
} from './CollabWorkspace';
import {
  COLLAB_WORKSPACE_TAB_KIND,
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

const AVATAR_WORKSPACE_KINDS = new Set<string>([
  COLLAB_WORKSPACE_TAB_KIND.AVATAR,
  COLLAB_WORKSPACE_TAB_KIND.TRAINING,
]);
const isAvatarWorkspaceKind = (kind: string) =>
  AVATAR_WORKSPACE_KINDS.has(kind);

function CollabPageContent() {
  const intl = useIntl();
  const params = useParams<{ conversationId?: string }>();
  const location = useLocation();
  const workspace = useWorkspace();
  const { tabs, floatingWindows, closeTab, closeWindow } = workspace;
  const routeConversationId = normalizeConversationId(params.conversationId);
  const resolvedDescriptor = useMemo(
    () => resolveCollabRouteTab(params.conversationId, location.search),
    [params.conversationId, location.search],
  );
  const descriptor =
    resolvedDescriptor?.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION
      ? resolvedDescriptor
      : undefined;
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

  const hasLegacyAvatarWorkspace =
    tabs.some((tab) => isAvatarWorkspaceKind(tab.kind)) ||
    floatingWindows.some((window) => isAvatarWorkspaceKind(window.kind));

  useEffect(() => {
    if (!hasLegacyAvatarWorkspace) return;
    for (const tab of tabs) {
      if (isAvatarWorkspaceKind(tab.kind)) closeTab(tab.id);
    }
    for (const window of floatingWindows) {
      if (isAvatarWorkspaceKind(window.kind)) closeWindow(window.id);
    }
  }, [closeTab, closeWindow, floatingWindows, hasLegacyAvatarWorkspace, tabs]);

  const acceptTab = (tab: { kind: string }) =>
    activeTab === COLLAB_TAB.CONVERSATIONS &&
    tab.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION;
  const sectionHasTabs =
    tabs.some(acceptTab) || floatingWindows.some((window) => acceptTab(window));
  const showStrip = activeTab === COLLAB_TAB.CONVERSATIONS && sectionHasTabs;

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
            <AvatarsTab
              onOpenConversation={openConversation}
              initialAgentId={queryAgentId}
            />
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
