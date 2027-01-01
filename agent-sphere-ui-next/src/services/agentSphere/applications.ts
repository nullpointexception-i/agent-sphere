import { API_PATHS } from '@/constants/endpoints';
import { request } from '../http';
import type { PageResult } from './types';

export interface ApplicationPageParams {
  page: number;
  pageSize: number;
  keyword?: string;
}

export interface ApplicationManagePageParams {
  page: number;
  pageSize: number;
  keyword?: string;
  appType?: string;
  status?: string;
  ownerScope?: string;
  ownerUserId?: number;
  includeSystem?: boolean;
}

const SCENE_INSTANCE_PATH = 'instance';
const SCENE_INSTANCE_CANDIDATES_PATH = 'candidates';
const SCENE_INSTANCE_TEMPLATE_PATH = 'template';
const SCENE_INSTANCE_REPAIR_PATH = 'repair';

export const applicationSceneInstancePath = (
  appId: number,
  sceneId: number,
) =>
  `${API_PATHS.APPLICATION_MANAGE_SCENES(appId)}/${sceneId}/${SCENE_INSTANCE_PATH}`;

export const applicationSceneInstanceCandidatesPath = (
  appId: number,
  sceneId: number,
) =>
  `${applicationSceneInstancePath(appId, sceneId)}/${SCENE_INSTANCE_CANDIDATES_PATH}`;

export const applicationSceneInstanceTemplatePath = (
  appId: number,
  sceneId: number,
) =>
  `${applicationSceneInstancePath(appId, sceneId)}/${SCENE_INSTANCE_TEMPLATE_PATH}`;

export const applicationSceneInstanceRepairPath = (
  appId: number,
  sceneId: number,
) =>
  `${applicationSceneInstancePath(appId, sceneId)}/${SCENE_INSTANCE_REPAIR_PATH}`;

