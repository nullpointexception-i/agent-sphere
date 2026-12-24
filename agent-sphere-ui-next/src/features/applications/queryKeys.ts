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
  detailScene: (
    tenantId: number | null | undefined,
    appKey?: string,
    sceneId?: number,
  ) => tenantQueryKey(tenantId, 'app-detail-scene', appKey, sceneId),
  detailSceneInstance: (
    tenantId: number | null | undefined,
    appKey?: string,
    sceneId?: number,
  ) => tenantQueryKey(tenantId, 'app-detail-scene-instance', appKey, sceneId),
  sceneSessions: (
    tenantId: number | null | undefined,
    sceneId?: number,
    page?: number,
    keyword?: string,
  ) => tenantQueryKey(tenantId, 'app-scene-sessions', sceneId, page, keyword),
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
  members: (tenantId: number | null | undefined, appId?: number) =>
    tenantQueryKey(tenantId, 'app-members', appId),
  sceneInstance: (
    tenantId: number | null | undefined,
    appId?: number,
    sceneId?: number,
  ) => tenantQueryKey(tenantId, 'app-scene-instance', appId, sceneId),
  sceneInstanceCandidates: (
    tenantId: number | null | undefined,
    appId?: number,
    sceneId?: number,
  ) =>
    tenantQueryKey(tenantId, 'app-scene-instance-candidates', appId, sceneId),
  sceneCapabilityOptions: (
    tenantId: number | null | undefined,
    type?: string,
  ) => tenantQueryKey(tenantId, 'scene-capability-options', type),
  memberRoles: (tenantId: number | null | undefined) =>
    tenantQueryKey(tenantId, 'app-member-roles'),
  memberCandidates: (
    tenantId: number | null | undefined,
    page: number,
    keyword: string,
  ) => tenantQueryKey(tenantId, 'app-member-candidates', page, keyword),
} as const;
