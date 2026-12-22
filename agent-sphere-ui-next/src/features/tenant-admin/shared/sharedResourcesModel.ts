import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { ROUTES } from '@/constants/routes';
import { HUB_KIND, type HubKind, RESOURCE_SCOPE } from '@/constants/status';
import {
  INSTANCE_ROLE,
  INSTANCE_ROLE_FALLBACK_LABEL_KEY,
  INSTANCE_ROLE_LABEL_KEYS,
} from '@/features/instances/constants';
import { buildPersonalInstancePayload } from '@/features/instances/model';
import {
  DEFAULT_SHARED_RESOURCE_TAB,
  HUB_KIND_MANAGE_PERMISSIONS,
  LEGACY_TENANT_ADMIN_SECTION,
  SHARED_RESOURCE_TAB,
  SHARED_RESOURCE_TAB_OPTIONS,
  type SharedResourceTab,
  TENANT_ADMIN_QUERY_PARAMS,
  TENANT_ADMIN_SECTION,
  type TenantAdminSection,
} from '../tenantAdmin.constants';

export interface SharedResourceOrgContext {
  tenantId?: number;
  tenantName?: string;
  pathNames?: string[];
  isLoading?: boolean;
  isPlatform?: boolean;
  isEnterprise?: boolean;
  isOrganization?: boolean;
}

export interface SharedInstancePermissions {
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  canBindModel: boolean;
  canBindCapabilities: boolean;
  canUnbindCapabilities: boolean;
}

export interface TenantAdminRouteQuery {
  section?: TenantAdminSection;
  tab?: SharedResourceTab;
}

const TENANT_ADMIN_SECTION_VALUES = Object.values(TENANT_ADMIN_SECTION);

export function isTenantAdminSection(
  value: unknown,
): value is TenantAdminSection {
  return (
    typeof value === 'string' &&
    (TENANT_ADMIN_SECTION_VALUES as string[]).includes(value)
  );
}

export function isSharedResourceTab(
  value: unknown,
): value is SharedResourceTab {
  return (
    typeof value === 'string' &&
    (SHARED_RESOURCE_TAB_OPTIONS as readonly string[]).includes(value)
  );
}

export function parseTenantAdminQuery(search: string): TenantAdminRouteQuery {
  const params = new URLSearchParams(
    search.startsWith('?') ? search.slice(1) : search,
  );
  const rawSection =
    params.get(TENANT_ADMIN_QUERY_PARAMS.SECTION)?.trim() ?? '';
  const rawTab = params.get(TENANT_ADMIN_QUERY_PARAMS.TAB)?.trim() ?? '';
  const tab = isSharedResourceTab(rawTab) ? rawTab : undefined;

  if (rawSection === LEGACY_TENANT_ADMIN_SECTION.CAPABILITIES) {
    return {
      section: TENANT_ADMIN_SECTION.SHARED_RESOURCES,
      tab: tab ?? SHARED_RESOURCE_TAB.CAPABILITIES,
    };
  }
  if (rawSection === LEGACY_TENANT_ADMIN_SECTION.COMPLETIONS) {
    return {
      section: TENANT_ADMIN_SECTION.SHARED_RESOURCES,
      tab: tab ?? SHARED_RESOURCE_TAB.COMPLETIONS,
    };
  }
  if (isTenantAdminSection(rawSection)) {
    return { section: rawSection, tab };
  }
  if (tab) {
    return { section: TENANT_ADMIN_SECTION.SHARED_RESOURCES, tab };
  }
  return {};
}

export function buildTenantAdminPath(
  section: TenantAdminSection,
  tab?: SharedResourceTab,
): string {
  const params = new URLSearchParams();
  params.set(TENANT_ADMIN_QUERY_PARAMS.SECTION, section);
  if (section === TENANT_ADMIN_SECTION.SHARED_RESOURCES) {
    params.set(
      TENANT_ADMIN_QUERY_PARAMS.TAB,
      tab && isSharedResourceTab(tab) ? tab : DEFAULT_SHARED_RESOURCE_TAB,
    );
  }
  return `${ROUTES.TENANT_ADMIN}?${params.toString()}`;
}

