import type {
  WorkspaceFloatingWindow,
  WorkspaceTabDescriptor,
} from '@/features/workspace';
import { ROUTES } from '@/constants/routes';
import {
  APPS_WORKSPACE_TAB_KIND,
  appDetailTabId,
  appSceneTabId,
  appsDetailTargetFromTab,
  appsDetailTargetFromWindow,
  appsTabAddress,
  appsTabPayloadPatch,
  appsTargetFromPayload,
  buildApplicationTab,
  buildAppSceneTab,
  ensureAppsRouteTab,
  nextAppsRouteAfterRemoval,
  parseAppsRouteContext,
  resolveAppsDetailTarget,
  resolveAppsPageRouteTab,
  resolveAppsSceneRouteTab,
  type AppsRouteReconcileWorkspace,
} from '../appsWorkspaceAdapter';

function tab(overrides: Partial<WorkspaceTabDescriptor>): WorkspaceTabDescriptor {
  return {
    id: 'application:demo',
    kind: APPS_WORKSPACE_TAB_KIND.APPLICATION,
    title: 'Demo',
    payload: { appKey: 'demo', appId: 7 },
    closable: true,
    detachable: true,
    ...overrides,
  };
}

function floating(
  overrides: Partial<WorkspaceFloatingWindow>,
): WorkspaceFloatingWindow {
  return {
    id: 'floating-application:demo',
    tabId: 'application:demo',
    kind: APPS_WORKSPACE_TAB_KIND.APPLICATION,
    title: 'Demo',
    payload: { appKey: 'demo', appId: 7 },
    bounds: { x: 10, y: 10, width: 500, height: 400 },
    minimized: false,
    maximized: false,
    zIndex: 1200,
    ...overrides,
  };
}

function mockWorkspace(
  overrides: Partial<AppsRouteReconcileWorkspace> = {},
): AppsRouteReconcileWorkspace & {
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
  } as AppsRouteReconcileWorkspace & {
    addTab: jest.Mock;
    activateTab: jest.Mock;
    updateTab: jest.Mock;
    focusWindow: jest.Mock;
  };
}

