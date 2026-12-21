import { hasPermission, PERMISSIONS } from '@/constants/permissions';
import { PAGINATION } from '@/constants/pagination';
import { HUB_KIND, type HubKind } from '@/constants/status';
import type { SystemConfigItem } from './types';
import {
  PLATFORM_HUB_SCOPE_KIND,
  PLATFORM_PAGE_SIZE,
  PLATFORM_TEMPLATE_CONFIG_KEY,
} from './constants';

export const PLATFORM_HUB_KIND_OPTIONS: HubKind[] = [
  HUB_KIND.MCP,
  HUB_KIND.SKILL,
  HUB_KIND.CLI,
];

export const PLATFORM_HUB_KIND_LABEL_KEYS: Record<HubKind, string> = {
  [HUB_KIND.MCP]: 'hub.kind.MCP',
  [HUB_KIND.SKILL]: 'hub.kind.SKILL',
  [HUB_KIND.CLI]: 'hub.kind.CLI',
};

export const PLATFORM_HUB_KIND_EMPTY_KEYS: Record<HubKind, string> = {
  [HUB_KIND.MCP]: 'platformAdmin.hubs.empty.MCP',
  [HUB_KIND.SKILL]: 'platformAdmin.hubs.empty.SKILL',
  [HUB_KIND.CLI]: 'platformAdmin.hubs.empty.CLI',
};

export const PLATFORM_HUB_KIND_READ_PERMISSIONS: Record<
  HubKind,
  (typeof PERMISSIONS)[keyof typeof PERMISSIONS]
> = {
  [HUB_KIND.MCP]: PERMISSIONS.CAPABILITY_MCP_READ,
  [HUB_KIND.SKILL]: PERMISSIONS.CAPABILITY_SKILL_READ,
  [HUB_KIND.CLI]: PERMISSIONS.CAPABILITY_CLI_READ,
};

export const PLATFORM_HUB_KIND_TAKEDOWN_PERMISSIONS: Partial<
  Record<HubKind, (typeof PERMISSIONS)[keyof typeof PERMISSIONS]>
> = {
  [HUB_KIND.MCP]: PERMISSIONS.CAPABILITY_MCP_DELETE,
  [HUB_KIND.SKILL]: PERMISSIONS.CAPABILITY_SKILL_DELETE,
};

export function canViewPlatformHubKind(
  kind: HubKind,
  permissions: string[] | undefined,
): boolean {
  return hasPermission(
    permissions,
    PLATFORM_HUB_KIND_READ_PERMISSIONS[kind],
  );
}

export function resolveAllowedPlatformHubKinds(
  permissions: string[] | undefined,
): HubKind[] {
  return PLATFORM_HUB_KIND_OPTIONS.filter((kind) =>
    canViewPlatformHubKind(kind, permissions),
  );
}

export function canTakedownPlatformHub(
  kind: HubKind,
  permissions: string[] | undefined,
): boolean {
  const required = PLATFORM_HUB_KIND_TAKEDOWN_PERMISSIONS[kind];
  return Boolean(required && hasPermission(permissions, required));
}

export interface PlatformHubQueryParams {
  page: number;
  size: number;
  keyword?: string;
  scopeKind: string;
}

export function buildPlatformHubQuery(
  page: number,
  keyword: string,
): PlatformHubQueryParams {
  const trimmed = keyword.trim();
  return {
    page,
    size: PLATFORM_PAGE_SIZE,
    keyword: trimmed || undefined,
    scopeKind: PLATFORM_HUB_SCOPE_KIND,
  };
}

export function isPlatformTenantContext(
  orgContext?: { isPlatform?: boolean } | null,
): boolean {
  return orgContext?.isPlatform === true;
}

export function canReadSystemApps(
  permissions: string[] | undefined,
  orgContext?: { isPlatform?: boolean } | null,
): boolean {
  return (
    isPlatformTenantContext(orgContext) &&
    hasPermission(permissions, PERMISSIONS.APPLICATION_READ)
  );
}

export function canManageSystemApps(
  permissions: string[] | undefined,
  orgContext?: { isPlatform?: boolean } | null,
): boolean {
  return (
    isPlatformTenantContext(orgContext) &&
    hasPermission(permissions, PERMISSIONS.APPLICATION_TENANT_MANAGE)
  );
}

export function canCreateSystemApp(
  permissions: string[] | undefined,
  orgContext?: { isPlatform?: boolean } | null,
): boolean {
  return (
    canManageSystemApps(permissions, orgContext) &&
    hasPermission(permissions, PERMISSIONS.APPLICATION_CREATE)
  );
}

export function canManageSystemAppMembers(
  permissions: string[] | undefined,
  orgContext?: { isPlatform?: boolean } | null,
): boolean {
  return (
    isPlatformTenantContext(orgContext) &&
    hasPermission(permissions, PERMISSIONS.APPLICATION_MEMBER_MANAGE)
  );
}

export const SYSTEM_APP_PAGE_SIZE = PAGINATION.COMPACT_PAGE_SIZE;

export function findPlatformTemplateConfig(
  configs: SystemConfigItem[] | undefined,
): SystemConfigItem | undefined {
  return (configs ?? []).find(
    (item) => item.configKey === PLATFORM_TEMPLATE_CONFIG_KEY,
  );
}

export function isPlatformTemplateKey(key?: string | null): boolean {
  return key === PLATFORM_TEMPLATE_CONFIG_KEY;
}