export function buildSharedResourcesPath(tab?: SharedResourceTab): string {
  return buildTenantAdminPath(
    TENANT_ADMIN_SECTION.SHARED_RESOURCES,
    tab ?? DEFAULT_SHARED_RESOURCE_TAB,
  );
}

/** Enterprise shared resources are inherited read-only in organization contexts. */
export function isSharedResourceReadOnly(
  context: Pick<SharedResourceOrgContext, 'isOrganization'>,
): boolean {
  return Boolean(context.isOrganization);
}

export function isSharedResourceContext(
  context: Pick<SharedResourceOrgContext, 'isEnterprise' | 'isOrganization'>,
): boolean {
  return Boolean(context.isEnterprise || context.isOrganization);
}

export function canViewSharedModels(
  permissions: string[] | undefined,
  context: Pick<
    SharedResourceOrgContext,
    'isEnterprise' | 'isOrganization' | 'isLoading'
  >,
): boolean {
  if (context.isLoading) return false;
  if (context.isOrganization) {
    return hasPermission(permissions, PERMISSIONS.MODEL_PROVIDER_READ);
  }
  if (context.isEnterprise) {
    return hasPermission(permissions, PERMISSIONS.MODEL_PROVIDER_TENANT);
  }
  return false;
}

export function canViewSharedInstances(
  permissions: string[] | undefined,
  context: Pick<
    SharedResourceOrgContext,
    'isEnterprise' | 'isOrganization' | 'isLoading'
  >,
): boolean {
  if (context.isLoading) return false;
  if (context.isOrganization) {
    return hasPermission(permissions, PERMISSIONS.INSTANCE_READ);
  }
  if (context.isEnterprise) {
    return hasPermission(permissions, PERMISSIONS.INSTANCE_TENANT);
  }
  return false;
}

export function canViewSharedCapabilities(
  permissions: string[] | undefined,
): boolean {
  return (
    hasPermission(permissions, PERMISSIONS.CAPABILITY_MCP_READ) ||
    hasPermission(permissions, PERMISSIONS.CAPABILITY_SKILL_READ) ||
    hasPermission(permissions, PERMISSIONS.CAPABILITY_CLI_READ)
  );
}

export function canViewSharedCompletions(
  permissions: string[] | undefined,
): boolean {
  return hasPermission(permissions, PERMISSIONS.ADMIN_COMPLETIONS_READ);
}

export function resolveSharedResourceTabs(
  permissions: string[] | undefined,
  context: Pick<
    SharedResourceOrgContext,
    'isEnterprise' | 'isOrganization' | 'isLoading'
  >,
): SharedResourceTab[] {
  if (context.isLoading) return [];
  if (!isSharedResourceContext(context)) return [];
  const tabs: SharedResourceTab[] = [];
  if (canViewSharedModels(permissions, context)) {
    tabs.push(SHARED_RESOURCE_TAB.MODELS);
  }
  if (canViewSharedInstances(permissions, context)) {
    tabs.push(SHARED_RESOURCE_TAB.INSTANCES);
  }
  if (canViewSharedCapabilities(permissions)) {
    tabs.push(SHARED_RESOURCE_TAB.CAPABILITIES);
  }
  if (canViewSharedCompletions(permissions)) {
    tabs.push(SHARED_RESOURCE_TAB.COMPLETIONS);
  }
  return tabs;
}

export function canAccessSharedResources(
  permissions: string[] | undefined,
  context: Pick<
    SharedResourceOrgContext,
    'isEnterprise' | 'isOrganization' | 'isLoading'
  >,
): boolean {
  return resolveSharedResourceTabs(permissions, context).length > 0;
}

export function resolveSharedInstancePermissions(
  permissions: string[] | undefined,
  context: Pick<SharedResourceOrgContext, 'isEnterprise' | 'isOrganization'>,
): SharedInstancePermissions {
  const canWrite =
    Boolean(context.isEnterprise) &&
    !isSharedResourceReadOnly(context) &&
    hasPermission(permissions, PERMISSIONS.INSTANCE_TENANT);
  return {
    canCreate:
      canWrite && hasPermission(permissions, PERMISSIONS.INSTANCE_CREATE),
    canUpdate:
      canWrite && hasPermission(permissions, PERMISSIONS.INSTANCE_UPDATE),
    canDelete:
      canWrite && hasPermission(permissions, PERMISSIONS.INSTANCE_DELETE),
    canBindModel:
      canWrite && hasPermission(permissions, PERMISSIONS.INSTANCE_BIND_MODEL),
    canBindCapabilities:
      canWrite &&
      hasPermission(permissions, PERMISSIONS.INSTANCE_CAPABILITY_BIND),
    canUnbindCapabilities:
      canWrite &&
      hasPermission(permissions, PERMISSIONS.INSTANCE_CAPABILITY_UNBIND),
  };
}

