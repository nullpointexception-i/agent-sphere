export interface ApplicationVO {
  id: number;
  appKey: string;
  name?: string;
  nameKey?: string;
  description?: string;
  descriptionKey?: string;
  defaultLocale?: string;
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
  ownerScope?: string;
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
  sceneType?: string;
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

export interface ApplicationRunVO {
  id: number;
  applicationId: number;
  sceneId: number;
  triggerType?: string;
  triggerKey?: string;
  runMode?: string;
  status?: string;
  attempt?: number;
  errorMessage?: string;
  createdAt?: string;
  startedAt?: string;
  finishedAt?: string;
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

export interface ApplicationMemberCandidateVO {
  id: number;
  username?: string;
  displayName?: string;
  englishName?: string;
  avatar?: string;
  status?: string;
  roles?: string[];
}

export interface ApplicationSceneValidationVO {
  valid: boolean;
  errors?: string[];
  warnings?: string[];
  resolved?: Record<string, unknown>;
}

export interface ApplicationInstanceVO {
  id?: number | null;
  applicationId: number;
  sceneId: number;
  ownerScope?: string | null;
  ownerUserId?: number | null;
  instanceId?: number | null;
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

export interface ApplicationSceneSessionVO {
  id: number;
  title?: string | null;
  sceneId?: number | null;
  agentInstanceId?: number | null;
  agentInstanceName?: string | null;
  sessionType?: string | null;
  status?: string | null;
  summary?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  readOnly?: boolean | null;
}

export interface ApplicationTrainingSessionVO {
  sessionId: number;
  sceneId: number;
  instanceId: number;
  modelRouteId?: number | null;
  status?: string | null;
}

export interface ApplicationTrainingChatVO {
  runId?: number | null;
  status?: string | null;
}

export interface ApplicationInstanceRepairItemVO {
  applicationId: number;
  sceneId: number;
  instanceId?: number | null;
  status: string;
  message?: string | null;
}

export interface ApplicationInstanceCandidateVO {
  id: number;
  name?: string | null;
  ownerScope?: string | null;
  modelRouteId?: number | null;
  modelName?: string | null;
  providerName?: string | null;
  status?: string | null;
}

export interface ApplicationFormValues {
  appKey: string;
  name: string;
  description?: string;
  icon?: string;
  appType?: string;
  entryMode?: string;
  entryUrl?: string;
  activeRule?: string;
  ownerScope?: string;
  sortOrder?: number | null;
  status?: string;
  remark?: string;
  config?: string;
}

export interface ApplicationMcpConfigValues {
  key: string;
  serverUrl: string;
  serverType: string;
  authMode: string;
}

export interface ApplicationConfigFormValues {
  apiBase?: string;
  sceneId?: number | null;
  mcp?: ApplicationMcpConfigValues[];
}

export interface SceneFormValues {
  sceneKey: string;
  name?: string;
  description?: string;
  sceneType: string;
  sortOrder?: number | null;
  status?: string;
  remark?: string;
  config?: string;
}
