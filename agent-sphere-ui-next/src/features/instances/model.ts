import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import { COMPLETION_PROTOCOL } from '@/constants/status';
import {
  BINDING_TYPE_LABEL_KEYS,
  BINDING_TYPE_UNKNOWN_LABEL_KEY,
  INSTANCE_PURPOSE,
  INSTANCE_ROLE,
  INSTANCE_ROLE_FALLBACK_LABEL_KEY,
  INSTANCE_ROLE_LABEL_KEYS,
  INSTANCE_USAGE_KIND,
  PERSONAL_INSTANCE_ROLE,
  PERSONAL_INSTANCE_SCOPE,
  TENANT_ADMIN_QUERY_PARAMS,
  TENANT_ADMIN_SHARED_RESOURCES,
} from './constants';

export type TranslateMessage = (
  id: string,
  values?: Record<string, string>,
) => string;

export function buildPersonalInstancePayload(
  values: Record<string, any>,
): Record<string, unknown> {
  return {
    name: values.name?.trim(),
    description: values.description || undefined,
    systemPrompt: values.systemPrompt || undefined,
    customInstructions: values.customInstructions || undefined,
    businessType: values.businessType?.trim() || undefined,
    maxLoopCount: values.maxLoopCount ?? 0,
    completionProtocol:
      values.completionProtocol || COMPLETION_PROTOCOL.STRICT_FINISH,
    instanceRole: PERSONAL_INSTANCE_ROLE,
    activeInputMode: values.activeInputMode || '',
    allowConsoleSession:
      values.allowConsoleSession === undefined
        ? true
        : Boolean(values.allowConsoleSession),
    allowWidgetSession: Boolean(values.allowWidgetSession),
    config: values.config || undefined,
  };
}

export function resolveInstancePurpose(instance: any): string {
  return isTaskBoundInstance(instance)
    ? INSTANCE_PURPOSE.TASK
    : INSTANCE_PURPOSE.ASSISTANT;
}

export function isSceneInstance(instance: any): boolean {
  const usageKind = String(instance?.usageKind || '').toUpperCase();
  const businessType = String(instance?.businessType || '').toUpperCase();
  return (
    usageKind === INSTANCE_USAGE_KIND.SCENE ||
    businessType === 'APPLICATION' ||
    instance?.managedApplicationId != null ||
    instance?.managedSceneId != null
  );
}

export function isTaskBoundInstance(instance: any): boolean {
  return (
    String(instance?.instanceRole || '').toUpperCase() === INSTANCE_ROLE.CHAT &&
    !isSceneInstance(instance) &&
    String(instance?.businessType || '').trim().length > 0
  );
}

export function canConsoleChat(instance: any): boolean {
  return (
    String(instance?.instanceRole || INSTANCE_ROLE.CHAT).toUpperCase() ===
      INSTANCE_ROLE.CHAT &&
    !isSceneInstance(instance) &&
    instance?.allowConsoleSession !== false
  );
}

/** Front-end double insurance: scene-managed instances never appear in generic lists. */
export function filterAssistantInstances(rows: unknown): any[] {
  const list = Array.isArray(rows) ? rows : [];
  return list.filter((item: any) => Boolean(item) && !isSceneInstance(item));
}

export function filterPersonalChatInstances(
  rows: unknown,
  username?: string | null,
): any[] {
  const list = Array.isArray(rows) ? rows : [];
  return list.filter((item: any) => {
    if (!item) return false;
    if (isSceneInstance(item)) return false;
    if (!canConsoleChat(item)) return false;
    const scope = String(
      item.ownerScope || PERSONAL_INSTANCE_SCOPE,
    ).toUpperCase();
    if (scope !== PERSONAL_INSTANCE_SCOPE) return false;
    const role = String(
      item.instanceRole || PERSONAL_INSTANCE_ROLE,
    ).toUpperCase();
    if (role !== PERSONAL_INSTANCE_ROLE) return false;
    if (
      username &&
      item.createdBy &&
      String(item.createdBy) !== String(username)
    ) {
      return false;
    }
    return true;
  });
}

export function buildPersonalInstanceSubtitles(
  instances: unknown,
  routes: unknown,
  translate: TranslateMessage,
): Record<number, string> {
  const routeById = new Map<number, any>();
  for (const route of Array.isArray(routes) ? routes : []) {
    if (route?.id != null) routeById.set(Number(route.id), route);
  }
  const map: Record<number, string> = {};
  for (const instance of Array.isArray(instances) ? instances : []) {
    if (instance?.id == null) continue;
    const route =
      instance.modelRouteId != null
        ? routeById.get(Number(instance.modelRouteId))
        : undefined;
    const model = route?.modelName || translate('chat.noModelConfigured');
    map[Number(instance.id)] = translate('chat.instanceSubtitle', {
      scope: translate('instances.scope.USER'),
      model,
    });
  }
  return map;
}

export function buildTenantAdminSharedResourcesPath(tab: string): string {
  const query = new URLSearchParams();
  query.set(
    TENANT_ADMIN_QUERY_PARAMS.SECTION,
    TENANT_ADMIN_SHARED_RESOURCES.SECTION,
  );
  query.set(TENANT_ADMIN_QUERY_PARAMS.TAB, tab);
  return `${ROUTES.TENANT_ADMIN}?${query.toString()}`;
}

export function sharedInstancesAdminPath(): string {
  return buildTenantAdminSharedResourcesPath(
    TENANT_ADMIN_SHARED_RESOURCES.TAB.INSTANCES,
  );
}

export function canManageSharedResources(
  permissions: string[] | undefined,
  context: { isEnterprise?: boolean },
): boolean {
  return (
    Boolean(context.isEnterprise) &&
    hasPermission(permissions, PERMISSIONS.INSTANCE_TENANT)
  );
}

export function canViewSharedInstances(
  permissions: string[] | undefined,
  context: { isEnterprise?: boolean; isOrganization?: boolean },
): boolean {
  if (context.isEnterprise) {
    return hasPermission(permissions, PERMISSIONS.INSTANCE_TENANT);
  }
  if (context.isOrganization) {
    return hasPermission(permissions, PERMISSIONS.INSTANCE_READ);
  }
  return false;
}

export function resolveSharedEnterpriseName(context: {
  pathNames?: string[];
  tenantName?: string;
}): string {
  const names = context.pathNames || [];
  if (names.length > 1) return names[1];
  return context.tenantName || '';
}

export function instanceRoleLabelKey(role?: string | null): string {
  const normalized = String(role || INSTANCE_ROLE.CHAT).toUpperCase();
  return (
    INSTANCE_ROLE_LABEL_KEYS[normalized] || INSTANCE_ROLE_FALLBACK_LABEL_KEY
  );
}

export function bindingOptionKey(type: string, value: string): string {
  return `${type}:${value}`;
}

export function bindingMatchesKeyword(
  keyword: string,
  values: unknown[],
): boolean {
  const query = keyword.trim().toLowerCase();
  if (!query) return true;
  return values.some((value) =>
    String(value ?? '')
      .toLowerCase()
      .includes(query),
  );
}

export function bindingTypeLabelKey(type?: string | null): string {
  const normalized = String(type || '');
  return BINDING_TYPE_LABEL_KEYS[normalized] || BINDING_TYPE_UNKNOWN_LABEL_KEY;
}

export function resolveRouteById(
  routes: unknown,
  routeId?: number | null,
): any | undefined {
  if (routeId == null) return undefined;
  const list = Array.isArray(routes) ? routes : [];
  return list.find((route: any) => Number(route?.id) === Number(routeId));
}
