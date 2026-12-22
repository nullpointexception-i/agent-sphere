import { API_PATHS } from '@/constants/endpoints';
import type { TimelinePage } from '@/models/timeline';
import { request, type RequestOptions } from '../http';
import type { PageResult } from './types';

export interface ProjectVO {
  id: number;
  projectKey: string;
  name: string;
  description?: string;
  ownerUserId?: number;
  ownerName?: string;
  status?: string;
  startDate?: string;
  endDate?: string;
  requirementSeq?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProjectMemberVO {
  id: number;
  projectId: number;
  userId: number;
  displayName?: string;
  memberRole: string;
  joinedAt?: string;
}

export interface RequirementVO {
  id: number;
  projectId: number;
  projectName?: string;
  requirementKey: string;
  title: string;
  description?: string;
  status: string;
  priority?: number;
  ownerUserId?: number;
  ownerName?: string;
  assigneeUserId?: number;
  assigneeName?: string;
  startDate?: string;
  dueDate?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RequirementAttachmentVO {
  fileKey: string;
  fileName?: string;
  contentType?: string;
  sizeBytes?: number;
}

export interface RequirementCommentMentionVO {
  id: number;
  mentionType: string;
  targetUserId?: number;
  targetUserName?: string;
  targetAgentId?: number;
  targetAgentName?: string;
  status?: string;
  errorMessage?: string;
}

export interface RequirementCommentVO {
  id: number;
  requirementId: number;
  userId: number;
  userName?: string;
  authorType?: string;
  authorName?: string;
  parentCommentId?: number;
  content: string;
  attachments?: RequirementAttachmentVO[];
  mentions?: RequirementCommentMentionVO[];
  createdAt?: string;
}

export interface CommentMentionInput {
  mentionType: 'USER' | 'AVATAR';
  targetUserId?: number;
  targetAgentId?: number;
}

export interface RequirementActivityVO {
  id: number;
  requirementId: number;
  actorUserId?: number;
  activityType: string;
  fromValue?: string;
  toValue?: string;
  createdAt?: string;
}

export interface ProjectAssistantSessionVO {
  sessionId: number;
  canonicalSessionId: number;
  threadId: number;
  instanceId: number;
  projectId: number;
}

export interface ProjectAssistantInboxVO {
  clarificationId: string;
  runId: number;
  sessionId: number;
  projectId: number;
  projectName?: string;
  requirementId?: number;
  requirementKey?: string;
  title: string;
  type: string;
  multiple?: boolean;
  options?: string;
  description?: string;
  requesterUserId?: number;
  requesterName?: string;
  expiresAt?: string;
  createdAt?: string;
}

export interface ProjectAssistantAvatarVO {
  agentId: number;
  name: string;
  ownerUserId?: number;
  ownerName?: string;
  publicVisible?: boolean;
  ownedByRequester?: boolean;
  status?: string;
  agentType?: string;
  deviceConnectionId?: number;
}

export interface ProjectAssistantSettingsVO {
  projectId: number;
  autoAnalyze?: boolean;
}

export interface ProjectContextEventVO {
  id: number;
  projectId: number;
  requirementId?: number;
  eventType: string;
  summary: string;
  sourceSessionId?: number;
  canonicalSessionId?: number;
  actorUserId?: number;
  createdAt?: string;
}

export interface ProjectBaselineVO {
  projectId: number;
  autoAnalyze: boolean;
  pendingEvents: number;
  runningBatches: number;
  lastBatchStatus?: string;
  lastBatchAt?: string;
  lastBatchError?: string;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
  startDate?: string;
  endDate?: string;
}

export interface CreateRequirementInput {
  title: string;
  description?: string;
  priority?: number;
  assigneeUserId?: number;
  startDate?: string;
  dueDate?: string;
}

export const projectApi = {
  page(params: { keyword?: string; page?: number; pageSize?: number } = {}) {
    return request<PageResult<ProjectVO>>(API_PATHS.PROJECT_PROJECTS, {
      method: 'GET',
      params,
    });
  },
  detail(id: number) {
    return request<ProjectVO>(API_PATHS.PROJECT_DETAIL(id), {
      method: 'GET',
    });
  },
  create(data: CreateProjectInput) {
    return request<number>(API_PATHS.PROJECT_PROJECTS, {
      method: 'POST',
      data,
    });
  },
  update(id: number, data: Partial<CreateProjectInput>) {
    return request<void>(API_PATHS.PROJECT_DETAIL(id), {
      method: 'PUT',
      data,
    });
  },
  archive(id: number) {
    return request<void>(API_PATHS.PROJECT_ARCHIVE(id), {
      method: 'POST',
    });
  },
  remove(id: number) {
    return request<void>(API_PATHS.PROJECT_DETAIL(id), {
      method: 'DELETE',
    });
  },
  members(id: number) {
    return request<ProjectMemberVO[]>(
      API_PATHS.PROJECT_MEMBERS(id),
      { method: 'GET' },
    );
  },
  addMember(id: number, userId: number, memberRole?: string) {
    return request<void>(API_PATHS.PROJECT_MEMBERS(id), {
      method: 'POST',
      data: { userId, memberRole },
    });
  },
  removeMember(id: number, userId: number) {
    return request<void>(
      API_PATHS.PROJECT_MEMBER(id, userId),
      { method: 'DELETE' },
    );
  },
  updateRequirement(
    id: number,
    data: {
      title?: string;
      description?: string;
      priority?: number;
      assigneeUserId?: number;
      startDate?: string;
      dueDate?: string;
    },
  ) {
    return request<void>(API_PATHS.PROJECT_REQUIREMENT_DETAIL(id), {
      method: 'PUT',
      data,
    });
  },
  requirements(
    projectId: number,
    params: { status?: string; page?: number; pageSize?: number } = {},
  ) {
    return request<PageResult<RequirementVO>>(
      API_PATHS.PROJECT_REQUIREMENTS(projectId),
      { method: 'GET', params },
    );
  },
  requirementPage(
    params: {
      projectId?: number;
      status?: string;
      keyword?: string;
      page?: number;
      pageSize?: number;
    } = {},
  ) {
    return request<PageResult<RequirementVO>>(API_PATHS.PROJECT_REQUIREMENT_PAGE, {
      method: 'GET',
      params,
    });
  },
  createRequirement(projectId: number, data: CreateRequirementInput) {
    return request<number>(
      API_PATHS.PROJECT_REQUIREMENTS(projectId),
      { method: 'POST', data },
    );
  },
  requirement(id: number) {
    return request<RequirementVO>(API_PATHS.PROJECT_REQUIREMENT_DETAIL(id), {
      method: 'GET',
    });
  },
  changeRequirementStatus(id: number, status: string) {
    return request<void>(API_PATHS.PROJECT_REQUIREMENT_STATUS(id), {
      method: 'PATCH',
      data: { status },
    });
  },
  requirementActivities(id: number) {
    return request<RequirementActivityVO[]>(
      API_PATHS.PROJECT_REQUIREMENT_ACTIVITIES(id),
      { method: 'GET' },
    );
  },
  requirementComments(id: number) {
    return request<RequirementCommentVO[]>(
      API_PATHS.PROJECT_REQUIREMENT_COMMENTS(id),
      { method: 'GET' },
    );
  },
  addRequirementComment(
    id: number,
    content: string,
    attachments?: RequirementAttachmentVO[],
    mentions?: CommentMentionInput[],
  ) {
    return request<RequirementCommentVO>(
      API_PATHS.PROJECT_REQUIREMENT_COMMENTS(id),
      { method: 'POST', data: { content, attachments, mentions } },
    );
  },
};

export const projectAssistantApi = {
  session(projectId: number) {
    return request<ProjectAssistantSessionVO>(
      API_PATHS.PROJECT_ASSISTANT_SESSION(projectId),
      { method: 'POST' },
    );
  },
  inbox() {
    return request<ProjectAssistantInboxVO[]>(
      API_PATHS.PROJECT_ASSISTANT_INBOX,
      { method: 'GET' },
    );
  },
  answer(clarificationId: string, response: string) {
    return request<void>(
      API_PATHS.PROJECT_ASSISTANT_CLARIFICATION(clarificationId),
      { method: 'POST', data: { response } },
    );
  },
  settings(projectId: number) {
    return request<ProjectAssistantSettingsVO>(
      API_PATHS.PROJECT_ASSISTANT_SETTINGS(projectId),
      { method: 'GET' },
    );
  },
  updateSettings(projectId: number, autoAnalyze: boolean) {
    return request<void>(
      API_PATHS.PROJECT_ASSISTANT_SETTINGS(projectId),
      { method: 'PUT', data: { autoAnalyze } },
    );
  },
  avatars(projectId: number) {
    return request<ProjectAssistantAvatarVO[]>(
      API_PATHS.PROJECT_ASSISTANT_AVATARS(projectId),
      { method: 'GET' },
    );
  },
  analyze(projectId: number, requirementId?: number) {
    return request<{ sessionId: number; runId: number }>(
      API_PATHS.PROJECT_ASSISTANT_ANALYZE(projectId),
      { method: 'POST', params: { requirementId } },
    );
  },
  baseline(projectId: number) {
    return request<ProjectBaselineVO>(
      API_PATHS.PROJECT_ASSISTANT_BASELINE(projectId),
      { method: 'GET' },
    );
  },
  baselineSession(projectId: number, options?: RequestOptions) {
    return request<ProjectAssistantSessionVO | null>(
      API_PATHS.PROJECT_ASSISTANT_BASELINE_SESSION(projectId),
      { ...options, method: 'GET' },
    );
  },
  baselineSessionTimeline(
    projectId: number,
    params: { beforeSeq?: number; afterSeq?: number; limit?: number } = {},
    options?: RequestOptions,
  ) {
    return request<TimelinePage>(
      API_PATHS.PROJECT_ASSISTANT_BASELINE_SESSION_TIMELINE(projectId),
      { ...options, params },
    );
  },
  analyzeBaseline(projectId: number, requirementId?: number) {
    return request<{ sessionId: number; runId: number }>(
      API_PATHS.PROJECT_ASSISTANT_BASELINE_ANALYZE(projectId),
      { method: 'POST', params: { requirementId } },
    );
  },
  context(projectId: number, limit = 30) {
    return request<ProjectContextEventVO[]>(
      API_PATHS.PROJECT_ASSISTANT_CONTEXT(projectId),
      { method: 'GET', params: { limit } },
    );
  },
};

