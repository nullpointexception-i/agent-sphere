import {
  hasPermission,
  PERMISSIONS,
  type PermissionCode,
} from '@/constants/permissions';
import {
  APPLICATION_ENTRY_MODE,
  APPLICATION_STATUS,
  APPLICATION_TYPE,
  HUB_KIND,
  TENANT_STATUS,
} from '@/constants/status';
import { tenantQueryKey } from '@/utils/queryKeys';

export const TENANT_ADMIN_SECTION = {
  OVERVIEW: 'overview',
  ORGANIZATIONS: 'organizations',
  MEMBERS: 'members',
  ROLES: 'roles',
  SHARED_RESOURCES: 'sharedResources',
  IDENTITY_PROVIDERS: 'identityProviders',
  APPS: 'apps',
  AUDIT: 'audit',
} as const;

export type TenantAdminSection =
  (typeof TENANT_ADMIN_SECTION)[keyof typeof TENANT_ADMIN_SECTION];

/** Legacy standalone sections folded into Shared resources and kept for redirecting old links. */
export const LEGACY_TENANT_ADMIN_SECTION = {
  CAPABILITIES: 'capabilities',
  COMPLETIONS: 'completions',
} as const;

export const SHARED_RESOURCE_TAB = {
  MODELS: 'models',
  INSTANCES: 'instances',
  CAPABILITIES: 'capabilities',
  COMPLETIONS: 'completions',
} as const;

export type SharedResourceTab =
  (typeof SHARED_RESOURCE_TAB)[keyof typeof SHARED_RESOURCE_TAB];

export const SHARED_RESOURCE_TAB_OPTIONS: readonly SharedResourceTab[] = [
  SHARED_RESOURCE_TAB.MODELS,
  SHARED_RESOURCE_TAB.INSTANCES,
  SHARED_RESOURCE_TAB.CAPABILITIES,
  SHARED_RESOURCE_TAB.COMPLETIONS,
];

export const DEFAULT_SHARED_RESOURCE_TAB: SharedResourceTab =
  SHARED_RESOURCE_TAB.MODELS;

export const SHARED_RESOURCE_TAB_LABEL_KEYS: Record<
  SharedResourceTab,
  string
> = {
  [SHARED_RESOURCE_TAB.MODELS]: 'tenantAdmin.shared.tab.models',
  [SHARED_RESOURCE_TAB.INSTANCES]: 'tenantAdmin.shared.tab.instances',
  [SHARED_RESOURCE_TAB.CAPABILITIES]: 'tenantAdmin.shared.tab.capabilities',
  [SHARED_RESOURCE_TAB.COMPLETIONS]: 'tenantAdmin.shared.tab.completions',
};

export const TENANT_ADMIN_QUERY_PARAMS = {
  SECTION: 'section',
  TAB: 'tab',
} as const;

export interface TenantAdminSectionMeta {
  key: TenantAdminSection;
  labelId: string;
  permissions: PermissionCode[];
}

export const TENANT_ADMIN_SECTIONS: TenantAdminSectionMeta[] = [
  {
    key: TENANT_ADMIN_SECTION.OVERVIEW,
    labelId: 'tenantAdmin.nav.overview',
    permissions: [],
  },
  {
    key: TENANT_ADMIN_SECTION.ORGANIZATIONS,
    labelId: 'tenantAdmin.nav.organizations',
    permissions: [PERMISSIONS.ADMIN_ORGANIZATION_READ],
  },
  {
    key: TENANT_ADMIN_SECTION.MEMBERS,
    labelId: 'tenantAdmin.nav.members',
    permissions: [PERMISSIONS.ADMIN_USER_READ],
  },
  {
    key: TENANT_ADMIN_SECTION.ROLES,
    labelId: 'tenantAdmin.nav.roles',
    permissions: [PERMISSIONS.ADMIN_ROLE_READ],
  },
  {
    key: TENANT_ADMIN_SECTION.SHARED_RESOURCES,
    labelId: 'tenantAdmin.nav.sharedResources',
    permissions: [
      PERMISSIONS.MODEL_PROVIDER_READ,
      PERMISSIONS.MODEL_PROVIDER_TENANT,
      PERMISSIONS.INSTANCE_READ,
      PERMISSIONS.INSTANCE_TENANT,
      PERMISSIONS.CAPABILITY_MCP_READ,
      PERMISSIONS.CAPABILITY_SKILL_READ,
      PERMISSIONS.CAPABILITY_CLI_READ,
      PERMISSIONS.ADMIN_COMPLETIONS_READ,
    ],
  },
  {
    key: TENANT_ADMIN_SECTION.IDENTITY_PROVIDERS,
    labelId: 'tenantAdmin.nav.identityProviders',
    permissions: [PERMISSIONS.ADMIN_ENTERPRISE_IDENTITY_PROVIDER_READ],
  },
  {
    key: TENANT_ADMIN_SECTION.APPS,
    labelId: 'tenantAdmin.nav.apps',
    permissions: [PERMISSIONS.APPLICATION_READ],
  },
  {
    key: TENANT_ADMIN_SECTION.AUDIT,
    labelId: 'tenantAdmin.nav.audit',
    permissions: [
      PERMISSIONS.ADMIN_AUDIT_LOG_READ,
      PERMISSIONS.ADMIN_ENTERPRISE_AUDIT_LOG_READ,
      PERMISSIONS.ADMIN_ORGANIZATION_AUDIT_LOG_READ,
    ],
  },
];

