import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useIntl } from '@umijs/max';
import { App as AntApp } from 'antd';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PAGINATION } from '@/constants/pagination';
import { useAuth } from '@/contexts/AuthContext';
import {
  WorkspaceRightWorkspaceSurface,
  useWorkspace,
} from '@/features/workspace';
import { useTenantId } from '@/hooks/useTenantId';
import { imApi } from '@/services/agentSphere/im';
import { toErrorMessage } from '@/services/http';
import { ConversationDetailPane } from '../ConversationDetailPane';
import {
  COLLAB_WORKSPACE_TAB_KIND,
  collabConversationIdFromTab,
  resolveCollabDetailTarget,
} from '../collabWorkspaceAdapter';
import {
  COLLAB_CONVERSATION_ACTION,
  COLLAB_QUERY_KEYS,
  type CollabConversationAction,
  IM_CONVERSATION_TYPE,
} from '../constants';
import {
  conversationTitle,
  type ImConversationPage,
  type ImConversationSummary,
  mergeConversationPages,
} from '../model';
import { ConversationDetailPanel } from './ConversationDetailPanel';
import { ConversationListPane } from './ConversationListPane';
import { GroupCreateModal, type GroupCreateValues } from './GroupCreateModal';

interface ConversationsTabProps {
  activeConversationId?: number;
  narrow?: boolean;
  onSelect: (id: number) => void;
  onCloseConversation: () => void;
}

