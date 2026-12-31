import { ROUTES } from '@/constants/routes';
import type {
  WorkspaceFloatingWindow,
  WorkspaceFocus,
  WorkspaceTabDescriptor,
} from '@/features/workspace';
import { parsePositiveInt } from '@/utils/number';
import { COLLAB_TAB } from './constants';

export const COLLAB_WORKSPACE_NAMESPACE = 'collab';

export const COLLAB_WORKSPACE_TAB_KIND = {
  CONVERSATION: 'collab-conversation',
  AVATAR: 'collab-avatar',
  TRAINING: 'collab-training',
} as const;

export type CollabWorkspaceTabKind =
  (typeof COLLAB_WORKSPACE_TAB_KIND)[keyof typeof COLLAB_WORKSPACE_TAB_KIND];

export interface CollabRouteContext {
  kind: 'index' | 'conversation' | 'avatar' | 'training';
  conversationId?: number;
  agentId?: number;
  tab?: string;
}

export interface CollabDetailTarget {
  kind: CollabWorkspaceTabKind;
  tabId?: string;
  conversationId?: number;
  agentId?: number;
}

export function collabConversationTabId(conversationId: number): string {
  return `collab-conversation:${conversationId}`;
}

export function collabAvatarTabId(agentId: number): string {
  return `collab-avatar:${agentId}`;
}

export function collabTrainingTabId(agentId: number): string {
  return `collab-training:${agentId}`;
}

export function buildCollabConversationTab(
  conversationId: number,
  title?: string,
): WorkspaceTabDescriptor {
  return {
    id: collabConversationTabId(conversationId),
    kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
    title: title?.trim() || `#${conversationId}`,
    payload: { conversationId },
    closable: true,
    detachable: true,
  };
}

export function buildCollabAvatarTab(
  agentId: number,
  title?: string,
): WorkspaceTabDescriptor {
  return {
    id: collabAvatarTabId(agentId),
    kind: COLLAB_WORKSPACE_TAB_KIND.AVATAR,
    title: title?.trim() || `#${agentId}`,
    payload: { agentId },
    closable: true,
    detachable: true,
  };
}

export function buildCollabTrainingTab(
  agentId: number,
  title?: string,
): WorkspaceTabDescriptor {
  return {
    id: collabTrainingTabId(agentId),
    kind: COLLAB_WORKSPACE_TAB_KIND.TRAINING,
    title: title?.trim() || `#${agentId}`,
    payload: { agentId },
    closable: true,
    detachable: true,
  };
}

export function resolveCollabRouteContext(
  conversationIdParam: string | undefined,
  search: string | undefined,
): CollabRouteContext {
  const conversationId = parsePositiveInt(conversationIdParam);
  if (conversationId) {
    return { kind: 'conversation', conversationId, tab: COLLAB_TAB.CONVERSATIONS };
  }
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search || '');
  } catch {
    params = new URLSearchParams();
  }
  const tab = params.get('tab')?.trim() || undefined;
  const agentId = parsePositiveInt(params.get('agentId'));
  if (agentId) {
    return { kind: 'avatar', agentId, tab: tab ?? COLLAB_TAB.AVATARS };
  }
  return { kind: 'index', tab };
}

export function resolveCollabRouteTab(
  conversationIdParam: string | undefined,
  search: string | undefined,
): WorkspaceTabDescriptor | undefined {
  const context = resolveCollabRouteContext(conversationIdParam, search);
  if (context.kind === 'conversation' && context.conversationId) {
    return buildCollabConversationTab(context.conversationId);
  }
  if (context.kind === 'avatar' && context.agentId) {
    return buildCollabAvatarTab(context.agentId);
  }
  return undefined;
}

function numberPayload(
  payload: Record<string, unknown>,
  key: string,
): number | undefined {
  const value = payload[key];
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') return parsePositiveInt(value);
  return undefined;
}

export function collabConversationIdFromTab(
  tab: Pick<WorkspaceTabDescriptor, 'payload'>,
): number | undefined {
  return numberPayload(tab.payload ?? {}, 'conversationId');
}

export function collabAgentIdFromTab(
  tab: Pick<WorkspaceTabDescriptor, 'payload'>,
): number | undefined {
  return numberPayload(tab.payload ?? {}, 'agentId');
}

export function collabDetailTargetFromTab(
  tab: Pick<WorkspaceTabDescriptor, 'id' | 'kind' | 'payload'>,
): CollabDetailTarget | undefined {
  const payload = tab.payload ?? {};
  if (tab.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION) {
    const conversationId = numberPayload(payload, 'conversationId');
    if (!conversationId) return undefined;
    return {
      kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
      tabId: tab.id,
      conversationId,
    };
  }
  if (
    tab.kind === COLLAB_WORKSPACE_TAB_KIND.AVATAR ||
    tab.kind === COLLAB_WORKSPACE_TAB_KIND.TRAINING
  ) {
    const agentId = numberPayload(payload, 'agentId');
    if (!agentId) return undefined;
    return {
      kind:
        tab.kind === COLLAB_WORKSPACE_TAB_KIND.TRAINING
          ? COLLAB_WORKSPACE_TAB_KIND.TRAINING
          : COLLAB_WORKSPACE_TAB_KIND.AVATAR,
      tabId: tab.id,
      agentId,
    };
  }
  return undefined;
}

