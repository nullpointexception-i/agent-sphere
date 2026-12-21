import { API_PATHS } from '@/constants/endpoints';
import { request } from '../http';
import type { PageResult } from './types';

export interface ApplicationPageParams {
  page: number;
  pageSize: number;
  keyword?: string;
  ownerScope?: string;
}

export const applicationApi = {
  listApps: (params: ApplicationPageParams) =>
    request<PageResult<any>>(API_PATHS.APPLICATIONS, { params }),
  detail: (id: number) => request<any>(API_PATHS.APPLICATION_DETAIL(id)),
  createApp: (data: Record<string, unknown>) =>
    request<number>(API_PATHS.APPLICATIONS, { method: 'POST', data }),
  updateApp: (id: number, data: Record<string, unknown>) =>
    request<void>(API_PATHS.APPLICATION_DETAIL(id), { method: 'PUT', data }),
  deleteApp: (id: number) => request<void>(API_PATHS.APPLICATION_DETAIL(id), { method: 'DELETE' }),
  scenes: (appId: number) => request<any[]>(API_PATHS.APPLICATION_SCENES(appId)),
  createScene: (appId: number, data: Record<string, unknown>) =>
    request<number>(API_PATHS.APPLICATION_SCENES(appId), { method: 'POST', data }),
  createSceneChatSession: (sceneId: number) =>
    request<{ sessionId: number }>(API_PATHS.APPLICATION_SCENE_CHAT_SESSION(sceneId), {
      method: 'POST',
    }),
  createSceneRun: (sceneId: number, data: Record<string, unknown>) =>
    request<any>(API_PATHS.APPLICATION_SCENE_RUNS(sceneId), { method: 'POST', data }),
  runs: (params: { applicationId?: number; sceneId?: number; page: number; pageSize: number }) =>
    request<PageResult<any>>(API_PATHS.APPLICATION_RUNS, { params }),
  cancelRun: (id: number) => request<any>(API_PATHS.APPLICATION_RUN_CANCEL(id), { method: 'POST' }),
  resumeRun: (id: number) => request<any>(API_PATHS.APPLICATION_RUN_RESUME(id), { method: 'POST' }),
  members: (appId: number) => request<any[]>(API_PATHS.APPLICATION_MEMBERS(appId)),

  manageApps: (params: {
    page: number;
    pageSize: number;
    keyword?: string;
    appType?: string;
    status?: string;
    visibility?: string;
    ownerScope?: string;
    includeSystem?: boolean;
  }) => request<PageResult<any>>(API_PATHS.APPLICATION_MANAGE_APPS, { params }),
  manageDetail: (id: number) => request<any>(API_PATHS.APPLICATION_MANAGE_DETAIL(id)),
  manageCreate: (data: Record<string, unknown>) =>
    request<number>(API_PATHS.APPLICATION_MANAGE_APPS, { method: 'POST', data }),
  manageUpdate: (id: number, data: Record<string, unknown>) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_DETAIL(id), { method: 'PUT', data }),
  manageSetStatus: (id: number, status: string) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_STATUS(id), { method: 'PATCH', data: { status } }),
  manageDelete: (id: number) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_DETAIL(id), { method: 'DELETE' }),
  manageMembers: (appId: number) => request<any[]>(API_PATHS.APPLICATION_MANAGE_MEMBERS(appId)),
  manageAddMember: (appId: number, data: { userId: number; memberRole?: string }) =>
    request<any>(API_PATHS.APPLICATION_MANAGE_MEMBERS(appId), { method: 'POST', data }),
  manageUpdateMember: (appId: number, userId: number, memberRole: string) =>
    request<any>(API_PATHS.APPLICATION_MANAGE_MEMBER(appId, userId), {
      method: 'PATCH',
      data: { memberRole },
    }),
  manageRemoveMember: (appId: number, userId: number) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_MEMBER(appId, userId), { method: 'DELETE' }),
  manageScenes: (appId: number, includeDisabled = true) =>
    request<any[]>(API_PATHS.APPLICATION_MANAGE_SCENES(appId), {
      params: { includeDisabled },
    }),
  manageCreateScene: (appId: number, data: Record<string, unknown>) =>
    request<number>(API_PATHS.APPLICATION_MANAGE_SCENES(appId), { method: 'POST', data }),
  manageUpdateScene: (sceneId: number, data: Record<string, unknown>) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_SCENE_DETAIL(sceneId), { method: 'PUT', data }),
  manageSetSceneStatus: (sceneId: number, status: string) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_SCENE_STATUS(sceneId), {
      method: 'PATCH',
      data: { status },
    }),
  manageDeleteScene: (sceneId: number) =>
    request<void>(API_PATHS.APPLICATION_MANAGE_SCENE_DETAIL(sceneId), { method: 'DELETE' }),
  validateSceneDraft: (appId: number, data: { sceneType?: string; config?: string }) =>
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
  memberRoles: () => request<string[]>(API_PATHS.APPLICATION_MANAGE_MEMBER_ROLES),
};
