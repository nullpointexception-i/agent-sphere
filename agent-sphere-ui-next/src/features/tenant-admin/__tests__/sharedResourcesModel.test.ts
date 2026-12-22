import { PERMISSIONS } from '@/constants/permissions';
import { HUB_KIND, RESOURCE_SCOPE } from '@/constants/status';
import {
  buildSharedInstancePayload,
  buildSharedResourcesPath,
  buildTenantAdminPath,
  canAccessSharedResources,
  canManageHubKind,
  canTakedownHubEntry,
  canWithdrawCliHubEntry,
  isBuiltinSharedInstanceRole,
  isInheritedEnterpriseScope,
  isSharedResourceReadOnly,
  normalizeSharedInstanceRole,
  parseTenantAdminQuery,
  resolveSharedInstancePermissions,
  resolveSharedResourceTabs,
  SHARED_INSTANCE_ROLES,
} from '@/features/tenant-admin/shared/sharedResourcesModel';
import {
  DEFAULT_SHARED_RESOURCE_TAB,
  SHARED_RESOURCE_TAB,
  TENANT_ADMIN_SECTION,
} from '@/features/tenant-admin/tenantAdmin.constants';

const ENTERPRISE_CONTEXT = {
  isPlatform: false,
  isEnterprise: true,
  isOrganization: false,
  isLoading: false,
};

const ORGANIZATION_CONTEXT = {
  isPlatform: false,
  isEnterprise: false,
  isOrganization: true,
  isLoading: false,
};

const ALL_SHARED_PERMISSIONS = [
  PERMISSIONS.MODEL_PROVIDER_READ,
  PERMISSIONS.MODEL_PROVIDER_TENANT,
  PERMISSIONS.INSTANCE_READ,
  PERMISSIONS.INSTANCE_TENANT,
  PERMISSIONS.CAPABILITY_MCP_READ,
  PERMISSIONS.CAPABILITY_SKILL_READ,
  PERMISSIONS.CAPABILITY_CLI_READ,
  PERMISSIONS.CAPABILITY_MCP_DELETE,
  PERMISSIONS.CAPABILITY_SKILL_DELETE,
  PERMISSIONS.ADMIN_COMPLETIONS_READ,
];

