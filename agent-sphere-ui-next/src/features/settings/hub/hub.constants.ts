import type { TagTone } from '@/components/ui/TagPill';
import { PAGINATION } from '@/constants/pagination';
import {
  HUB_KIND,
  HUB_SCOPE_KINDS,
  RESOURCE_SCOPE,
  type HubKind,
  type HubScopeKind,
} from '@/constants/status';

export const HUB_KIND_OPTIONS: readonly HubKind[] = [
  HUB_KIND.MCP,
  HUB_KIND.SKILL,
  HUB_KIND.CLI,
];

export const HUB_SCOPE_FILTER_ALL = 'ALL';

export type HubScopeFilter = typeof HUB_SCOPE_FILTER_ALL | HubScopeKind;

export const HUB_SCOPE_FILTER_OPTIONS: readonly HubScopeFilter[] = [
  HUB_SCOPE_FILTER_ALL,
  ...HUB_SCOPE_KINDS,
];

export const HUB_SCOPE_LABEL_KEYS: Record<HubScopeKind, string> = {
  [RESOURCE_SCOPE.PLATFORM]: 'hub.scope.PLATFORM',
  [RESOURCE_SCOPE.ENTERPRISE]: 'hub.scope.ENTERPRISE',
};

export const HUB_SCOPE_FILTER_LABEL_KEYS: Record<HubScopeFilter, string> = {
  [HUB_SCOPE_FILTER_ALL]: 'hub.scopeFilterAll',
  [RESOURCE_SCOPE.PLATFORM]: HUB_SCOPE_LABEL_KEYS[RESOURCE_SCOPE.PLATFORM],
  [RESOURCE_SCOPE.ENTERPRISE]: HUB_SCOPE_LABEL_KEYS[RESOURCE_SCOPE.ENTERPRISE],
};

export const HUB_SCOPE_UNKNOWN_LABEL_KEY = 'hub.scopeUnknown';

export const HUB_SCOPE_TONES: Record<HubScopeKind, TagTone> = {
  [RESOURCE_SCOPE.PLATFORM]: 'purple',
  [RESOURCE_SCOPE.ENTERPRISE]: 'blue',
};

export const HUB_SCOPE_UNKNOWN_TONE: TagTone = 'default';

export const HUB_KIND_EMPTY_KEYS: Record<HubKind, string> = {
  [HUB_KIND.MCP]: 'hub.mcpEmpty',
  [HUB_KIND.SKILL]: 'hub.skillEmpty',
  [HUB_KIND.CLI]: 'hub.cliEmpty',
};

export const HUB_INSTALLED_COPY_FIELDS = {
  [HUB_KIND.MCP]: 'installedMcpId',
  [HUB_KIND.SKILL]: 'installedSkillId',
  [HUB_KIND.CLI]: 'installedCliId',
} as const;

export type HubInstalledCopyField =
  (typeof HUB_INSTALLED_COPY_FIELDS)[HubKind];

export const HUB_ACTION = {
  FOLLOW: 'follow',
  INSTALL: 'install',
} as const;

export type HubAction = (typeof HUB_ACTION)[keyof typeof HUB_ACTION];

export const HUB_MESSAGE_KEYS = {
  FOLLOW_SUCCESS: 'hub.followSuccess',
  UNFOLLOW_SUCCESS: 'hub.unfollowSuccess',
  INSTALL_SUCCESS: 'hub.installSuccess',
  CANNOT_INSTALL_OWN: 'hub.cannotInstallOwn',
  LOAD_FAILED: 'hub.loadFailed',
  EMPTY_SEARCH: 'hub.emptySearch',
  ACTION_FAILED: 'settings.actionFailed',
} as const;

export const HUB_PAGE_SIZE = PAGINATION.SETTINGS_LIST_PAGE_SIZE;