export const applicationApi = {
  listApps: (params: ApplicationPageParams) =>
    request<PageResult<any>>(API_PATHS.APPLICATIONS, { params }),
  detail: (id: number) => request<any>(API_PATHS.APPLICATION_DETAIL(id)),
  createApp: (data: Record<string, unknown>) =>
    request<number>(API_PATHS.APPLICATIONS, { method: 'POST', data }),
  updateApp: (id: number, data: Record<string, unknown>) =>
    request<void>(API_PATHS.APPLICATION_DETAIL(id), { method: 'PUT', data }),
  deleteApp: (id: number) =>
    request<void>(API_PATHS.APPLICATION_DETAIL(id), { method: 'DELETE' }),
  scenes: (appId: number) =>
    request<any[]>(API_PATHS.APPLICATION_SCENES(appId)),
  createScene: (appId: number, data: Record<string, unknown>) =>
    request<number>(API_PATHS.APPLICATION_SCENES(appId), {
      method: 'POST',
      data,
    }),
  sceneDetail: (sceneId: number) =>
    request<any>(API_PATHS.APPLICATION_SCENE_DETAIL(sceneId)),
  sceneInstance: (sceneId: number) =>
    request<any>(API_PATHS.APPLICATION_SCENE_INSTANCE(sceneId)),
  sceneSessions: (
    sceneId: number,
    params: { page: number; pageSize: number; keyword?: string },
  ) =>
    request<PageResult<any>>(API_PATHS.APPLICATION_SCENE_SESSIONS(sceneId), {
      params,
    }),
  createSceneChatSession: (sceneId: number) =>
    request<{ sessionId: number }>(
      API_PATHS.APPLICATION_SCENE_CHAT_SESSION(sceneId),
      {
        method: 'POST',
      },
    ),
  ensureSceneTrainingSession: (sceneId: number) =>
    request<any>(API_PATHS.APPLICATION_SCENE_TRAINING_SESSIONS(sceneId), {
      method: 'POST',
    }),
  sendSceneTrainingMessage: (
    sceneId: number,
    sessionId: number,
    data: {
      message: string;
      runMode?: string;
      modelRouteId?: number;
      reasoningEffort?: string;
    },
  ) =>
    request<any>(
      API_PATHS.APPLICATION_SCENE_TRAINING_MESSAGES(sceneId, sessionId),
      { method: 'POST', data },
    ),
  resetSceneTrainingSession: (sceneId: number, sessionId: number) =>
    request<void>(
      API_PATHS.APPLICATION_SCENE_TRAINING_RESET(sceneId, sessionId),
      { method: 'POST' },
    ),
  createSceneRun: (sceneId: number, data: Record<string, unknown>) =>
    request<any>(API_PATHS.APPLICATION_SCENE_RUNS(sceneId), {
      method: 'POST',
      data,
    }),
  runs: (params: {
    applicationId?: number;
    sceneId?: number;
    page: number;
    pageSize: number;
  }) => request<PageResult<any>>(API_PATHS.APPLICATION_RUNS, { params }),
  cancelRun: (id: number) =>
    request<any>(API_PATHS.APPLICATION_RUN_CANCEL(id), { method: 'POST' }),
  resumeRun: (id: number) =>
    request<any>(API_PATHS.APPLICATION_RUN_RESUME(id), { method: 'POST' }),
  members: (appId: number) =>
    request<any[]>(API_PATHS.APPLICATION_MEMBERS(appId)),

  manageApps: (params: ApplicationManagePageParams) =>
    request<PageResult<any>>(API_PATHS.APPLICATION_MANAGE_APPS, { params }),
  manageDetail: (id: number) =>
    request<any>(API_PATHS.APPLICATION_MANAGE_DETAIL(id)),
  manageCreate: (data: Record<string, unknown>) =>
    request<number>(API_PATHS.APPLICATION_MANAGE_APPS, { method: 'POST', data }),
  manageUpdate: (id: number, data: Record<string, unknown>) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_DETAIL(id), {
      method: 'PUT',
      data,
    }),
  manageSetStatus: (id: number, status: string) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_STATUS(id), {
      method: 'PATCH',
      data: { status },
    }),
  manageDelete: (id: number) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_DETAIL(id), {
      method: 'DELETE',
    }),
  manageMembers: (appId: number) =>
    request<any[]>(API_PATHS.APPLICATION_MANAGE_MEMBERS(appId)),
  manageAddMember: (
    appId: number,
    data: { userId: number; memberRole?: string },
  ) =>
    request<any>(API_PATHS.APPLICATION_MANAGE_MEMBERS(appId), {
      method: 'POST',
      data,
    }),
  manageUpdateMember: (appId: number, userId: number, memberRole: string) =>
    request<any>(API_PATHS.APPLICATION_MANAGE_MEMBER(appId, userId), {
      method: 'PATCH',
      data: { memberRole },
    }),
  manageRemoveMember: (appId: number, userId: number) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_MEMBER(appId, userId), {
      method: 'DELETE',
    }),
  manageScenes: (appId: number, includeDisabled = true) =>
    request<any[]>(API_PATHS.APPLICATION_MANAGE_SCENES(appId), {
      params: { includeDisabled },
    }),
  manageCreateScene: (appId: number, data: Record<string, unknown>) =>
    request<number>(API_PATHS.APPLICATION_MANAGE_SCENES(appId), {
      method: 'POST',
      data,
    }),
  manageUpdateScene: (sceneId: number, data: Record<string, unknown>) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_SCENE_DETAIL(sceneId), {
      method: 'PUT',
      data,
    }),
  manageSetSceneStatus: (sceneId: number, status: string) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_SCENE_STATUS(sceneId), {
      method: 'PATCH',
      data: { status },
    }),
  manageDeleteScene: (sceneId: number) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_SCENE_DETAIL(sceneId), {
      method: 'DELETE',
    }),
  validateSceneDraft: (
    appId: number,
    data: { sceneType?: string; config?: string },
  ) =>
    request<any>(API_PATHS.APPLICATION_MANAGE_SCENE_VALIDATE_DRAFT(appId), {
      method: 'POST',
      data,
    }),
  manageRuns: (params: {
    applicationId?: number;
    sceneId?: number;
    page: number;
    pageSize: number;
  }) => request<PageResult<any>>(API_PATHS.APPLICATION_MANAGE_RUNS, { params }),
  memberRoles: () =>
    request<string[]>(API_PATHS.APPLICATION_MANAGE_MEMBER_ROLES),
  manageSceneInstance: (appId: number, sceneId: number) =>
    request<any>(applicationSceneInstancePath(appId, sceneId)),
  manageSceneInstanceCandidates: (appId: number, sceneId: number) =>
    request<any[]>(applicationSceneInstanceCandidatesPath(appId, sceneId)),
  manageBindSceneInstance: (
    appId: number,
    sceneId: number,
    instanceId: number,
  ) =>
    request<any>(applicationSceneInstancePath(appId, sceneId), {
      method: 'PUT',
      data: { instanceId },
    }),
  manageSaveSceneInstanceTemplate: (
    appId: number,
    sceneId: number,
    data: {
      systemPrompt?: string;
      capabilitySpecs?: string;
      instanceConfig?: string;
      templateInstanceId?: number | null;
    },
  ) =>
    request<any>(applicationSceneInstanceTemplatePath(appId, sceneId), {
      method: 'PUT',
      data,
    }),
  manageRepairSceneInstance: (appId: number, sceneId: number) =>
    request<any>(applicationSceneInstanceRepairPath(appId, sceneId), {
      method: 'POST',
    }),
};

export interface ApplicationSigningInput {
  enabled: boolean;
  revision: number;
  hmacSecret?: string;
}

export interface ApplicationSigning
  extends Pick<ApplicationSigningInput, 'enabled' | 'revision'> {
  serviceName: string;
  tenantId: number;
  credentialsConfigured: boolean;
  encryptionAvailable: boolean;
}

const signingBasePath = (appId: number) => `${API_PATHS.APPLICATION_MANAGE_DETAIL(appId)}/signing`;
export const signingApi = {
  reveal: (appId: number, credential: 'HMAC', revision: number) =>
    request<{ value: string }>(`${signingBasePath(appId)}/credentials/${credential}/reveal`, { method: 'POST', params: { revision } }),
  get: (appId: number) =>
    request<ApplicationSigning>(signingBasePath(appId), { method: 'GET' }),
  save: (appId: number, data: ApplicationSigningInput) =>
    request<ApplicationSigning>(signingBasePath(appId), { method: 'PUT', data }),
};
