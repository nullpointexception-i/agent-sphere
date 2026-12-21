import type { TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import { PERMISSIONS, type PermissionCode } from '@/constants/permissions';
import { RESOURCE_SCOPE } from '@/constants/status';
import { tenantQueryKey } from '@/utils/queryKeys';

export const PLATFORM_ADMIN_QUERY_ROOT = 'platform-admin';

export function platformAdminQueryKey(
  tenantId: number | null | undefined,
  ...parts: unknown[]
) {
  return tenantQueryKey(tenantId, PLATFORM_ADMIN_QUERY_ROOT, ...parts);
}

export const PLATFORM_ADMIN_QUERY_KEYS = {
  OVERVIEW: 'overview',
  TENANTS: 'tenants',
  USERS: 'users',
  ROLES: 'roles',
  PERMISSIONS: 'permissions',
  IDENTITY_PROVIDERS: 'identity-providers',
  SYSTEM_CONFIGS: 'system-configs',
  DICTIONARIES: 'dictionaries',
  AUDIT_LOGS: 'audit-logs',
  USER_TENANT_ASSIGNMENTS: 'user-tenant-assignments',
  USER_ROLES: 'user-roles',
  ROLE_PERMISSIONS: 'role-permissions',
  ORGANIZATIONS: 'organizations',
  PLATFORM_HUBS: 'platform-hubs',
} as const;

export const PLATFORM_ADMIN_SECTIONS = {
  OVERVIEW: 'overview',
  TENANTS: 'tenants',
  USERS: 'users',
  ROLES: 'roles',
  PERMISSIONS: 'permissions',
  IDENTITY_PROVIDERS: 'identityProviders',
  PLATFORM_HUBS: 'platformHubs',
  SYSTEM_APPS: 'systemApps',
  SETTINGS: 'settings',
  DICTIONARIES: 'dictionaries',
  AUDIT: 'audit',
} as const;

export type PlatformAdminSection =
  (typeof PLATFORM_ADMIN_SECTIONS)[keyof typeof PLATFORM_ADMIN_SECTIONS];

export interface PlatformAdminNavItem {
  key: PlatformAdminSection;
  labelId: string;
  descId: string;
  permissions: PermissionCode[];
}

export const PLATFORM_ADMIN_NAV: PlatformAdminNavItem[] = [
  {
    key: PLATFORM_ADMIN_SECTIONS.OVERVIEW,
    labelId: 'platformAdmin.overview',
    descId: 'platformAdmin.overviewDesc',
    permissions: [
      PERMISSIONS.ADMIN_TENANT_READ,
      PERMISSIONS.ADMIN_USER_READ,
      PERMISSIONS.ADMIN_ROLE_READ,
      PERMISSIONS.ADMIN_PERMISSION_READ,
      PERMISSIONS.ADMIN_IDENTITY_PROVIDER_READ,
      PERMISSIONS.ADMIN_SETTINGS_READ,
      PERMISSIONS.ADMIN_DICTIONARY_READ,
      PERMISSIONS.ADMIN_AUDIT_LOG_READ,
    ],
  },
  {
    key: PLATFORM_ADMIN_SECTIONS.TENANTS,
    labelId: 'platformAdmin.tenants',
    descId: 'platformAdmin.tenantsDesc',
    permissions: [
      PERMISSIONS.ADMIN_ENTERPRISE_READ,
      PERMISSIONS.ADMIN_TENANT_READ,
    ],
  },
  {
    key: PLATFORM_ADMIN_SECTIONS.USERS,
    labelId: 'platformAdmin.users',
    descId: 'platformAdmin.usersDesc',
    permissions: [PERMISSIONS.ADMIN_USER_READ],
  },
  {
    key: PLATFORM_ADMIN_SECTIONS.ROLES,
    labelId: 'platformAdmin.roles',
    descId: 'platformAdmin.rolesDesc',
    permissions: [PERMISSIONS.ADMIN_ROLE_READ],
  },
  {
    key: PLATFORM_ADMIN_SECTIONS.PERMISSIONS,
    labelId: 'platformAdmin.permissions',
    descId: 'platformAdmin.permissionsDesc',
    permissions: [PERMISSIONS.ADMIN_PERMISSION_READ],
  },
  {
    key: PLATFORM_ADMIN_SECTIONS.IDENTITY_PROVIDERS,
    labelId: 'platformAdmin.identityProviders',
    descId: 'platformAdmin.identityProvidersDesc',
    permissions: [PERMISSIONS.ADMIN_IDENTITY_PROVIDER_READ],
  },
  {
    key: PLATFORM_ADMIN_SECTIONS.PLATFORM_HUBS,
    labelId: 'platformAdmin.platformHubs',
    descId: 'platformAdmin.platformHubsDesc',
    permissions: [
      PERMISSIONS.CAPABILITY_MCP_READ,
      PERMISSIONS.CAPABILITY_SKILL_READ,
      PERMISSIONS.CAPABILITY_CLI_READ,
    ],
  },
  {
    key: PLATFORM_ADMIN_SECTIONS.SYSTEM_APPS,
    labelId: 'platformAdmin.systemApps',
    descId: 'platformAdmin.systemAppsDesc',
    permissions: [PERMISSIONS.APPLICATION_READ],
  },
  {
    key: PLATFORM_ADMIN_SECTIONS.SETTINGS,
    labelId: 'platformAdmin.settings',
    descId: 'platformAdmin.settingsDesc',
    permissions: [PERMISSIONS.ADMIN_SETTINGS_READ],
  },
  {
    key: PLATFORM_ADMIN_SECTIONS.DICTIONARIES,
    labelId: 'platformAdmin.dictionaries',
    descId: 'platformAdmin.dictionariesDesc',
    permissions: [PERMISSIONS.ADMIN_DICTIONARY_READ],
  },
  {
    key: PLATFORM_ADMIN_SECTIONS.AUDIT,
    labelId: 'platformAdmin.audit',
    descId: 'platformAdmin.auditDesc',
    permissions: [PERMISSIONS.ADMIN_AUDIT_LOG_READ],
  },
];

export const PLATFORM_TEMPLATE_CONFIG_KEY = 'tenant.resource-template';
export const PLATFORM_HUB_SCOPE_KIND = RESOURCE_SCOPE.PLATFORM;
export const PLATFORM_APP_OWNER_SCOPE = RESOURCE_SCOPE.PLATFORM;
export const SYSTEM_APP_SCENES_MODAL_WIDTH = 900;
export const SYSTEM_APP_MEMBERS_MODAL_WIDTH = 760;

export const PLATFORM_PAGE_SIZE = PAGINATION.COMPACT_PAGE_SIZE;
export const COUNT_ONLY_PAGE_SIZE = 1;
export const DEFAULT_SORT_ORDER = 0;
export const SECRET_MASK = '****';

export const TENANT_VISIBILITY = {
  SELF_ONLY: 'SELF_ONLY',
  TENANT: 'TENANT',
  TENANT_SUBTREE: 'TENANT_SUBTREE',
} as const;

export type TenantVisibility =
  (typeof TENANT_VISIBILITY)[keyof typeof TENANT_VISIBILITY];

export const TENANT_VISIBILITY_OPTIONS: TenantVisibility[] = [
  TENANT_VISIBILITY.SELF_ONLY,
  TENANT_VISIBILITY.TENANT,
  TENANT_VISIBILITY.TENANT_SUBTREE,
];

export const TENANT_VISIBILITY_LABEL_KEYS: Record<string, string> = {
  [TENANT_VISIBILITY.SELF_ONLY]: 'platformAdmin.visibility.SELF_ONLY',
  [TENANT_VISIBILITY.TENANT]: 'platformAdmin.visibility.TENANT',
  [TENANT_VISIBILITY.TENANT_SUBTREE]: 'platformAdmin.visibility.TENANT_SUBTREE',
};

export const DEFAULT_TENANT_VISIBILITY = TENANT_VISIBILITY.TENANT;

export const IDENTITY_PROVIDER_TYPE = {
  OIDC: 'OIDC',
} as const;

export const IDENTITY_PROVIDER_TYPE_OPTIONS = [IDENTITY_PROVIDER_TYPE.OIDC];

export const DICTIONARY_STATUS = {
  ACTIVE: 'ACTIVE',
  DISABLED: 'DISABLED',
} as const;

export const DICTIONARY_STATUS_OPTIONS = [
  DICTIONARY_STATUS.ACTIVE,
  DICTIONARY_STATUS.DISABLED,
];

export const ADMIN_STATUS_LABEL_KEYS: Record<string, string> = {
  ACTIVE: 'platformAdmin.status.active',
  DISABLED: 'platformAdmin.status.disabled',
  ENABLED: 'platformAdmin.status.enabled',
};

export const ADMIN_STATUS_TONES: Record<string, TagTone> = {
  ACTIVE: 'green',
  DISABLED: 'default',
  ENABLED: 'green',
};

export const DICTIONARY_CODE_PATTERN = /^[A-Za-z0-9_-]+$/;
export const TEXT_AREA_ROWS = 3;
export const FILTER_INPUT_WIDTH = 170;
export const SEARCH_INPUT_WIDTH = 210;
export const ENTERPRISE_FILTER_WIDTH = 240;
export const SETTINGS_TABLE_SCROLL_X = 1180;
export const SETTINGS_CONFIG_GROUP_WIDTH = 130;
export const SETTINGS_CONFIG_KEY_WIDTH = 250;
export const SETTINGS_CONFIG_VALUE_WIDTH = 300;
export const SETTINGS_CONFIG_SECRET_WIDTH = 96;
export const SETTINGS_CONFIG_DESCRIPTION_WIDTH = 260;
export const SETTINGS_CONFIG_ACTION_WIDTH = 90;
export const MODAL_WIDTH_COMPACT = 560;
export const MODAL_WIDTH_MEDIUM = 680;
export const MODAL_WIDTH_WIDE = 820;
export const MODAL_WIDTH_XWIDE = 900;
