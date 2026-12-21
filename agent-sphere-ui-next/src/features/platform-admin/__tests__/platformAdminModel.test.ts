import { PAGINATION } from '@/constants/pagination';
import { PERMISSIONS } from '@/constants/permissions';
import { HUB_KIND, RESOURCE_SCOPE } from '@/constants/status';
import {
  PLATFORM_ADMIN_NAV,
  PLATFORM_ADMIN_SECTIONS,
  PLATFORM_TEMPLATE_CONFIG_KEY,
} from '../constants';
import {
  buildPlatformHubQuery,
  canCreateSystemApp,
  canManageSystemAppMembers,
  canManageSystemApps,
  canReadSystemApps,
  canTakedownPlatformHub,
  findPlatformTemplateConfig,
  isPlatformTemplateKey,
  resolveAllowedPlatformHubKinds,
} from '../model';

describe('platform admin model', () => {
  it('registers platform Hub and system app sections with permissions', () => {
    const hubs = PLATFORM_ADMIN_NAV.find(
      (item) => item.key === PLATFORM_ADMIN_SECTIONS.PLATFORM_HUBS,
    );
    const apps = PLATFORM_ADMIN_NAV.find(
      (item) => item.key === PLATFORM_ADMIN_SECTIONS.SYSTEM_APPS,
    );
    expect(hubs?.permissions).toEqual([
      PERMISSIONS.CAPABILITY_MCP_READ,
      PERMISSIONS.CAPABILITY_SKILL_READ,
      PERMISSIONS.CAPABILITY_CLI_READ,
    ]);
    expect(apps?.permissions).toEqual([PERMISSIONS.APPLICATION_READ]);
  });

  it('builds platform Hub queries with backend pagination and PLATFORM scope', () => {
    expect(buildPlatformHubQuery(2, '  search  ')).toEqual({
      page: 2,
      size: PAGINATION.COMPACT_PAGE_SIZE,
      keyword: 'search',
      scopeKind: RESOURCE_SCOPE.PLATFORM,
    });
    expect(buildPlatformHubQuery(1, '   ')).toEqual({
      page: 1,
      size: PAGINATION.COMPACT_PAGE_SIZE,
      keyword: undefined,
      scopeKind: RESOURCE_SCOPE.PLATFORM,
    });
  });

  it('filters Hub kinds by read permissions and gates takedown by delete permissions', () => {
    expect(resolveAllowedPlatformHubKinds(undefined)).toEqual([]);
    expect(
      resolveAllowedPlatformHubKinds([
        PERMISSIONS.CAPABILITY_CLI_READ,
        PERMISSIONS.CAPABILITY_MCP_READ,
      ]),
    ).toEqual([HUB_KIND.MCP, HUB_KIND.CLI]);
    expect(
      canTakedownPlatformHub(HUB_KIND.MCP, [
        PERMISSIONS.CAPABILITY_MCP_DELETE,
      ]),
    ).toBe(true);
    expect(
      canTakedownPlatformHub(HUB_KIND.SKILL, [
        PERMISSIONS.CAPABILITY_MCP_DELETE,
      ]),
    ).toBe(false);
    expect(
      canTakedownPlatformHub(HUB_KIND.CLI, [
        PERMISSIONS.CAPABILITY_CLI_DELETE,
      ]),
    ).toBe(false);
  });

  it('requires platform tenant context and permissions for system applications', () => {
    const platform = { isPlatform: true };
    const enterprise = { isPlatform: false };
    const readAndManage = [
      PERMISSIONS.APPLICATION_READ,
      PERMISSIONS.APPLICATION_TENANT_MANAGE,
      PERMISSIONS.APPLICATION_CREATE,
      PERMISSIONS.APPLICATION_MEMBER_MANAGE,
    ];
    expect(canReadSystemApps(readAndManage, platform)).toBe(true);
    expect(canReadSystemApps(readAndManage, enterprise)).toBe(false);
    expect(
      canReadSystemApps([PERMISSIONS.APPLICATION_READ], enterprise),
    ).toBe(false);
    expect(canManageSystemApps([PERMISSIONS.APPLICATION_READ], platform)).toBe(
      false,
    );
    expect(canManageSystemApps(readAndManage, platform)).toBe(true);
    expect(canCreateSystemApp(readAndManage, platform)).toBe(true);
    expect(
      canCreateSystemApp(
        [
          PERMISSIONS.APPLICATION_READ,
          PERMISSIONS.APPLICATION_TENANT_MANAGE,
        ],
        platform,
      ),
    ).toBe(false);
    expect(canManageSystemAppMembers(readAndManage, platform)).toBe(true);
    expect(
      canManageSystemAppMembers(
        [PERMISSIONS.APPLICATION_MEMBER_MANAGE],
        enterprise,
      ),
    ).toBe(false);
  });

  it('finds the enterprise default template config without user template keys', () => {
    expect(PLATFORM_TEMPLATE_CONFIG_KEY).toBe('tenant.resource-template');
    expect(isPlatformTemplateKey('tenant.resource-template')).toBe(true);
    expect(isPlatformTemplateKey('user.resource-template')).toBe(false);
    expect(
      findPlatformTemplateConfig([
        { configKey: 'user.resource-template' },
        { configKey: 'tenant.resource-template', configValue: '[]' },
      ]),
    ).toEqual({
      configKey: 'tenant.resource-template',
      configValue: '[]',
    });
  });
});
