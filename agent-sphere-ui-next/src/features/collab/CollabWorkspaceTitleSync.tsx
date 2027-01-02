import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { useWorkspace } from '@/features/workspace';
import { useTenantId } from '@/hooks/useTenantId';
import { imApi } from '@/services/agentSphere/im';
import {
  COLLAB_WORKSPACE_TAB_KIND,
  collabConversationIdFromTab,
} from './collabWorkspaceAdapter';
import { COLLAB_QUERY_KEYS } from './constants';
import { conversationTitle, type ImConversationSummary } from './model';

export interface PendingConversationTabTitle {
  tabId: string;
  conversationId: number;
  title: string;
}

function needsConversationTitle(
  title: string,
  conversationId: number,
): boolean {
  const trimmed = title.trim();
  return (
    !trimmed ||
    trimmed === `#${conversationId}` ||
    trimmed === String(conversationId)
  );
}

export function pendingConversationTabTitles(
  tabs: Array<{
    id: string;
    kind: string;
    title: string;
    payload?: Record<string, unknown>;
  }>,
  floatingWindows: Array<{
    tabId: string;
    kind: string;
    title: string;
    payload?: Record<string, unknown>;
  }>,
): PendingConversationTabTitle[] {
  const pending: PendingConversationTabTitle[] = [];
  const seen = new Set<string>();
  const collect = (entry: {
    tabId: string;
    kind: string;
    title: string;
    payload?: Record<string, unknown>;
  }) => {
    if (entry.kind !== COLLAB_WORKSPACE_TAB_KIND.CONVERSATION) return;
    if (seen.has(entry.tabId)) return;
    const conversationId = collabConversationIdFromTab({
      payload: entry.payload ?? {},
    });
    if (!conversationId) return;
    if (!needsConversationTitle(entry.title, conversationId)) return;
    seen.add(entry.tabId);
    pending.push({
      tabId: entry.tabId,
      conversationId,
      title: entry.title,
    });
  };
  for (const tab of tabs) {
    collect({
      tabId: tab.id,
      kind: tab.kind,
      title: tab.title,
      payload: tab.payload,
    });
  }
  for (const window of floatingWindows) {
    collect({
      tabId: window.tabId,
      kind: window.kind,
      title: window.title,
      payload: window.payload,
    });
  }
  return pending;
}

function ConversationTabTitleSync({
  tabId,
  conversationId,
  title,
}: PendingConversationTabTitle) {
  const tenantId = useTenantId();
  const workspace = useWorkspace();
  const { updateTab } = workspace;
  const query = useQuery({
    queryKey: COLLAB_QUERY_KEYS.conversationDetail(tenantId, conversationId),
    queryFn: async () =>
      (await imApi.conversation(conversationId)) as
        | ImConversationSummary
        | undefined,
    enabled: Boolean(conversationId),
  });
  const resolvedTitle = conversationTitle(query.data);

  useEffect(() => {
    if (!resolvedTitle || resolvedTitle === title) return;
    updateTab(tabId, { title: resolvedTitle });
  }, [resolvedTitle, tabId, title, updateTab]);

  return null;
}

/**
 * Resolves conversation tab titles in the background so restored or
 * inactive tabs never stay stuck on their `#id` placeholder, and so switching
 * between top-level sections does not require clicking a tab to refresh it.
 */
export function CollabWorkspaceTitleSync() {
  const workspace = useWorkspace();
  const pending = useMemo(
    () =>
      pendingConversationTabTitles(workspace.tabs, workspace.floatingWindows),
    [workspace.tabs, workspace.floatingWindows],
  );
  if (pending.length === 0) return null;
  return (
    <>
      {pending.map((entry) => (
        <ConversationTabTitleSync
          key={`${entry.tabId}:${entry.conversationId}:${entry.title}`}
          {...entry}
        />
      ))}
    </>
  );
}