export function collabDetailTargetFromWindow(
  window: Pick<WorkspaceFloatingWindow, 'tabId' | 'kind' | 'payload'>,
): CollabDetailTarget | undefined {
  return collabDetailTargetFromTab({
    id: window.tabId,
    kind: window.kind,
    payload: window.payload,
  });
}

export function collabTabRoute(tab: WorkspaceTabDescriptor): string {
  if (tab.kind === COLLAB_WORKSPACE_TAB_KIND.CONVERSATION) {
    const conversationId = collabConversationIdFromTab(tab);
    return conversationId ? ROUTES.COLLAB_DETAIL(conversationId) : ROUTES.COLLAB;
  }
  if (tab.kind === COLLAB_WORKSPACE_TAB_KIND.AVATAR) {
    const agentId = collabAgentIdFromTab(tab);
    return agentId ? ROUTES.COLLAB_AVATAR(agentId) : ROUTES.COLLAB;
  }
  if (tab.kind === COLLAB_WORKSPACE_TAB_KIND.TRAINING) {
    const agentId = collabAgentIdFromTab(tab);
    return agentId
      ? ROUTES.AVATAR_TRAINING(agentId)
      : `${ROUTES.COLLAB}?tab=${COLLAB_TAB.AVATARS}`;
  }
  return ROUTES.COLLAB;
}

export function collabFallbackRouteForTabKind(kind: string): string {
  if (
    kind === COLLAB_WORKSPACE_TAB_KIND.AVATAR ||
    kind === COLLAB_WORKSPACE_TAB_KIND.TRAINING
  ) {
    return `${ROUTES.COLLAB}?tab=${COLLAB_TAB.AVATARS}`;
  }
  return ROUTES.COLLAB;
}

export function resolveCollabDetailTarget(options: {
  tabs: WorkspaceTabDescriptor[];
  activeTabId?: string;
  floatingWindows: WorkspaceFloatingWindow[];
  focusedSurface: WorkspaceFocus;
  routeTarget?: CollabDetailTarget;
  kindFilter?: CollabWorkspaceTabKind;
  lastTarget?: CollabDetailTarget;
}): CollabDetailTarget | undefined {
  const matchesKind = (kind: string) =>
    !options.kindFilter || kind === options.kindFilter;
  const activeDocked = options.tabs.find(
    (tab) => tab.id === options.activeTabId && matchesKind(tab.kind),
  );
  if (activeDocked) {
    const target = collabDetailTargetFromTab(activeDocked);
    if (target) return target;
  }
  const fallbackDocked = options.tabs
    .filter((tab) => matchesKind(tab.kind))
    .slice(-1)[0];
  if (fallbackDocked) {
    const target = collabDetailTargetFromTab(fallbackDocked);
    if (target) return target;
  }
  if (options.focusedSurface.startsWith('floating:')) {
    const focusedId = options.focusedSurface.slice('floating:'.length);
    const focusedWindow = options.floatingWindows.find(
      (window) =>
        window.id === focusedId &&
        !window.minimized &&
        matchesKind(window.kind),
    );
    const target = focusedWindow
      ? collabDetailTargetFromWindow(focusedWindow)
      : undefined;
    if (target) return target;
  }
  const floating = options.floatingWindows
    .filter((window) => !window.minimized && matchesKind(window.kind))
    .slice(-1)[0];
  if (floating) {
    const target = collabDetailTargetFromWindow(floating);
    if (target) return target;
  }
  if (options.routeTarget && matchesKind(options.routeTarget.kind)) {
    return options.routeTarget;
  }
  return options.lastTarget;
}

export function nextCollabRouteAfterRemoval(
  tabs: WorkspaceTabDescriptor[],
  activeTabId?: string,
  fallbackRoute: string = ROUTES.COLLAB,
): string {
  const next =
    tabs.find((tab) => tab.id === activeTabId) ?? tabs[tabs.length - 1];
  if (!next) return fallbackRoute;
  return collabTabRoute(next);
}

export interface CollabRouteReconcileWorkspace {
  tabs: WorkspaceTabDescriptor[];
  floatingWindows: WorkspaceFloatingWindow[];
  addTab: (tab: WorkspaceTabDescriptor, activate?: boolean) => void;
  activateTab: (tabId?: string) => void;
  focusWindow: (windowId: string) => void;
  updateTab: (
    tabId: string,
    patch: Partial<Pick<WorkspaceTabDescriptor, 'title' | 'payload'>>,
  ) => void;
}

export function ensureCollabRouteTab(
  workspace: CollabRouteReconcileWorkspace,
  descriptor: WorkspaceTabDescriptor,
): 'floating' | 'docked' | 'added' {
  const floating = workspace.floatingWindows.find(
    (window) => window.tabId === descriptor.id,
  );
  if (floating) {
    if (floating.kind !== descriptor.kind) {
      workspace.addTab(descriptor);
    } else if (floating.payload !== descriptor.payload) {
      workspace.updateTab(descriptor.id, { payload: descriptor.payload });
    }
    workspace.focusWindow(floating.id);
    return 'floating';
  }
  const docked = workspace.tabs.find((tab) => tab.id === descriptor.id);
  if (docked) {
    if (docked.kind !== descriptor.kind) {
      workspace.addTab(descriptor);
    } else if (docked.payload !== descriptor.payload) {
      workspace.updateTab(descriptor.id, { payload: descriptor.payload });
    }
    workspace.activateTab(descriptor.id);
    return 'docked';
  }
  workspace.addTab(descriptor, true);
  return 'added';
}
