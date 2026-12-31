import type {
  WorkspaceFloatingWindow,
  WorkspaceTabDescriptor,
} from '@/features/workspace';
import { ROUTES } from '@/constants/routes';
import {
  COLLAB_WORKSPACE_TAB_KIND,
  buildCollabAvatarTab,
  buildCollabConversationTab,
  buildCollabTrainingTab,
  collabAgentIdFromTab,
  collabConversationIdFromTab,
  collabDetailTargetFromTab,
  collabDetailTargetFromWindow,
  collabFallbackRouteForTabKind,
  collabTabRoute,
  ensureCollabRouteTab,
  nextCollabRouteAfterRemoval,
  resolveCollabDetailTarget,
  resolveCollabRouteContext,
  resolveCollabRouteTab,
  type CollabRouteReconcileWorkspace,
} from '../collabWorkspaceAdapter';

function tab(overrides: Partial<WorkspaceTabDescriptor>): WorkspaceTabDescriptor {
  return {
    id: 'collab-conversation:11',
    kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
    title: 'Chat',
    payload: { conversationId: 11 },
    closable: true,
    detachable: true,
    ...overrides,
  };
}

function floating(
  overrides: Partial<WorkspaceFloatingWindow>,
): WorkspaceFloatingWindow {
  return {
    id: 'floating-collab-conversation:11',
    tabId: 'collab-conversation:11',
    kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
    title: 'Chat',
    payload: { conversationId: 11 },
    bounds: { x: 10, y: 10, width: 500, height: 400 },
    minimized: false,
    maximized: false,
    zIndex: 1200,
    ...overrides,
  };
}

function mockWorkspace(
  overrides: Partial<CollabRouteReconcileWorkspace> = {},
): CollabRouteReconcileWorkspace & {
  addTab: jest.Mock;
  activateTab: jest.Mock;
  updateTab: jest.Mock;
  focusWindow: jest.Mock;
} {
  return {
    tabs: [],
    floatingWindows: [],
    addTab: jest.fn(),
    activateTab: jest.fn(),
    updateTab: jest.fn(),
    focusWindow: jest.fn(),
    ...overrides,
  } as CollabRouteReconcileWorkspace & {
    addTab: jest.Mock;
    activateTab: jest.Mock;
    updateTab: jest.Mock;
    focusWindow: jest.Mock;
  };
}