describe('apps workspace adapter', () => {
  it('parses app detail context from path or query', () => {
    expect(parseAppsRouteContext('demo', '?appId=12')).toEqual({
      appKey: 'demo',
      appId: 12,
      sceneKey: undefined,
      sceneId: undefined,
      projectId: undefined,
      requirementId: undefined,
      sessionId: undefined,
    });
    expect(parseAppsRouteContext(undefined, '?appKey=alpha&sceneId=3')).toEqual({
      appKey: 'alpha',
      appId: undefined,
      sceneKey: undefined,
      sceneId: 3,
      projectId: undefined,
      requirementId: undefined,
      sessionId: undefined,
    });
    expect(parseAppsRouteContext(undefined, '?projectId=5')).toMatchObject({
      appKey: 'system-projects',
      projectId: 5,
    });
    expect(parseAppsRouteContext(undefined, '')).toMatchObject({
      appKey: undefined,
      appId: undefined,
    });
  });

  it('builds stable tab descriptors for applications and scenes', () => {
    const appTab = buildApplicationTab({
      appKey: 'demo',
      appId: 7,
      projectId: 2,
      requirementId: 9,
    });
    expect(appTab).toMatchObject({
      id: appDetailTabId({ appKey: 'demo' }),
      kind: APPS_WORKSPACE_TAB_KIND.APPLICATION,
      title: 'demo',
      payload: {
        appKey: 'demo',
        appId: 7,
        projectId: 2,
        requirementId: 9,
      },
      closable: true,
      detachable: true,
    });
    expect(appDetailTabId({ appId: 7 })).toBe('application:id:7');

    const sceneTab = buildAppSceneTab({
      appKey: 'demo',
      sceneId: 4,
      sessionId: 88,
    });
    expect(sceneTab).toMatchObject({
      id: appSceneTabId('demo', 4),
      kind: APPS_WORKSPACE_TAB_KIND.SCENE,
      title: '#4',
      payload: { appKey: 'demo', sceneId: 4, sessionId: 88 },
    });
    expect(buildApplicationTab({})).toBeUndefined();
    expect(buildAppSceneTab({ appKey: 'demo' })).toBeUndefined();
  });

  it('resolves route tabs only for detail routes', () => {
    expect(resolveAppsPageRouteTab(undefined, '')).toBeUndefined();
    expect(resolveAppsPageRouteTab('demo', '?appId=3')).toMatchObject({
      id: 'application:demo',
      kind: APPS_WORKSPACE_TAB_KIND.APPLICATION,
    });
    expect(
      resolveAppsSceneRouteTab('demo', '4', '?sessionId=22'),
    ).toMatchObject({
      id: 'app-scene:demo:4',
      kind: 'app-scene',
      payload: { appKey: 'demo', sceneId: 4, sessionId: 22 },
    });
    expect(resolveAppsSceneRouteTab('demo', '', '')).toBeUndefined();
    expect(resolveAppsSceneRouteTab('', '4', '')).toBeUndefined();
  });

  it('produces route addresses for tabs', () => {
    expect(
      appsTabAddress(
        tab({ payload: { appKey: 'demo', projectId: 3, requirementId: 8 } }),
      ),
    ).toBe(`${ROUTES.APP_DETAIL('demo')}?projectId=3&requirementId=8`);
    expect(appsTabAddress(tab({ payload: { appId: 7 } }))).toBe(
      `${ROUTES.APPS}?appId=7`,
    );
    expect(
      appsTabAddress(
        tab({
          kind: APPS_WORKSPACE_TAB_KIND.SCENE,
          payload: { appKey: 'demo', sceneId: 4, sessionId: 88 },
        }),
      ),
    ).toBe(`${ROUTES.APP_SCENE_CHAT('demo', 4)}?sessionId=88`);
    expect(appsTabAddress(tab({ payload: {} }))).toBe(ROUTES.APPS);
  });

  it('parses payloads into detail targets', () => {
    expect(appsTargetFromPayload('unknown', {})).toBeUndefined();
    expect(
      appsTargetFromPayload(APPS_WORKSPACE_TAB_KIND.APPLICATION, {
        appKey: 'demo',
        appId: '7',
        sceneId: '4',
      }),
    ).toMatchObject({ appKey: 'demo', appId: 7, sceneId: 4 });
    expect(
      appsTargetFromPayload(APPS_WORKSPACE_TAB_KIND.SCENE, {
        appKey: 'demo',
        sceneId: 4,
      }),
    ).toMatchObject({ kind: APPS_WORKSPACE_TAB_KIND.SCENE, sceneId: 4 });
    expect(appsDetailTargetFromTab(tab({}))?.appKey).toBe('demo');
    expect(
      appsDetailTargetFromWindow(
        floating({ payload: { appKey: 'demo', sceneId: 4 } }),
      )?.appKey,
    ).toBe('demo');
  });

  it('resolves right panel target by active tab, focused window, route then last', () => {
    const appA = tab({ id: 'application:a', payload: { appKey: 'a' } });
    const appB = tab({ id: 'application:b', payload: { appKey: 'b' } });
    const floatingB = floating({
      id: 'floating-b',
      tabId: 'application:b',
      payload: { appKey: 'b' },
    });
    const minimizedC = floating({
      id: 'floating-c',
      tabId: 'application:c',
      payload: { appKey: 'c' },
      minimized: true,
    });
    const routeTarget = {
      kind: APPS_WORKSPACE_TAB_KIND.APPLICATION,
      appKey: 'route',
    } as const;

    expect(
      resolveAppsDetailTarget({
        tabs: [appA, appB],
        activeTabId: 'application:a',
        floatingWindows: [floatingB],
        focusedSurface: 'floating:floating-b',
        routeTarget,
      })?.appKey,
    ).toBe('a');

    expect(
      resolveAppsDetailTarget({
        tabs: [],
        activeTabId: undefined,
        floatingWindows: [floatingB],
        focusedSurface: 'floating:floating-b',
        routeTarget,
      })?.appKey,
    ).toBe('b');

    expect(
      resolveAppsDetailTarget({
        tabs: [],
        activeTabId: undefined,
        floatingWindows: [minimizedC],
        focusedSurface: 'floating:floating-c',
        routeTarget,
      })?.appKey,
    ).toBe('route');

    expect(
      resolveAppsDetailTarget({
        tabs: [],
        activeTabId: undefined,
        floatingWindows: [],
        focusedSurface: 'workspace',
        routeTarget: undefined,
        lastTarget: appsDetailTargetFromTab(appA),
      })?.appKey,
    ).toBe('a');
  });

  it('reconciles route tabs: adds, activates docked and focuses floating', () => {
    const descriptor = tab({ id: 'application:demo', payload: { appKey: 'demo' } });

    const empty = mockWorkspace();
    expect(ensureAppsRouteTab(empty, descriptor)).toBe('added');
    expect(empty.addTab).toHaveBeenCalledWith(descriptor, true);
    expect(empty.activateTab).not.toHaveBeenCalled();

    const docked = mockWorkspace({
      tabs: [descriptor],
    });
    expect(ensureAppsRouteTab(docked, descriptor)).toBe('docked');
    expect(docked.addTab).not.toHaveBeenCalled();
    expect(docked.activateTab).toHaveBeenCalledWith('application:demo');

    const floatingWindow = floating({
      id: 'floating-application:demo',
      tabId: 'application:demo',
      payload: { appKey: 'demo' },
    });
    const floatingWorkspace = mockWorkspace({
      floatingWindows: [floatingWindow],
    });
    expect(ensureAppsRouteTab(floatingWorkspace, descriptor)).toBe('floating');
    expect(floatingWorkspace.focusWindow).toHaveBeenCalledWith(
      'floating-application:demo',
    );
    expect(floatingWorkspace.updateTab).toHaveBeenCalledWith(
      'application:demo',
      { payload: descriptor.payload },
    );
    expect(floatingWorkspace.addTab).not.toHaveBeenCalled();
    expect(floatingWorkspace.activateTab).not.toHaveBeenCalled();
  });

  it('updates tab payload and picks next route after removal', () => {
    const source = tab({ payload: { appKey: 'demo', sceneId: 4 } });
    expect(appsTabPayloadPatch(source, { sessionId: 99 })).toEqual({
      appKey: 'demo',
      sceneId: 4,
      sessionId: 99,
    });
    const next = tab({
      id: 'application:next',
      payload: { appKey: 'next' },
    });
    expect(nextAppsRouteAfterRemoval([next], next.id)).toBe(
      ROUTES.APP_DETAIL('next'),
    );
    expect(nextAppsRouteAfterRemoval([], undefined)).toBe(ROUTES.APPS);
  });
});