export function canAccessTenantAdminSection(
  permissions: string[] | undefined,
  section: TenantAdminSectionMeta,
): boolean {
  if (!section.permissions.length) return true;
  return hasPermission(permissions, section.permissions);
}

export const TENANT_ADMIN_QUERY_KEYS = {
  OVERVIEW: (tenantId: number | null | undefined, ...parts: unknown[]) =>
    tenantQueryKey(tenantId, 'tenant-admin', 'overview', ...parts),
  ORGANIZATIONS: (tenantId: number | null | undefined, ...parts: unknown[]) =>
    tenantQueryKey(tenantId, 'tenant-admin', 'organizations', ...parts),
  TENANTS_MINE: ['my-tenants'] as const,
  USERS: (tenantId: number | null | undefined, ...parts: unknown[]) =>
    tenantQueryKey(tenantId, 'tenant-admin', 'users', ...parts),
  ROLES: (tenantId: number | null | undefined, ...parts: unknown[]) =>
    tenantQueryKey(tenantId, 'tenant-admin', 'roles', ...parts),
  ROLES_ALL: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'tenant-admin', 'roles-all'),
  USER_ROLES: (tenantId: number | null | undefined, userId?: number) =>
    tenantQueryKey(tenantId, 'tenant-admin', 'user-roles', userId),
  ROLE_PERMISSIONS: (tenantId: number | null | undefined, roleId?: number) =>
    tenantQueryKey(tenantId, 'tenant-admin', 'role-permissions', roleId),
  HUB: (tenantId: number | null | undefined, ...parts: unknown[]) =>
    tenantQueryKey(tenantId, 'tenant-admin', 'hub', ...parts),
  APPS: (tenantId: number | null | undefined, ...parts: unknown[]) =>
    tenantQueryKey(tenantId, 'tenant-admin', 'apps', ...parts),
  AUDIT: (tenantId: number | null | undefined, ...parts: unknown[]) =>
    tenantQueryKey(tenantId, 'tenant-admin', 'audit', ...parts),
} as const;

/** Overview counters only need the backend total, so request a single row. */
export const OVERVIEW_COUNT_SIZE = 1;

export const ROLE_CODE_PATTERN = /^[A-Z][A-Z0-9_]*$/;
export const ROLE_NAME_MAX_LENGTH = 64;
export const ROLE_CODE_MAX_LENGTH = 64;
export const ROLE_DESCRIPTION_MAX_LENGTH = 255;

export const USER_STATUS = {
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
} as const;

export const TENANT_STATUS_LABEL_KEYS: Record<string, string> = {
  [TENANT_STATUS.ACTIVE]: 'tenantAdmin.tenantStatus.ACTIVE',
  [TENANT_STATUS.DISABLED]: 'tenantAdmin.tenantStatus.DISABLED',
};
export const TENANT_STATUS_UNKNOWN_KEY = 'tenantAdmin.tenantStatus.UNKNOWN';

export const USER_STATUS_LABEL_KEYS: Record<string, string> = {
  [USER_STATUS.ACTIVE]: 'tenantAdmin.userStatus.ACTIVE',
  [USER_STATUS.DISABLED]: 'tenantAdmin.userStatus.DISABLED',
};
export const USER_STATUS_UNKNOWN_KEY = 'tenantAdmin.userStatus.UNKNOWN';

export const APPLICATION_STATUS_LABEL_KEYS: Record<string, string> = {
  [APPLICATION_STATUS.ACTIVE]: 'tenantAdmin.appStatus.ACTIVE',
  [APPLICATION_STATUS.DISABLED]: 'tenantAdmin.appStatus.DISABLED',
};
export const APPLICATION_STATUS_UNKNOWN_KEY = 'tenantAdmin.appStatus.UNKNOWN';