describe('collab workspace adapter', () => {
  it('resolves route context for conversations, avatars and index', () => {
    expect(resolveCollabRouteContext('42', '')).toMatchObject({
      kind: 'conversation',
      conversationId: 42,
    });
    expect(resolveCollabRouteContext(undefined, '?tab=avatars&agentId=7')).toMatchObject({
      kind: 'avatar',
      agentId: 7,
      tab: 'avatars',
    });
    expect(resolveCollabRouteContext(undefined, '?tab=avatars')).toMatchObject({
      kind: 'index',
      tab: 'avatars',
    });
    expect(resolveCollabRouteContext(undefined, '')).toMatchObject({
      kind: 'index',
    });
    expect(resolveCollabRouteContext('bad', '?agentId=x')).toMatchObject({
      kind: 'index',
    });
  });

  it('builds tab descriptors with stable ids and payloads', () => {
    expect(buildCollabConversationTab(11)).toMatchObject({
      id: 'collab-conversation:11',
      kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
      title: '#11',
      payload: { conversationId: 11 },
      closable: true,
      detachable: true,
    });
    expect(buildCollabAvatarTab(5, 'Alice')).toMatchObject({
      id: 'collab-avatar:5',
      kind: COLLAB_WORKSPACE_TAB_KIND.AVATAR,
      title: 'Alice',
      payload: { agentId: 5 },
    });
    expect(buildCollabTrainingTab(5)).toMatchObject({
      id: 'collab-training:5',
      kind: COLLAB_WORKSPACE_TAB_KIND.TRAINING,
      title: '#5',
      payload: { agentId: 5 },
    });
  });

  it('resolves route tabs for conversation and avatar routes only', () => {
    expect(resolveCollabRouteTab('9', '')).toMatchObject({
      id: 'collab-conversation:9',
    });
    expect(resolveCollabRouteTab(undefined, '?tab=avatars&agentId=3')).toMatchObject({
      id: 'collab-avatar:3',
    });
    expect(resolveCollabRouteTab(undefined, '?tab=avatars')).toBeUndefined();
    expect(resolveCollabRouteTab(undefined, '')).toBeUndefined();
  });

  it('extracts ids and detail targets from tabs and windows', () => {
    expect(
      collabConversationIdFromTab({
        payload: { conversationId: '12' },
      }),
    ).toBe(12);
    expect(collabAgentIdFromTab({ payload: { agentId: 4 } })).toBe(4);
    expect(collabConversationIdFromTab({ payload: {} })).toBeUndefined();

    expect(collabDetailTargetFromTab(tab({}))).toEqual({
      kind: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
      tabId: 'collab-conversation:11',
      conversationId: 11,
    });
    expect(
      collabDetailTargetFromTab(
        tab({
          id: 'collab-avatar:5',
          kind: COLLAB_WORKSPACE_TAB_KIND.AVATAR,
          payload: { agentId: 5 },
        }),
      ),
    ).toEqual({
      kind: COLLAB_WORKSPACE_TAB_KIND.AVATAR,
      tabId: 'collab-avatar:5',
      agentId: 5,
    });
    expect(
      collabDetailTargetFromTab(
        tab({
          kind: COLLAB_WORKSPACE_TAB_KIND.TRAINING,
          payload: { agentId: 5 },
        }),
      )?.kind,
    ).toBe(COLLAB_WORKSPACE_TAB_KIND.TRAINING);
    expect(collabDetailTargetFromTab(tab({ payload: {} }))).toBeUndefined();
    expect(
      collabDetailTargetFromWindow(
        floating({
          tabId: 'collab-avatar:5',
          kind: COLLAB_WORKSPACE_TAB_KIND.AVATAR,
          payload: { agentId: 5 },
        }),
      ),
    ).toMatchObject({ kind: 'collab-avatar', agentId: 5 });
  });

  it('maps tabs to routes and fallback routes', () => {
    expect(collabTabRoute(buildCollabConversationTab(11))).toBe(
      ROUTES.COLLAB_DETAIL(11),
    );
    expect(collabTabRoute(buildCollabAvatarTab(5))).toBe(ROUTES.COLLAB_AVATAR(5));
    expect(collabTabRoute(buildCollabTrainingTab(5))).toBe(
      ROUTES.AVATAR_TRAINING(5),
    );
    expect(
      collabTabRoute(tab({ kind: 'unknown', payload: {} })),
    ).toBe(ROUTES.COLLAB);
    expect(collabFallbackRouteForTabKind('collab-avatar')).toBe(
      `${ROUTES.COLLAB}?tab=avatars`,
    );
    expect(collabFallbackRouteForTabKind('collab-training')).toBe(
      `${ROUTES.COLLAB}?tab=avatars`,
    );
    expect(collabFallbackRouteForTabKind('collab-conversation')).toBe(
      ROUTES.COLLAB,
    );
  });

  it('resolves target with kind filter and floating fallback', () => {
    const convTab = tab({});
    const avatarTab = tab({
      id: 'collab-avatar:5',
      kind: COLLAB_WORKSPACE_TAB_KIND.AVATAR,
      payload: { agentId: 5 },
    });
    const floatingConv = floating({
      id: 'floating-conv',
      tabId: 'collab-conversation:22',
      payload: { conversationId: 22 },
    });
    const floatingAvatar = floating({
      id: 'floating-avatar',
      tabId: 'collab-avatar:8',
      kind: COLLAB_WORKSPACE_TAB_KIND.AVATAR,
      payload: { agentId: 8 },
    });

    expect(
      resolveCollabDetailTarget({
        tabs: [convTab, avatarTab],
        activeTabId: convTab.id,
        floatingWindows: [],
        focusedSurface: 'workspace',
      })?.conversationId,
    ).toBe(11);

    expect(
      resolveCollabDetailTarget({
        tabs: [convTab, avatarTab],
        activeTabId: undefined,
        floatingWindows: [],
        focusedSurface: 'workspace',
        kindFilter: COLLAB_WORKSPACE_TAB_KIND.AVATAR,
      })?.agentId,
    ).toBe(5);

    expect(
      resolveCollabDetailTarget({
        tabs: [],
        activeTabId: undefined,
        floatingWindows: [floatingConv, floatingAvatar],
        focusedSurface: 'floating:floating-avatar',
        kindFilter: COLLAB_WORKSPACE_TAB_KIND.CONVERSATION,
      })?.conversationId,
    ).toBe(22);

    expect(
      resolveCollabDetailTarget({
        tabs: [],
        activeTabId: undefined,
        floatingWindows: [floatingAvatar],
        focusedSurface: 'workspace',
      })?.agentId,
    ).toBe(8);

    expect(
      resolveCollabDetailTarget({
        tabs: [],
        activeTabId: undefined,
        floatingWindows: [],
        focusedSurface: 'workspace',
        routeTarget: { kind: COLLAB_WORKSPACE_TAB_KIND.AVATAR, agentId: 3 },
      })?.agentId,
    ).toBe(3);
  });

  it('reconciles route tabs and selects next route after removal', () => {
    const descriptor = buildCollabConversationTab(11);
    const empty = mockWorkspace();
    expect(ensureCollabRouteTab(empty, descriptor)).toBe('added');
    expect(empty.addTab).toHaveBeenCalledWith(descriptor, true);

    const docked = mockWorkspace({ tabs: [descriptor] });
    expect(ensureCollabRouteTab(docked, descriptor)).toBe('docked');
    expect(docked.activateTab).toHaveBeenCalledWith('collab-conversation:11');

    const floatingWindow = floating({ tabId: descriptor.id });
    const floatingWorkspace = mockWorkspace({
      floatingWindows: [floatingWindow],
    });
    expect(ensureCollabRouteTab(floatingWorkspace, descriptor)).toBe('floating');
    expect(floatingWorkspace.focusWindow).toHaveBeenCalledWith(
      floatingWindow.id,
    );

    const avatarTab = buildCollabAvatarTab(5);
    expect(nextCollabRouteAfterRemoval([avatarTab], avatarTab.id)).toBe(
      ROUTES.COLLAB_AVATAR(5),
    );
    expect(nextCollabRouteAfterRemoval([], undefined, '/collab?tab=avatars')).toBe(
      '/collab?tab=avatars',
    );
  });
});