describe('shared resources model', () => {
  it('parses shared resource deep links and redirects legacy sections', () => {
    expect(
      parseTenantAdminQuery('?section=sharedResources&tab=instances'),
    ).toEqual({
      section: TENANT_ADMIN_SECTION.SHARED_RESOURCES,
      tab: SHARED_RESOURCE_TAB.INSTANCES,
    });
    expect(parseTenantAdminQuery('?section=completions')).toEqual({
      section: TENANT_ADMIN_SECTION.SHARED_RESOURCES,
      tab: SHARED_RESOURCE_TAB.COMPLETIONS,
    });
    expect(parseTenantAdminQuery('?section=capabilities')).toEqual({
      section: TENANT_ADMIN_SECTION.SHARED_RESOURCES,
      tab: SHARED_RESOURCE_TAB.CAPABILITIES,
    });
    expect(parseTenantAdminQuery('?tab=models')).toEqual({
      section: TENANT_ADMIN_SECTION.SHARED_RESOURCES,
      tab: SHARED_RESOURCE_TAB.MODELS,
    });
    expect(
      parseTenantAdminQuery('?section=sharedResources&tab=bad').tab,
    ).toBeUndefined();
    expect(parseTenantAdminQuery('?section=unknown')).toEqual({});
    expect(parseTenantAdminQuery('')).toEqual({});
  });

  it('builds shared resource and regular tenant admin paths', () => {
    expect(
      buildTenantAdminPath(
        TENANT_ADMIN_SECTION.SHARED_RESOURCES,
        SHARED_RESOURCE_TAB.INSTANCES,
      ),
    ).toBe('/tenant-admin?section=sharedResources&tab=instances');
    expect(buildSharedResourcesPath()).toBe(
      `/tenant-admin?section=sharedResources&tab=${DEFAULT_SHARED_RESOURCE_TAB}`,
    );
    expect(buildSharedResourcesPath(SHARED_RESOURCE_TAB.COMPLETIONS)).toBe(
      '/tenant-admin?section=sharedResources&tab=completions',
    );
    expect(buildTenantAdminPath(TENANT_ADMIN_SECTION.APPS)).toBe(
      '/tenant-admin?section=apps',
    );
  });

  it('resolves visible tabs by enterprise or organization context and permissions', () => {
    expect(
      resolveSharedResourceTabs(ALL_SHARED_PERMISSIONS, ENTERPRISE_CONTEXT),
    ).toEqual([
      SHARED_RESOURCE_TAB.MODELS,
      SHARED_RESOURCE_TAB.INSTANCES,
      SHARED_RESOURCE_TAB.CAPABILITIES,
      SHARED_RESOURCE_TAB.COMPLETIONS,
    ]);
    expect(
      resolveSharedResourceTabs(
        [PERMISSIONS.MODEL_PROVIDER_READ],
        ENTERPRISE_CONTEXT,
      ),
    ).toEqual([]);
    expect(
      resolveSharedResourceTabs(ALL_SHARED_PERMISSIONS, ORGANIZATION_CONTEXT),
    ).toEqual([
      SHARED_RESOURCE_TAB.MODELS,
      SHARED_RESOURCE_TAB.INSTANCES,
      SHARED_RESOURCE_TAB.CAPABILITIES,
      SHARED_RESOURCE_TAB.COMPLETIONS,
    ]);
    expect(
      resolveSharedResourceTabs(ALL_SHARED_PERMISSIONS, {
        isEnterprise: false,
        isOrganization: false,
        isLoading: false,
      }),
    ).toEqual([]);
    expect(
      resolveSharedResourceTabs(ALL_SHARED_PERMISSIONS, {
        ...ENTERPRISE_CONTEXT,
        isLoading: true,
      }),
    ).toEqual([]);
    expect(
      canAccessSharedResources(
        [PERMISSIONS.ADMIN_COMPLETIONS_READ],
        ENTERPRISE_CONTEXT,
      ),
    ).toBe(true);
    expect(canAccessSharedResources([], ENTERPRISE_CONTEXT)).toBe(false);
  });

  it('keeps organization shared resources read-only and blocks shared writes', () => {
    expect(isSharedResourceReadOnly(ORGANIZATION_CONTEXT)).toBe(true);
    expect(isSharedResourceReadOnly(ENTERPRISE_CONTEXT)).toBe(false);
    expect(
      resolveSharedInstancePermissions(
        [
          PERMISSIONS.INSTANCE_TENANT,
          PERMISSIONS.INSTANCE_CREATE,
          PERMISSIONS.INSTANCE_UPDATE,
          PERMISSIONS.INSTANCE_DELETE,
          PERMISSIONS.INSTANCE_BIND_MODEL,
          PERMISSIONS.INSTANCE_CAPABILITY_BIND,
          PERMISSIONS.INSTANCE_CAPABILITY_UNBIND,
        ],
        ENTERPRISE_CONTEXT,
      ),
    ).toEqual({
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      canBindModel: true,
      canBindCapabilities: true,
      canUnbindCapabilities: true,
    });
    expect(
      resolveSharedInstancePermissions(
        [
          PERMISSIONS.INSTANCE_TENANT,
          PERMISSIONS.INSTANCE_CREATE,
          PERMISSIONS.INSTANCE_UPDATE,
          PERMISSIONS.INSTANCE_DELETE,
        ],
        ORGANIZATION_CONTEXT,
      ),
    ).toEqual({
      canCreate: false,
      canUpdate: false,
      canDelete: false,
      canBindModel: false,
      canBindCapabilities: false,
      canUnbindCapabilities: false,
    });
    expect(
      isInheritedEnterpriseScope(
        RESOURCE_SCOPE.ENTERPRISE,
        ORGANIZATION_CONTEXT,
      ),
    ).toBe(true);
  });

  it('allows hub takedown only for MCP and Skill enterprise entries with manage permission', () => {
    const permissions = [
      PERMISSIONS.CAPABILITY_MCP_DELETE,
      PERMISSIONS.CAPABILITY_SKILL_DELETE,
      PERMISSIONS.CAPABILITY_CLI_DELETE,
    ];
    expect(
      canManageHubKind(permissions, ENTERPRISE_CONTEXT, HUB_KIND.MCP),
    ).toBe(true);
    expect(
      canManageHubKind(permissions, ENTERPRISE_CONTEXT, HUB_KIND.SKILL),
    ).toBe(true);
    expect(
      canManageHubKind(permissions, ENTERPRISE_CONTEXT, HUB_KIND.CLI),
    ).toBe(false);
    expect(
      canTakedownHubEntry(
        permissions,
        ENTERPRISE_CONTEXT,
        HUB_KIND.MCP,
        RESOURCE_SCOPE.ENTERPRISE,
      ),
    ).toBe(true);
    expect(
      canTakedownHubEntry(
        permissions,
        ENTERPRISE_CONTEXT,
        HUB_KIND.MCP,
        RESOURCE_SCOPE.PLATFORM,
      ),
    ).toBe(false);
    expect(
      canTakedownHubEntry(
        permissions,
        ORGANIZATION_CONTEXT,
        HUB_KIND.MCP,
        RESOURCE_SCOPE.ENTERPRISE,
      ),
    ).toBe(false);
    expect(
      canWithdrawCliHubEntry(
        [...permissions, PERMISSIONS.CAPABILITY_CLI_PUBLISH],
        ENTERPRISE_CONTEXT,
        { mine: true, sourceCliId: 5, scopeKind: RESOURCE_SCOPE.ENTERPRISE },
      ),
    ).toBe(true);
    expect(
      canWithdrawCliHubEntry(
        [...permissions, PERMISSIONS.CAPABILITY_CLI_PUBLISH],
        ORGANIZATION_CONTEXT,
        { mine: true, sourceCliId: 5, scopeKind: RESOURCE_SCOPE.ENTERPRISE },
      ),
    ).toBe(false);
  });

  it('normalizes shared instance roles and builds payloads with shared roles', () => {
    expect(normalizeSharedInstanceRole('group_router')).toBe('GROUP_ROUTER');
    expect(normalizeSharedInstanceRole('ROUTER')).toBe('CHAT');
    expect(normalizeSharedInstanceRole(undefined)).toBe('CHAT');
    const payload = buildSharedInstancePayload({
      name: '  Shared agent  ',
      instanceRole: 'PROJECT_ROUTER',
      modelRouteId: 12,
    });
    expect(payload).toEqual(
      expect.objectContaining({
        name: 'Shared agent',
        instanceRole: 'PROJECT_ROUTER',
        maxLoopCount: 0,
        completionProtocol: 'STRICT_FINISH',
      }),
    );
    expect(SHARED_INSTANCE_ROLES).toEqual([
      'CHAT',
      'GROUP_ROUTER',
      'PROJECT_ROUTER',
    ]);
    expect(isBuiltinSharedInstanceRole('GROUP_ROUTER')).toBe(true);
    expect(isBuiltinSharedInstanceRole('PROJECT_ROUTER')).toBe(true);
    expect(isBuiltinSharedInstanceRole('CHAT')).toBe(false);
    expect(isBuiltinSharedInstanceRole('ROUTER')).toBe(false);
    expect(isBuiltinSharedInstanceRole('WORKER')).toBe(false);
    expect(isBuiltinSharedInstanceRole('WATCHDOG')).toBe(false);
  });

  it('keeps shared resource locale keys in sync across zh-CN and en-US', () => {
    const zhCN = require('@/locales/zh-CN').default as Record<string, string>;
    const enUS = require('@/locales/en-US').default as Record<string, string>;
    const keys = [
      'tenantAdmin.nav.sharedResources',
      'tenantAdmin.shared.tab.models',
      'tenantAdmin.shared.tab.instances',
      'tenantAdmin.shared.tab.capabilities',
      'tenantAdmin.shared.tab.completions',
      'tenantAdmin.shared.noPermission',
      'tenantAdmin.shared.inheritedHint',
      'tenantAdmin.capabilities.takedown',
      'tenantAdmin.capabilities.takedownSuccess',
      'tenantAdmin.capabilities.cliGovernanceHint',
      'tenantAdmin.completions.inheritedReadOnlyHint',
    ];
    for (const key of keys) {
      expect(zhCN[key]).toBeTruthy();
      expect(enUS[key]).toBeTruthy();
    }
  });
});
