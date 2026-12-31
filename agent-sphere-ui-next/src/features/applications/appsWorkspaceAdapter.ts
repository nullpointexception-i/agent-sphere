import { ROUTES } from '@/constants/routes';
import { SYSTEM_PROJECTS_APP_KEY } from '@/constants/status';
import type {
  WorkspaceFloatingWindow,
  WorkspaceFocus,
  WorkspaceTabDescriptor,
} from '@/features/workspace';
import { parsePositiveInt } from './model';

export const APPS_WORKSPACE_NAMESPACE = 'apps';

export const APPS_WORKSPACE_TAB_KIND = {
  APPLICATION: 'application',
  SCENE: 'app-scene',
} as const;

export interface AppsRouteContext {
  appKey?: string;
  appId?: number;
  sceneKey?: string;
  sceneId?: number;
  projectId?: number;
  requirementId?: number;
  sessionId?: number;
}

export interface AppsDetailTarget extends AppsRouteContext {
  kind: typeof APPS_WORKSPACE_TAB_KIND.APPLICATION | typeof APPS_WORKSPACE_TAB_KIND.SCENE;
  tabId?: string;
}

function queryValue(search: string | undefined, key: string): string {
  try {
    return new URLSearchParams(search || '').get(key)?.trim() || '';
  } catch {
    return '';
  }
}

export function parseAppsRouteContext(
  appKeyParam: string | undefined,
  search: string | undefined,
): AppsRouteContext {
  const queryAppKey = queryValue(search, 'appKey');
  const projectId = parsePositiveInt(queryValue(search, 'projectId'));
  const requirementId = parsePositiveInt(queryValue(search, 'requirementId'));
  const appKey =
    appKeyParam?.trim() ||
    queryAppKey ||
    (projectId || requirementId ? SYSTEM_PROJECTS_APP_KEY : undefined);
  const appId = parsePositiveInt(queryValue(search, 'appId'));
  const sceneKey = queryValue(search, 'sceneKey') || undefined;
  const sceneId = parsePositiveInt(queryValue(search, 'sceneId'));
  const sessionId = parsePositiveInt(queryValue(search, 'sessionId'));
  return {
    appKey: appKey || undefined,
    appId,
    sceneKey,
    sceneId,
    projectId,
    requirementId,
    sessionId,
  };
}

export function hasAppsDetailContext(context: AppsRouteContext): boolean {
  return Boolean(context.appKey || context.appId);
}

export function appDetailTabId(context: {
  appKey?: string;
  appId?: number;
}): string | undefined {
  if (context.appKey) return `application:${context.appKey}`;
  if (context.appId) return `application:id:${context.appId}`;
  return undefined;
}

export function appSceneTabId(appKey: string, sceneId: number): string {
  return `app-scene:${appKey}:${sceneId}`;
}

export function buildApplicationTab(
  context: AppsRouteContext,
  title?: string,
): WorkspaceTabDescriptor | undefined {
  const id = appDetailTabId(context);
  if (!id) return undefined;
  return {
    id,
    kind: APPS_WORKSPACE_TAB_KIND.APPLICATION,
    title: title?.trim() || context.appKey || `#${context.appId}`,
    payload: {
      appKey: context.appKey,
      appId: context.appId,
      sceneKey: context.sceneKey,
      sceneId: context.sceneId,
      projectId: context.projectId,
      requirementId: context.requirementId,
    },
    closable: true,
    detachable: true,
  };
}

export function buildAppSceneTab(
  context: Pick<AppsRouteContext, 'appKey' | 'sceneId' | 'sessionId'>,
  title?: string,
): WorkspaceTabDescriptor | undefined {
  const appKey = context.appKey?.trim();
  if (!appKey || !context.sceneId) return undefined;
  return {
    id: appSceneTabId(appKey, context.sceneId),
    kind: APPS_WORKSPACE_TAB_KIND.SCENE,
    title: title?.trim() || `#${context.sceneId}`,
    payload: {
      appKey,
      sceneId: context.sceneId,
      sessionId: context.sessionId,
    },
    closable: true,
    detachable: true,
  };
}

export function resolveAppsPageRouteTab(
  appKeyParam: string | undefined,
  search: string | undefined,
): WorkspaceTabDescriptor | undefined {
  const context = parseAppsRouteContext(appKeyParam, search);
  if (!hasAppsDetailContext(context)) return undefined;
  return buildApplicationTab(context);
}

export function resolveAppsSceneRouteTab(
  appKeyParam: string | undefined,
  sceneIdParam: string | undefined,
  search: string | undefined,
): WorkspaceTabDescriptor | undefined {
  const appKey = appKeyParam?.trim();
  const sceneId = parsePositiveInt(sceneIdParam);
  if (!appKey || !sceneId) return undefined;
  return buildAppSceneTab({
    appKey,
    sceneId,
    sessionId: parsePositiveInt(queryValue(search, 'sessionId')),
  });
}

