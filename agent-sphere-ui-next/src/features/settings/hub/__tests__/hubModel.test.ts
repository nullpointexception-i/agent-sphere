import {
  HUB_KIND,
  HUB_KIND_LABEL_KEYS,
  RESOURCE_SCOPE,
} from '@/constants/status';
import {
  HUB_KIND_EMPTY_KEYS,
  HUB_KIND_OPTIONS,
  HUB_MESSAGE_KEYS,
  HUB_SCOPE_FILTER_ALL,
  HUB_SCOPE_FILTER_LABEL_KEYS,
  HUB_SCOPE_FILTER_OPTIONS,
  HUB_SCOPE_LABEL_KEYS,
  HUB_SCOPE_UNKNOWN_LABEL_KEY,
} from '../hub.constants';
import {
  buildHubQueryParams,
  canInstallHubEntry,
  getHubEmptyKey,
  getHubInstalledCopyId,
  getHubScopeDisplay,
  isHubPublisherOwned,
} from '../hubModel';

describe('hub settings model', () => {
  it('exposes MCP, Skill, and CLI tabs with platform/enterprise-only scope filters', () => {
    expect(HUB_KIND_OPTIONS).toEqual([
      HUB_KIND.MCP,
      HUB_KIND.SKILL,
      HUB_KIND.CLI,
    ]);
    expect(HUB_SCOPE_FILTER_OPTIONS).toEqual([
      HUB_SCOPE_FILTER_ALL,
      RESOURCE_SCOPE.PLATFORM,
      RESOURCE_SCOPE.ENTERPRISE,
    ]);
    expect(HUB_SCOPE_FILTER_OPTIONS).not.toContain(
      RESOURCE_SCOPE.ORGANIZATION,
    );
    expect(Object.keys(HUB_SCOPE_LABEL_KEYS)).toEqual([
      RESOURCE_SCOPE.PLATFORM,
      RESOURCE_SCOPE.ENTERPRISE,
    ]);
  });

  it('builds backend pagination params and omits the all-scope filter', () => {
    expect(
      buildHubQueryParams({
        page: 2,
        size: 5,
        keyword: '  cli  ',
        scopeFilter: HUB_SCOPE_FILTER_ALL,
      }),
    ).toEqual({
      page: 2,
      size: 5,
      keyword: 'cli',
      scopeKind: undefined,
    });

    expect(
      buildHubQueryParams({
        page: 1,
        size: 5,
        keyword: '   ',
        scopeFilter: RESOURCE_SCOPE.ENTERPRISE,
      }),
    ).toEqual({
      page: 1,
      size: 5,
      keyword: undefined,
      scopeKind: RESOURCE_SCOPE.ENTERPRISE,
    });
  });

  it('maps installed copy ids per hub kind', () => {
    const record = {
      installedMcpId: 1,
      installedSkillId: 2,
      installedCliId: 3,
    };
    expect(getHubInstalledCopyId(HUB_KIND.MCP, record)).toBe(1);
    expect(getHubInstalledCopyId(HUB_KIND.SKILL, record)).toBe(2);
    expect(getHubInstalledCopyId(HUB_KIND.CLI, record)).toBe(3);
    expect(
      getHubInstalledCopyId(HUB_KIND.CLI, { installedCliId: undefined }),
    ).toBeNull();
  });

  it('prevents publisher-owned or already-installed entries from installing', () => {
    const installable = {
      mine: false,
      installedMcpId: null,
      installedSkillId: null,
      installedCliId: null,
    };
    expect(isHubPublisherOwned({ mine: true })).toBe(true);
    expect(canInstallHubEntry(HUB_KIND.CLI, installable)).toBe(true);
    expect(canInstallHubEntry(HUB_KIND.CLI, { ...installable, mine: true })).toBe(
      false,
    );
    expect(
      canInstallHubEntry(HUB_KIND.CLI, { ...installable, installedCliId: 9 }),
    ).toBe(false);
  });

  it('only displays platform and enterprise hub scopes', () => {
    expect(getHubScopeDisplay(RESOURCE_SCOPE.PLATFORM)).toEqual({
      labelKey: HUB_SCOPE_LABEL_KEYS[RESOURCE_SCOPE.PLATFORM],
      tone: 'purple',
    });
    expect(getHubScopeDisplay('enterprise')).toEqual({
      labelKey: HUB_SCOPE_LABEL_KEYS[RESOURCE_SCOPE.ENTERPRISE],
      tone: 'blue',
    });
    expect(getHubScopeDisplay(RESOURCE_SCOPE.ORGANIZATION)).toEqual({
      labelKey: HUB_SCOPE_UNKNOWN_LABEL_KEY,
      tone: 'default',
    });
  });

  it('selects kind-specific empty states and search empty states', () => {
    expect(getHubEmptyKey(HUB_KIND.CLI, '')).toBe(
      HUB_KIND_EMPTY_KEYS[HUB_KIND.CLI],
    );
    expect(getHubEmptyKey(HUB_KIND.MCP, 'alpha')).toBe(
      HUB_MESSAGE_KEYS.EMPTY_SEARCH,
    );
  });

  it('provides zh-CN and en-US copy for every hub key used by the page', () => {
    const zhCN = require('@/locales/zh-CN').default as Record<string, string>;
    const enUS = require('@/locales/en-US').default as Record<string, string>;
    const usedKeys = [
      'hub.description',
      'hub.versionValue',
      HUB_SCOPE_UNKNOWN_LABEL_KEY,
      ...Object.values(HUB_KIND_LABEL_KEYS),
      ...Object.values(HUB_KIND_EMPTY_KEYS),
      ...Object.values(HUB_SCOPE_FILTER_LABEL_KEYS),
      ...Object.values(HUB_MESSAGE_KEYS),
    ];
    for (const key of usedKeys) {
      expect(typeof zhCN[key]).toBe('string');
      expect(typeof enUS[key]).toBe('string');
    }
  });
});
