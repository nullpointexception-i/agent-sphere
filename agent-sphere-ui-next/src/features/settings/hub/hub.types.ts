import type { HubScopeKind } from '@/constants/status';
import type { HubAction } from './hub.constants';

export interface HubEntry {
  id: number;
  name?: string;
  description?: string;
  publisherName?: string;
  scopeKind?: string | null;
  version?: number | null;
  followCount?: number | null;
  installCount?: number | null;
  mine?: boolean;
  followed?: boolean;
  installedMcpId?: number | null;
  installedSkillId?: number | null;
  installedCliId?: number | null;
}

export type HubInstalledFields = Pick<
  HubEntry,
  'installedMcpId' | 'installedSkillId' | 'installedCliId'
>;

export interface HubQueryParams {
  page: number;
  size: number;
  keyword?: string;
  scopeKind?: HubScopeKind;
}

export interface HubPendingAction {
  type: HubAction;
  id: number;
}