export function normalizeHubScope(scope?: string | null): string {
  return String(scope ?? '')
    .trim()
    .toUpperCase();
}

export function canManageHubKind(
  permissions: string[] | undefined,
  context: Pick<SharedResourceOrgContext, 'isEnterprise' | 'isOrganization'>,
  kind: HubKind,
): boolean {
  if (
    !context.isEnterprise ||
    isSharedResourceReadOnly(context) ||
    kind === HUB_KIND.CLI
  ) {
    return false;
  }
  const permission = HUB_KIND_MANAGE_PERMISSIONS[kind];
  if (!permission) return false;
  return hasPermission(permissions, permission);
}

export function canTakedownHubEntry(
  permissions: string[] | undefined,
  context: Pick<SharedResourceOrgContext, 'isEnterprise' | 'isOrganization'>,
  kind: HubKind,
  scopeKind?: string | null,
): boolean {
  return (
    normalizeHubScope(scopeKind) === RESOURCE_SCOPE.ENTERPRISE &&
    canManageHubKind(permissions, context, kind)
  );
}

export function canWithdrawCliHubEntry(
  permissions: string[] | undefined,
  context: Pick<SharedResourceOrgContext, 'isEnterprise' | 'isOrganization'>,
  entry: {
    mine?: boolean | null;
    sourceCliId?: number | null;
    scopeKind?: string | null;
  },
): boolean {
  return (
    Boolean(context.isEnterprise) &&
    !isSharedResourceReadOnly(context) &&
    Boolean(entry.mine) &&
    entry.sourceCliId != null &&
    normalizeHubScope(entry.scopeKind) === RESOURCE_SCOPE.ENTERPRISE &&
    hasPermission(permissions, PERMISSIONS.CAPABILITY_CLI_PUBLISH)
  );
}

export const SHARED_INSTANCE_ROLES = [
  INSTANCE_ROLE.CHAT,
  INSTANCE_ROLE.GROUP_ROUTER,
  INSTANCE_ROLE.PROJECT_ROUTER,
] as const;

export const SHARED_INSTANCE_BUILTIN_ROLES = [
  INSTANCE_ROLE.GROUP_ROUTER,
  INSTANCE_ROLE.PROJECT_ROUTER,
] as const;

export function isBuiltinSharedInstanceRole(role?: string | null): boolean {
  const normalized = String(role || '').toUpperCase();
  return (SHARED_INSTANCE_BUILTIN_ROLES as readonly string[]).includes(
    normalized,
  );
}

export function normalizeSharedInstanceRole(role?: string | null): string {
  const normalized = String(role || INSTANCE_ROLE.CHAT).toUpperCase();
  return (SHARED_INSTANCE_ROLES as readonly string[]).includes(normalized)
    ? normalized
    : INSTANCE_ROLE.CHAT;
}

export function sharedInstanceRoleLabelKey(role?: string | null): string {
  const normalized = String(role || INSTANCE_ROLE.CHAT).toUpperCase();
  return (
    INSTANCE_ROLE_LABEL_KEYS[normalized] || INSTANCE_ROLE_FALLBACK_LABEL_KEY
  );
}

export function buildSharedInstancePayload(
  values: Record<string, any>,
): Record<string, unknown> {
  return {
    ...buildPersonalInstancePayload(values),
    instanceRole: normalizeSharedInstanceRole(values.instanceRole),
  };
}

export function isInheritedEnterpriseScope(
  scope: string | null | undefined,
  context: Pick<SharedResourceOrgContext, 'isOrganization'>,
): boolean {
  return (
    isSharedResourceReadOnly(context) &&
    normalizeHubScope(scope) === RESOURCE_SCOPE.ENTERPRISE
  );
}