function stringPayload(
  payload: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = payload[key];
  if (typeof value === 'string' && value.trim()) return value.trim();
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

export function appsTargetFromPayload(
  kind: string,
  payload: Record<string, unknown>,
  tabId?: string,
): AppsDetailTarget | undefined {
  if (kind === APPS_WORKSPACE_TAB_KIND.APPLICATION) {
    const appKey = stringPayload(payload, 'appKey');
    const appId = numberPayload(payload, 'appId');
    if (!appKey && !appId) return undefined;
    return {
      kind: APPS_WORKSPACE_TAB_KIND.APPLICATION,
      tabId,
      appKey,
      appId,
      sceneKey: stringPayload(payload, 'sceneKey'),
      sceneId: numberPayload(payload, 'sceneId'),
      projectId: numberPayload(payload, 'projectId'),
      requirementId: numberPayload(payload, 'requirementId'),
    };
  }
  if (kind === APPS_WORKSPACE_TAB_KIND.SCENE) {
    const appKey = stringPayload(payload, 'appKey');
    const sceneId = numberPayload(payload, 'sceneId');
    if (!appKey || !sceneId) return undefined;
    return {
      kind: APPS_WORKSPACE_TAB_KIND.SCENE,
      tabId,
      appKey,
      sceneId,
      sessionId: numberPayload(payload, 'sessionId'),
    };
  }
  return undefined;
}

export function appsDetailTargetFromTab(
  tab: Pick<WorkspaceTabDescriptor, 'id' | 'kind' | 'payload'>,
): AppsDetailTarget | undefined {
  return appsTargetFromPayload(tab.kind, tab.payload ?? {}, tab.id);
}

export function appsDetailTargetFromWindow(
  window: Pick<WorkspaceFloatingWindow, 'tabId' | 'kind' | 'payload'>,
): AppsDetailTarget | undefined {
  return appsTargetFromPayload(window.kind, window.payload ?? {}, window.tabId);
}

export function resolveAppsDetailTarget(options: {
  tabs: WorkspaceTabDescriptor[];
  activeTabId?: string;
  floatingWindows: WorkspaceFloatingWindow[];
  focusedSurface: WorkspaceFocus;
  routeTarget?: AppsDetailTarget;
  lastTarget?: AppsDetailTarget;
}): AppsDetailTarget | undefined {
  const activeDocked = options.tabs.find(
    (tab) => tab.id === options.activeTabId,
  );
  const fromDocked = activeDocked
    ? appsDetailTargetFromTab(activeDocked)
    : undefined;
  if (fromDocked) return fromDocked;
  if (options.focusedSurface.startsWith('floating:')) {
    const focusedId = options.focusedSurface.slice('floating:'.length);
    const focusedWindow = options.floatingWindows.find(
      (window) => window.id === focusedId && !window.minimized,
    );
    const fromWindow = focusedWindow
      ? appsDetailTargetFromWindow(focusedWindow)
      : undefined;
    if (fromWindow) return fromWindow;
  }
  if (options.routeTarget) return options.routeTarget;
  return options.lastTarget;
}

export function appsTabAddress(tab: WorkspaceTabDescriptor): string {
  const payload = tab.payload ?? {};
  if (tab.kind === APPS_WORKSPACE_TAB_KIND.SCENE) {
    const appKey = stringPayload(payload, 'appKey');
    const sceneId = numberPayload(payload, 'sceneId');
    if (!appKey || !sceneId) return ROUTES.APPS;
    const sessionId = numberPayload(payload, 'sessionId');
    const base = ROUTES.APP_SCENE_CHAT(appKey, sceneId);
    return sessionId ? `${base}?sessionId=${sessionId}` : base;
  }
  const appKey = stringPayload(payload, 'appKey');
  const appId = numberPayload(payload, 'appId');
  if (appKey) {
    const search = new URLSearchParams();
    const projectId = numberPayload(payload, 'projectId');
    const requirementId = numberPayload(payload, 'requirementId');
    if (projectId) search.set('projectId', String(projectId));
    if (requirementId) search.set('requirementId', String(requirementId));
    const query = search.toString();
    return `${ROUTES.APP_DETAIL(appKey)}${query ? `?${query}` : ''}`;
  }
  if (appId) return `${ROUTES.APPS}?appId=${appId}`;
  return ROUTES.APPS;
}

export function nextAppsRouteAfterRemoval(
  tabs: WorkspaceTabDescriptor[],
  activeTabId?: string,
): string {
  const next = tabs.find((tab) => tab.id === activeTabId) ?? tabs[tabs.length - 1];
  return next ? appsTabAddress(next) : ROUTES.APPS;
}

export interface AppsRouteReconcileWorkspace {
  tabs: WorkspaceTabDescriptor[];
  floatingWindows: WorkspaceFloatingWindow[];
  addTab: (tab: WorkspaceTabDescriptor, activate?: boolean) => void;
  activateTab: (tabId?: string) => void;
  updateTab: (
    tabId: string,
    patch: Partial<Pick<WorkspaceTabDescriptor, 'title' | 'payload'>>,
  ) => void;
  focusWindow: (windowId: string) => void;
}

/**
 * Ensures the tab described by the current route exists and becomes active.
 * - Floating tab: only refreshes window metadata and focuses the window.
 * - Docked tab: refreshes metadata and activates it.
 * - Missing tab: adds and activates it.
 */
export function ensureAppsRouteTab(
  workspace: AppsRouteReconcileWorkspace,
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

export function appsTabPayloadPatch(
  tab: WorkspaceTabDescriptor,
  patch: Partial<AppsRouteContext>,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...(tab.payload ?? {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (value !== undefined) next[key] = value;
  }
  return next;
}