export const APP_VISIBILITY = {
  TENANT: 'TENANT',
  PRIVATE: 'PRIVATE',
} as const;

export const APPLICATION_VISIBILITY_LABEL_KEYS: Record<string, string> = {
  [APP_VISIBILITY.TENANT]: 'tenantAdmin.apps.visibility.TENANT',
  [APP_VISIBILITY.PRIVATE]: 'tenantAdmin.apps.visibility.PRIVATE',
};
export const APPLICATION_VISIBILITY_UNKNOWN_KEY =
  'tenantAdmin.apps.visibility.UNKNOWN';

export const APPLICATION_TYPE_LABEL_KEYS: Record<string, string> = {
  [APPLICATION_TYPE.SYSTEM]: 'tenantAdmin.apps.type.SYSTEM',
  [APPLICATION_TYPE.CUSTOM]: 'tenantAdmin.apps.type.CUSTOM',
  [APPLICATION_TYPE.EXTERNAL]: 'tenantAdmin.apps.type.EXTERNAL',
};
export const APPLICATION_TYPE_UNKNOWN_KEY = 'tenantAdmin.apps.type.UNKNOWN';

export const APPLICATION_ENTRY_MODE_LABEL_KEYS: Record<string, string> = {
  [APPLICATION_ENTRY_MODE.WORKBENCH]: 'tenantAdmin.apps.entryMode.WORKBENCH',
  [APPLICATION_ENTRY_MODE.MICRO]: 'tenantAdmin.apps.entryMode.MICRO',
  [APPLICATION_ENTRY_MODE.IFRAME]: 'tenantAdmin.apps.entryMode.IFRAME',
  [APPLICATION_ENTRY_MODE.NEW_TAB]: 'tenantAdmin.apps.entryMode.NEW_TAB',
};
export const APPLICATION_ENTRY_MODE_UNKNOWN_KEY =
  'tenantAdmin.apps.entryMode.UNKNOWN';

export type HubKind = (typeof HUB_KIND)[keyof typeof HUB_KIND];

export const HUB_KIND_OPTIONS: HubKind[] = [
  HUB_KIND.MCP,
  HUB_KIND.SKILL,
  HUB_KIND.CLI,
];

export const HUB_KIND_PERMISSIONS: Record<HubKind, PermissionCode> = {
  [HUB_KIND.MCP]: PERMISSIONS.CAPABILITY_MCP_READ,
  [HUB_KIND.SKILL]: PERMISSIONS.CAPABILITY_SKILL_READ,
  [HUB_KIND.CLI]: PERMISSIONS.CAPABILITY_CLI_READ,
};

/**
 * Hub governance permission backed by a real takedown endpoint.
 * CLI Hub has no takedown endpoint, so no management permission is claimed for it.
 */
export const HUB_KIND_MANAGE_PERMISSIONS: Record<
  HubKind,
  PermissionCode | ''
> = {
  [HUB_KIND.MCP]: PERMISSIONS.CAPABILITY_MCP_DELETE,
  [HUB_KIND.SKILL]: PERMISSIONS.CAPABILITY_SKILL_DELETE,
  [HUB_KIND.CLI]: '',
};

export const HUB_KIND_LABEL_KEYS: Record<HubKind, string> = {
  [HUB_KIND.MCP]: 'tenantAdmin.capabilities.mcp',
  [HUB_KIND.SKILL]: 'tenantAdmin.capabilities.skill',
  [HUB_KIND.CLI]: 'tenantAdmin.capabilities.cli',
};

export const HUB_KIND_EMPTY_KEYS: Record<HubKind, string> = {
  [HUB_KIND.MCP]: 'tenantAdmin.capabilities.mcpEmpty',
  [HUB_KIND.SKILL]: 'tenantAdmin.capabilities.skillEmpty',
  [HUB_KIND.CLI]: 'tenantAdmin.capabilities.cliEmpty',
};

