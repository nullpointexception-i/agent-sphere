import { tenantQueryKey } from '@/utils/queryKeys';

export const applicationQueryKeys = {
  discover: (
    tenantId: number | null | undefined,
    page: number,
    keyword: string,
  ) => tenantQueryKey(tenantId, 'apps-discover', page, keyword),
  discoverPrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'apps-discover'),
  manage: (
    tenantId: number | null | undefined,
    page: number,
    keyword: string,
    appType?: string,
    status?: string,
    visibility?: string,
    ownerScope?: string,
    includeSystem?: boolean,
  ) =>
    tenantQueryKey(
      tenantId,
      'apps-manage',
      page,
      keyword,
      appType,
      status,
      visibility,
      ownerScope,
      includeSystem,
    ),
  managePrefix: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'apps-manage'),
  detail: (
    tenantId: number | null | undefined,
    appKey?: string,
    appId?: number,
  ) => tenantQueryKey(tenantId, 'app-detail', appKey, appId),
  detailScenes: (tenantId: number | null | undefined, appId?: number) =>
    tenantQueryKey(tenantId, 'app-detail-scenes', appId),
  detailRuns: (
    tenantId: number | null | undefined,
    appId?: number,
    page?: number,
  ) =>
    page === undefined
      ? tenantQueryKey(tenantId, 'app-detail-runs', appId)
      : tenantQueryKey(tenantId, 'app-detail-runs', appId, page),
  scenes: (tenantId: number | null | undefined, appId?: number) =>
    tenantQueryKey(tenantId, 'app-scenes', appId),
  manageScenes: (tenantId: number | null | undefined, appId?: number) =>
    tenantQueryKey(tenantId, 'manage-app-scenes', appId),
  manageMembers: (tenantId: number | null | undefined, appId?: number) =>
    tenantQueryKey(tenantId, 'manage-app-members', appId),
  memberRoles: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'app-member-roles'),
  memberCandidates: (
    tenantId: number | null | undefined,
    page: number,
    keyword: string,
  ) => tenantQueryKey(tenantId, 'app-member-candidates', page, keyword),
} as const;
