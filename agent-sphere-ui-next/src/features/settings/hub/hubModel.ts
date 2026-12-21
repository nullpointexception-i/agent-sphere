import type { TagTone } from '@/components/ui/TagPill';
import {
  HUB_SCOPE_KINDS,
  type HubKind,
  type HubScopeKind,
} from '@/constants/status';
import {
  HUB_KIND_EMPTY_KEYS,
  HUB_MESSAGE_KEYS,
  HUB_SCOPE_FILTER_ALL,
  HUB_SCOPE_LABEL_KEYS,
  HUB_SCOPE_TONES,
  HUB_SCOPE_UNKNOWN_LABEL_KEY,
  HUB_SCOPE_UNKNOWN_TONE,
  HUB_INSTALLED_COPY_FIELDS,
  type HubScopeFilter,
} from './hub.constants';
import type {
  HubEntry,
  HubInstalledFields,
  HubQueryParams,
} from './hub.types';

export interface HubQueryInput {
  page: number;
  size: number;
  keyword: string;
  scopeFilter: HubScopeFilter;
}

export function buildHubQueryParams(input: HubQueryInput): HubQueryParams {
  const keyword = input.keyword.trim();
  return {
    page: input.page,
    size: input.size,
    keyword: keyword || undefined,
    scopeKind:
      input.scopeFilter === HUB_SCOPE_FILTER_ALL
        ? undefined
        : input.scopeFilter,
  };
}

export function getHubInstalledCopyId(
  kind: HubKind,
  record: HubInstalledFields,
): number | null {
  const value = record[HUB_INSTALLED_COPY_FIELDS[kind]];
  return typeof value === 'number' ? value : null;
}

export function isHubPublisherOwned(record: Pick<HubEntry, 'mine'>): boolean {
  return Boolean(record.mine);
}

export function canInstallHubEntry(
  kind: HubKind,
  record: Pick<
    HubEntry,
    'mine' | 'installedMcpId' | 'installedSkillId' | 'installedCliId'
  >,
): boolean {
  if (isHubPublisherOwned(record)) return false;
  return getHubInstalledCopyId(kind, record) == null;
}

export function normalizeHubScope(scope?: string | null): string {
  return String(scope ?? '')
    .trim()
    .toUpperCase();
}

export function getHubScopeDisplay(scope?: string | null): {
  labelKey: string;
  tone: TagTone;
} {
  const normalized = normalizeHubScope(scope);
  if ((HUB_SCOPE_KINDS as readonly string[]).includes(normalized)) {
    const hubScope = normalized as HubScopeKind;
    return {
      labelKey: HUB_SCOPE_LABEL_KEYS[hubScope],
      tone: HUB_SCOPE_TONES[hubScope],
    };
  }
  return {
    labelKey: HUB_SCOPE_UNKNOWN_LABEL_KEY,
    tone: HUB_SCOPE_UNKNOWN_TONE,
  };
}

export function getHubEmptyKey(kind: HubKind, keyword: string): string {
  return keyword.trim()
    ? HUB_MESSAGE_KEYS.EMPTY_SEARCH
    : HUB_KIND_EMPTY_KEYS[kind];
}