export function ConversationsTab({
  activeConversationId,
  narrow = false,
  onSelect,
  onCloseConversation,
}: ConversationsTabProps) {
  const intl = useIntl();
  const { message, modal } = AntApp.useApp();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const tenantId = useTenantId();
  const workspace = useWorkspace();

  const [selectedId, setSelectedId] = useState<number | undefined>(
    activeConversationId,
  );
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const refreshConversationsRef = useRef<() => void>(() => {});

  const conversationsQuery = useInfiniteQuery({
    queryKey: COLLAB_QUERY_KEYS.conversations(tenantId),
    queryFn: ({ pageParam }) =>
      imApi.conversations({
        limit: PAGINATION.IM_CONVERSATION_LIMIT,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) =>
      lastPage?.hasMore && lastPage?.nextCursor
        ? lastPage.nextCursor
        : undefined,
  });

  const conversations = useMemo(
    () =>
      mergeConversationPages(
        conversationsQuery.data?.pages as ImConversationPage[] | undefined,
      ),
    [conversationsQuery.data],
  );

  const refreshConversations = useCallback(() => {
    const queryKey = COLLAB_QUERY_KEYS.conversations(tenantId);
    const cached = queryClient.getQueryData<{ pages: ImConversationPage[] }>(
      queryKey,
    );
    if ((cached?.pages?.length ?? 0) > 1) {
      void queryClient.resetQueries({ queryKey });
    } else {
      void queryClient.invalidateQueries({ queryKey });
    }
  }, [queryClient, tenantId]);
  refreshConversationsRef.current = refreshConversations;

  useEffect(() => {
    if (activeConversationId !== undefined) setSelectedId(activeConversationId);
  }, [activeConversationId]);

  const conversationTabs = workspace.tabs.filter(
    (tab) => tab.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
  );
  const conversationWindows = workspace.floatingWindows.filter(
    (window) => window.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
  );
  const workspaceMode =
    activeConversationId !== undefined ||
    conversationTabs.length > 0 ||
    conversationWindows.length > 0;

  useEffect(() => {
    if (
      !workspaceMode &&
      selectedId === undefined &&
      conversations[0]?.id !== undefined
    ) {
      setSelectedId(conversations[0].id);
    }
  }, [workspaceMode, selectedId, conversations]);

  const legacyActiveId =
    activeConversationId ?? selectedId ?? conversations[0]?.id;
  const activeConversationTab =
    workspace.tabs.find(
      (tab) =>
        tab.id === workspace.activeTabId &&
        tab.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
    ) ?? conversationTabs[conversationTabs.length - 1];
  const activeTabConversationId = activeConversationTab
    ? collabConversationIdFromTab(activeConversationTab)
    : undefined;
  const detailTarget = resolveCollabDetailTarget({
    tabs: workspace.tabs,
    activeTabId: workspace.activeTabId,
    floatingWindows: workspace.floatingWindows,
    focusedSurface: workspace.focusedSurface,
    routeTarget:
      activeConversationId !== undefined
        ? {
            kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
            conversationId: activeConversationId,
          }
        : undefined,
    kindFilter: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
  });
  const detailConversationId = workspaceMode
    ? (detailTarget?.conversationId ?? activeConversationId)
    : legacyActiveId;

  const createGroup = async (values: GroupCreateValues) => {
    setCreatingGroup(true);
    try {
      const created = await imApi.createConversation({
        type: IM_CONVERSATION_TYPE.GROUP,
        title: values.title,
        participantUserIds: values.participantUserIds,
      });
      setGroupModalOpen(false);
      refreshConversationsRef.current();
      if (created?.id) {
        const nextId = Number(created.id);
        setSelectedId(nextId);
        onSelect(nextId);
      }
      message.success(intl.formatMessage({ id: 'collab.groupCreated' }));
    } catch (error) {
      message.error(
        toErrorMessage(
          error,
          intl.formatMessage({ id: 'collab.createGroupFailed' }),
        ),
      );
    } finally {
      setCreatingGroup(false);
    }
  };

  const selectConversation = (id: number) => {
    setSelectedId(id);
    onSelect(id);
  };

  const closeDetail = () => {
    setSelectedId(undefined);
    onCloseConversation();
  };

  const closeConversationWorkspaceEntries = (conversationId: number) => {
    const tabsToClose = workspace.tabs.filter(
      (tab) =>
        tab.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION &&
        collabConversationIdFromTab(tab) === conversationId,
    );
    const windowsToClose = workspace.floatingWindows.filter(
      (window) =>
        window.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION &&
        Number(window.payload?.conversationId) === conversationId,
    );
    for (const tab of tabsToClose) workspace.closeTab(tab.id);
    for (const window of windowsToClose) workspace.closeWindow(window.id);
  };

  const handleConversationAction = (
    conversation: ImConversationSummary,
    action: CollabConversationAction,
  ) => {
    if (
      action === COLLAB_CONVERSATION_ACTION.PIN ||
      action === COLLAB_CONVERSATION_ACTION.UNPIN
    ) {
      const pinned = action === COLLAB_CONVERSATION_ACTION.PIN;
      void (async () => {
        try {
          await imApi.updateSetting(conversation.id, { pinned });
          refreshConversationsRef.current();
          void queryClient.invalidateQueries({
            queryKey: COLLAB_QUERY_KEYS.conversationDetail(
              tenantId,
              conversation.id,
            ),
          });
        } catch (error) {
          message.error(
            toErrorMessage(
              error,
              intl.formatMessage({ id: 'collab.actionFailed' }),
            ),
          );
        }
      })();
      return;
    }

    if (action === COLLAB_CONVERSATION_ACTION.CLEAR_HISTORY) {
      modal.confirm({
        title: intl.formatMessage({ id: 'collab.clearHistoryTitle' }),
        content: intl.formatMessage({ id: 'collab.clearHistoryContent' }),
        okText: intl.formatMessage({ id: 'collab.clearHistory' }),
        cancelText: intl.formatMessage({ id: 'common.cancel' }),
        onOk: async () => {
          try {
            await imApi.clearHistory(conversation.id);
            await queryClient.invalidateQueries({
              queryKey: COLLAB_QUERY_KEYS.messages(tenantId, conversation.id),
            });
            void queryClient.invalidateQueries({
              queryKey: COLLAB_QUERY_KEYS.conversationDetail(
                tenantId,
                conversation.id,
              ),
            });
            refreshConversationsRef.current();
            message.success(intl.formatMessage({ id: 'collab.cleared' }));
          } catch (error) {
            message.error(
              toErrorMessage(
                error,
                intl.formatMessage({ id: 'collab.clearFailed' }),
              ),
            );
          }
        },
      });
      return;
    }

    if (action === COLLAB_CONVERSATION_ACTION.HIDE) {
      const name =
        conversationTitle(conversation) ||
        intl.formatMessage(
          { id: 'collab.untitledConversation' },
          { id: conversation.id },
        );
      modal.confirm({
        title: intl.formatMessage({ id: 'collab.hideTitle' }, { name }),
        content: intl.formatMessage({ id: 'collab.hideContent' }),
        okText: intl.formatMessage({ id: 'collab.hideConversation' }),
        cancelText: intl.formatMessage({ id: 'common.cancel' }),
        onOk: async () => {
          try {
            await imApi.hideConversation(conversation.id);
            const remaining = conversations.filter(
              (item) => item.id !== conversation.id,
            );
            const nextId = remaining[0]?.id;
            const wasActive =
              conversation.id === (legacyActiveId ?? detailConversationId);
            closeConversationWorkspaceEntries(conversation.id);
            refreshConversationsRef.current();
            queryClient.removeQueries({
              queryKey: COLLAB_QUERY_KEYS.messages(tenantId, conversation.id),
            });
            queryClient.removeQueries({
              queryKey: COLLAB_QUERY_KEYS.conversationDetail(
                tenantId,
                conversation.id,
              ),
            });
            if (wasActive) {
              setSelectedId(nextId);
              if (nextId !== undefined) onSelect(nextId);
              else onCloseConversation();
            }
            message.success(intl.formatMessage({ id: 'collab.hidden' }));
          } catch (error) {
            message.error(
              toErrorMessage(
                error,
                intl.formatMessage({ id: 'collab.hideFailed' }),
              ),
            );
          }
        },
      });
    }
  };

  const showList = !narrow || activeConversationId === undefined;
  const listPane = showList ? (
    <ConversationListPane
      conversations={conversations}
      activeId={workspaceMode ? activeTabConversationId : legacyActiveId}
      keyword={searchKeyword}
      currentUserAvatar={user?.avatar}
      loading={conversationsQuery.isLoading}
      error={conversationsQuery.isError}
      hasNextPage={Boolean(conversationsQuery.hasNextPage)}
      fetchingNextPage={conversationsQuery.isFetchingNextPage}
      onKeywordChange={setSearchKeyword}
      onRetry={() => void conversationsQuery.refetch()}
      onLoadMore={() => void conversationsQuery.fetchNextPage()}
      onSelect={selectConversation}
      onCreateGroup={() => setGroupModalOpen(true)}
      onConversationAction={handleConversationAction}
    />
  ) : null;

  return (
    <>
      {workspaceMode ? (
        <div
          className={`collab-chat collab-chat-workspace ${narrow ? 'is-narrow' : ''}`.trim()}
        >
          {listPane}
          <div className="collab-chat-workspace-panel">
            <div
              className={`collab-chat-workspace-body${activeConversationTab ? '' : ' is-full-width'}`}
            >
              {activeConversationTab && activeTabConversationId ? (
                <main className="collab-chat-workspace-main">
                  <ConversationDetailPane
                    key={activeConversationTab.id}
                    conversationId={activeTabConversationId}
                    narrow={narrow}
                    onBack={narrow ? closeDetail : undefined}
                    onCreateGroup={() => setGroupModalOpen(true)}
                    onTitleChange={(title) =>
                      workspace.updateTab(activeConversationTab.id, { title })
                    }
                  />
                </main>
              ) : null}
              {!narrow || !activeConversationTab ? (
                <WorkspaceRightWorkspaceSurface
                  className={`collab-workspace-right${activeConversationTab ? '' : ' is-full-width'}`}
                  aria-label={intl.formatMessage({
                    id: 'collab.workspace.details',
                  })}
                >
                  <ConversationDetailPanel
                    conversationId={detailConversationId}
                  />
                </WorkspaceRightWorkspaceSurface>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <div
          className={`collab-chat ${narrow ? 'is-narrow' : ''} ${
            narrow && activeConversationId !== undefined ? 'is-detail' : ''
          }`.trim()}
        >
          {listPane}
          {!narrow || activeConversationId !== undefined ? (
            <ConversationDetailPane
              conversationId={legacyActiveId}
              narrow={narrow}
              onBack={narrow ? closeDetail : undefined}
              onCreateGroup={() => setGroupModalOpen(true)}
            />
          ) : null}
        </div>
      )}
      <GroupCreateModal
        open={groupModalOpen}
        creating={creatingGroup}
        excludeUserId={user?.id}
        onCancel={() => setGroupModalOpen(false)}
        onCreate={createGroup}
      />
    </>
  );
}