export const AUDIT_ACTION_LABEL_KEYS: Record<string, string> = {
  ASSIGN: 'tenantAdmin.audit.action.ASSIGN',
  ASSIGN_PERMISSION: 'tenantAdmin.audit.action.ASSIGN_PERMISSION',
  ASSIGN_ROLE: 'tenantAdmin.audit.action.ASSIGN_ROLE',
  BATCH_DELETE: 'tenantAdmin.audit.action.BATCH_DELETE',
  BATCH_UPDATE_STATUS: 'tenantAdmin.audit.action.BATCH_UPDATE_STATUS',
  CLEANUP: 'tenantAdmin.audit.action.CLEANUP',
  CLICK: 'tenantAdmin.audit.action.CLICK',
  CREATE: 'tenantAdmin.audit.action.CREATE',
  CURRENT_INSTANCE: 'tenantAdmin.audit.action.CURRENT_INSTANCE',
  DELETE: 'tenantAdmin.audit.action.DELETE',
  DWELL: 'tenantAdmin.audit.action.DWELL',
  INSTALL: 'tenantAdmin.audit.action.INSTALL',
  LOGIN: 'tenantAdmin.audit.action.LOGIN',
  LOGOUT: 'tenantAdmin.audit.action.LOGOUT',
  LOGOUT_ALL: 'tenantAdmin.audit.action.LOGOUT_ALL',
  MEMBER_ADD: 'tenantAdmin.audit.action.MEMBER_ADD',
  MEMBER_REMOVE: 'tenantAdmin.audit.action.MEMBER_REMOVE',
  MEMBER_ROLE: 'tenantAdmin.audit.action.MEMBER_ROLE',
  PAGE_EXIT: 'tenantAdmin.audit.action.PAGE_EXIT',
  PAGE_VIEW: 'tenantAdmin.audit.action.PAGE_VIEW',
  PUBLISH: 'tenantAdmin.audit.action.PUBLISH',
  REGENERATE: 'tenantAdmin.audit.action.REGENERATE',
  REGISTER: 'tenantAdmin.audit.action.REGISTER',
  REVOKE_SESSION: 'tenantAdmin.audit.action.REVOKE_SESSION',
  SCENE_CREATE: 'tenantAdmin.audit.action.SCENE_CREATE',
  SCENE_DELETE: 'tenantAdmin.audit.action.SCENE_DELETE',
  SCENE_INSTANCE_BIND: 'tenantAdmin.audit.action.SCENE_INSTANCE_BIND',
  SCENE_INSTANCE_REPAIR: 'tenantAdmin.audit.action.SCENE_INSTANCE_REPAIR',
  SCENE_INSTANCE_TEMPLATE: 'tenantAdmin.audit.action.SCENE_INSTANCE_TEMPLATE',
  SCENE_STATUS: 'tenantAdmin.audit.action.SCENE_STATUS',
  SCENE_UPDATE: 'tenantAdmin.audit.action.SCENE_UPDATE',
  SELECT: 'tenantAdmin.audit.action.SELECT',
  SET_ACTIVE_KEY: 'tenantAdmin.audit.action.SET_ACTIVE_KEY',
  SET_MODEL_ROUTE: 'tenantAdmin.audit.action.SET_MODEL_ROUTE',
  STATUS: 'tenantAdmin.audit.action.STATUS',
  SWITCH: 'tenantAdmin.audit.action.SWITCH',
  SYNC: 'tenantAdmin.audit.action.SYNC',
  UPDATE: 'tenantAdmin.audit.action.UPDATE',
  UPDATE_AUTO_UPDATE: 'tenantAdmin.audit.action.UPDATE_AUTO_UPDATE',
  UPDATE_PASSWORD: 'tenantAdmin.audit.action.UPDATE_PASSWORD',
  UPDATE_PROFILE: 'tenantAdmin.audit.action.UPDATE_PROFILE',
  UPDATE_STATUS: 'tenantAdmin.audit.action.UPDATE_STATUS',
};

export const AUDIT_ACTION_OPTIONS = Object.keys(AUDIT_ACTION_LABEL_KEYS);

export const AUDIT_RESOURCE_TYPE_LABEL_KEYS: Record<string, string> = {
  Application: 'tenantAdmin.audit.resource.Application',
  ApplicationScene: 'tenantAdmin.audit.resource.ApplicationScene',
  Capability: 'tenantAdmin.audit.resource.Capability',
  Frontend: 'tenantAdmin.audit.resource.Frontend',
  Instance: 'tenantAdmin.audit.resource.Instance',
  Permission: 'tenantAdmin.audit.resource.Permission',
  Role: 'tenantAdmin.audit.resource.Role',
  Session: 'tenantAdmin.audit.resource.Session',
  Tenant: 'tenantAdmin.audit.resource.Tenant',
  User: 'tenantAdmin.audit.resource.User',
};

export const AUDIT_RESOURCE_TYPE_OPTIONS = Object.keys(
  AUDIT_RESOURCE_TYPE_LABEL_KEYS,
);
