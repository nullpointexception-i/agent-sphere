import { request } from '@umijs/max';

import { API_BASE } from '@/constants/api';

const BASE = API_BASE;

export interface ApplicationVO {
  id: number;
  appKey: string;
  name?: string;
  nameKey?: string;
  description?: string;
  descriptionKey?: string;
  defaultLocale?: string;
  icon?: string;
  appType: 'SYSTEM' | 'CUSTOM' | 'EXTERNAL' | string;
  entryMode?: string;
  entryKey?: string;
  entryUrl?: string;
  activeRule?: string;
  appVersion?: string;
  compatibleAs?: string;
  allowedOrigins?: string;
  healthUrl?: string;
  visibility?: string;
  ownerUserId?: number;
  ownerName?: string;
  sortOrder?: number;
  status?: string;
  remark?: string;
  config?: string;
  sceneCount?: number;
  memberCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApplicationSceneVO {
  id: number;
  applicationId: number;
  sceneKey: string;
  name?: string;
  nameKey?: string;
  description?: string;
  descriptionKey?: string;
  sceneType: 'QA' | 'PERIODIC' | 'PAGE' | 'ACTION' | 'CHAT' | string;
  config?: string;
  welcome?: string;
  suggestions?: string[];
  contextScopes?: string[];
  sortOrder?: number;
  status?: string;
  remark?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApplicationInstanceVO {
  id: number;
  applicationId: number;
  sceneId: number;
  ownerScope: 'TENANT' | 'USER' | string;
  ownerUserId?: number | null;
  instanceId: number;
  instanceName?: string | null;
  instanceStatus?: string | null;
  modelRouteId?: number | null;
  modelName?: string | null;
  providerName?: string | null;
  status?: string | null;
  systemPrompt?: string | null;
  capabilitySpecs?: string | null;
  instanceConfig?: string | null;
  templateInstanceId?: number | null;
}

export interface ApplicationInstanceCandidateVO {
  id: number;
  name?: string | null;
  ownerScope: 'TENANT' | 'USER' | string;
  modelRouteId?: number | null;
  modelName?: string | null;
  providerName?: string | null;
  status?: string | null;
}

export interface ApplicationInstanceTemplateInput {
  systemPrompt?: string;
  capabilitySpecs?: string;
  instanceConfig?: string;
  templateInstanceId?: number | null;
}

export interface ApplicationInstanceRepairItemVO {
  applicationId: number;
  sceneId: number;
  instanceId?: number | null;
  status: 'REPAIRED' | 'SKIPPED' | 'FAILED' | string;
  message?: string | null;
}

export interface ApplicationMemberVO {
  id: number;
  applicationId: number;
  userId: number;
  displayName?: string;
  username?: string;
  memberRole?: string;
  createdAt?: string;
}

export interface ApplicationPage {
  records: ApplicationVO[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ApplicationRunVO {
  id: number;
  applicationId: number;
  sceneId: number;
  triggerType: string;
  runMode?: string;
  outputLocale?: string;
  status: string;
  attempt?: number;
  workItemId?: number;
  errorMessage?: string;
  createdAt?: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface CreateApplicationInput {
  appKey: string;
  name: string;
  nameKey?: string;
  description?: string;
  descriptionKey?: string;
  icon?: string;
  appType?: string;
  entryMode?: string;
  entryKey?: string;
  entryUrl?: string;
  activeRule?: string;
  appVersion?: string;
  compatibleAs?: string;
  allowedOrigins?: string;
  healthUrl?: string;
  visibility?: string;
  ownerUserId?: number;
  sortOrder?: number;
  status?: string;
  remark?: string;
  config?: string;
}

export interface ApplicationSceneInput {
  sceneKey: string;
  name?: string;
  nameKey?: string;
  description?: string;
  descriptionKey?: string;
  sceneType: string;
  config?: string;
  sortOrder?: number;
  status?: string;
  remark?: string;
}

export interface ApplicationSceneValidation {
  valid: boolean;
  errors: string[];
  warnings: string[];
  resolved: Record<string, unknown>;
}

export const applicationApi = {
  page(params: { keyword?: string; page?: number; pageSize?: number } = {}) {
    return request<ApplicationPage>(`${BASE}/application/apps`, {
      method: 'GET',
      params,
    });
  },
  detail(id: number) {
    return request<ApplicationVO>(`${BASE}/application/apps/${id}`, {
      method: 'GET',
    });
  },
  scenes(id: number) {
    return request<ApplicationSceneVO[]>(
      `${BASE}/application/apps/${id}/scenes`,
      { method: 'GET' },
    );
  },
  create(data: CreateApplicationInput) {
    return request<number>(`${BASE}/application/apps`, {
      method: 'POST',
      data,
    });
  },
  disable(id: number) {
    return request<void>(`${BASE}/application/apps/${id}`, {
      method: 'DELETE',
    });
  },
  members(id: number) {
    return request<ApplicationMemberVO[]>(
      `${BASE}/application/apps/${id}/members`,
      { method: 'GET' },
    );
  },
  addMember(id: number, userId: number, memberRole?: string) {
    return request<void>(`${BASE}/application/apps/${id}/members`, {
      method: 'POST',
      data: { userId, memberRole },
    });
  },
  removeMember(id: number, userId: number) {
    return request<void>(
      `${BASE}/application/apps/${id}/members/${userId}`,
      { method: 'DELETE' },
    );
  },
  chatSession(sceneId: number) {
    return request<{ sessionId: number }>(
      `${BASE}/application/apps/scenes/${sceneId}/chat-session`,
      { method: 'POST' },
    );
  },
  triggerRun(
    sceneId: number,
    data: {
      triggerType: string;
      triggerKey?: string;
      clientRequestId?: string;
      runMode?: string;
      input?: Record<string, unknown>;
    },
  ) {
    return request<ApplicationRunVO>(
      `${BASE}/application/apps/scenes/${sceneId}/runs`,
      { method: 'POST', data },
    );
  },
  runs(params: {
    applicationId?: number;
    sceneId?: number;
    page?: number;
    pageSize?: number;
  }) {
    return request<{
      records: ApplicationRunVO[];
      total: number;
      page: number;
      pageSize: number;
    }>(`${BASE}/application/apps/runs`, { params });
  },
  resumeRun(id: number) {
    return request<ApplicationRunVO>(`${BASE}/application/apps/runs/${id}/resume`, {
      method: 'POST',
    });
  },
  cancelRun(id: number) {
    return request<void>(`${BASE}/application/apps/runs/${id}/cancel`, {
      method: 'POST',
    });
  },
};

export const applicationManageApi = {
  page(params: {
    keyword?: string;
    appType?: string;
    status?: string;
    visibility?: string;
    ownerUserId?: number;
    includeSystem?: boolean;
    page?: number;
    pageSize?: number;
  }) {
    return request<ApplicationPage>(`${BASE}/application/manage/apps`, {
      method: 'GET',
      params,
    });
  },
  detail(id: number) {
    return request<ApplicationVO>(`${BASE}/application/manage/apps/${id}`, {
      method: 'GET',
    });
  },
  create(data: CreateApplicationInput) {
    return request<number>(`${BASE}/application/manage/apps`, {
      method: 'POST',
      data,
    });
  },
  update(id: number, data: CreateApplicationInput) {
    return request<void>(`${BASE}/application/manage/apps/${id}`, {
      method: 'PUT',
      data,
    });
  },
  changeStatus(id: number, status: string) {
    return request<void>(`${BASE}/application/manage/apps/${id}/status`, {
      method: 'PATCH',
      data: { status },
    });
  },
  remove(id: number) {
    return request<void>(`${BASE}/application/manage/apps/${id}`, {
      method: 'DELETE',
    });
  },
  members(id: number) {
    return request<ApplicationMemberVO[]>(
      `${BASE}/application/manage/apps/${id}/members`,
      { method: 'GET' },
    );
  },
  memberRoles() {
    return request<string[]>(`${BASE}/application/manage/members/roles`, {
      method: 'GET',
    });
  },
  addMember(id: number, userId: number, memberRole?: string) {
    return request<void>(`${BASE}/application/manage/apps/${id}/members`, {
      method: 'POST',
      data: { userId, memberRole },
    });
  },
  updateMemberRole(id: number, userId: number, memberRole: string) {
    return request<void>(
      `${BASE}/application/manage/apps/${id}/members/${userId}`,
      { method: 'PATCH', data: { memberRole } },
    );
  },
  removeMember(id: number, userId: number) {
    return request<void>(
      `${BASE}/application/manage/apps/${id}/members/${userId}`,
      { method: 'DELETE' },
    );
  },
  scenes(id: number, includeDisabled = true) {
    return request<ApplicationSceneVO[]>(
      `${BASE}/application/manage/apps/${id}/scenes`,
      { method: 'GET', params: { includeDisabled } },
    );
  },
  createScene(id: number, data: ApplicationSceneInput) {
    return request<number>(`${BASE}/application/manage/apps/${id}/scenes`, {
      method: 'POST',
      data,
    });
  },
  updateScene(sceneId: number, data: ApplicationSceneInput) {
    return request<void>(`${BASE}/application/manage/scenes/${sceneId}`, {
      method: 'PUT',
      data,
    });
  },
  changeSceneStatus(sceneId: number, status: string) {
    return request<void>(
      `${BASE}/application/manage/scenes/${sceneId}/status`,
      { method: 'PATCH', data: { status } },
    );
  },
  removeScene(sceneId: number) {
    return request<void>(`${BASE}/application/manage/scenes/${sceneId}`, {
      method: 'DELETE',
    });
  },
  validateNewScene(
    applicationId: number,
    data: { sceneType?: string; config?: string },
  ) {
    return request<ApplicationSceneValidation>(
      `${BASE}/application/manage/apps/${applicationId}/scenes/validate`,
      { method: 'POST', data },
    );
  },
  validateScene(
    sceneId: number,
    data: { sceneType?: string; config?: string },
  ) {
    return request<ApplicationSceneValidation>(
      `${BASE}/application/manage/scenes/${sceneId}/validate`,
      { method: 'POST', data },
    );
  },
  sceneInstance(appId: number, sceneId: number) {
    return request<ApplicationInstanceVO | null>(
      `${BASE}/application/manage/apps/${appId}/scenes/${sceneId}/instance`,
      { method: 'GET' },
    );
  },
  sceneInstanceCandidates(appId: number, sceneId: number) {
    return request<ApplicationInstanceCandidateVO[]>(
      `${BASE}/application/manage/apps/${appId}/scenes/${sceneId}/instance/candidates`,
      { method: 'GET' },
    );
  },
  bindSceneInstance(appId: number, sceneId: number, instanceId: number) {
    return request<ApplicationInstanceVO>(
      `${BASE}/application/manage/apps/${appId}/scenes/${sceneId}/instance`,
      { method: 'PUT', data: { instanceId } },
    );
  },
  saveSceneInstanceTemplate(
    appId: number,
    sceneId: number,
    data: ApplicationInstanceTemplateInput,
  ) {
    return request<ApplicationInstanceVO>(
      `${BASE}/application/manage/apps/${appId}/scenes/${sceneId}/instance/template`,
      { method: 'PUT', data },
    );
  },
  repairSceneInstance(appId: number, sceneId: number) {
    return request<ApplicationInstanceRepairItemVO>(
      `${BASE}/application/manage/apps/${appId}/scenes/${sceneId}/instance/repair`,
      { method: 'POST' },
    );
  },
  repairInstances(dryRun = true) {
    return request<ApplicationInstanceRepairItemVO[]>(
      `${BASE}/application/manage/instances/repair`,
      { method: 'POST', params: { dryRun } },
    );
  },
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

const signingBasePath = (appId: number) => `${BASE}/application/manage/apps/${appId}/signing`;
export const signingApi = {
  reveal: (appId: number, credential: 'HMAC', revision: number) =>
    request<{ value: string }>(`${signingBasePath(appId)}/credentials/${credential}/reveal`, { method: 'POST', params: { revision } }),
  get: (appId: number) =>
    request<ApplicationSigning>(signingBasePath(appId), { method: 'GET' }),
  save: (appId: number, data: ApplicationSigningInput) =>
    request<ApplicationSigning>(signingBasePath(appId), { method: 'PUT', data, skipErrorHandler: true }),
};
