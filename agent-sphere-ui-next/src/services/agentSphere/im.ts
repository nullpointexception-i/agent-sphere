import { API_PATHS } from '@/constants/endpoints';
import type { TimelinePage } from '@/models/timeline';
import { request, type RequestOptions } from '../http';
import type { PageParams, PageResult } from './types';

export interface ConversationPage {
  pinned: any[];
  rows: any[];
  hasMore: boolean;
  nextCursor?: string;
}

export interface MessagePage {
  rows: any[];
  hasMore: boolean;
  nextBeforeSeq?: number;
  nextAfterSeq?: number;
}

export const imApi = {
  conversations: (params: { limit?: number; cursor?: string; type?: string } = {}) =>
    request<ConversationPage>(API_PATHS.IM_CONVERSATIONS, { params }),
  conversation: (id: number) => request<any>(API_PATHS.IM_CONVERSATION_DETAIL(id)),
  updateConversation: (
    id: number,
    patch: { title?: string; purpose?: string },
  ) =>
    request<any>(API_PATHS.IM_CONVERSATION_DETAIL(id), {
      method: 'PATCH',
      params: patch,
    }),
  createConversation: (data: {
    type: 'DM' | 'GROUP';
    title?: string;
    purpose?: string;
    participantUserIds?: number[];
    gateConfig?: string;
  }) => request<any>(API_PATHS.IM_CONVERSATIONS, { method: 'POST', data }),
  createAgentDm: (agentId: number) =>
    request<any>(API_PATHS.IM_CONVERSATION_AGENT_DM, {
      method: 'POST',
      data: { agentId },
    }),
  ensureEntityConversation: (data: {
    bizType: string;
    bizId: number;
    bizPurpose: string;
  }) =>
    request<any>(API_PATHS.IM_CONVERSATION_ENTITY, {
      method: 'POST',
      data,
    }),
  participants: (id: number) => request<any[]>(API_PATHS.IM_CONVERSATION_PARTICIPANTS(id)),
  agents: (id: number) => request<any[]>(API_PATHS.IM_CONVERSATION_AGENTS(id)),
  addParticipant: (
    id: number,
    data: {
      participantType: string;
      participantId: number;
      role?: string;
      displayName?: string;
    },
  ) =>
    request<any>(API_PATHS.IM_CONVERSATION_PARTICIPANTS(id), {
      method: 'POST',
      data,
    }),
  removeParticipant: (id: number, participantId: number) =>
    request<void>(API_PATHS.IM_CONVERSATION_PARTICIPANT(id, participantId), {
      method: 'DELETE',
    }),
  updateParticipantRole: (id: number, participantId: number, role: string) =>
    request<any>(API_PATHS.IM_CONVERSATION_PARTICIPANT_ROLE(id, participantId), {
      method: 'PUT',
      data: { role },
    }),
  transferOwner: (id: number, userId: number) =>
    request<any>(API_PATHS.IM_CONVERSATION_OWNER(id), {
      method: 'PUT',
      data: { userId },
    }),
  updateInvitePolicy: (id: number, allowMemberInvite: boolean) =>
    request<any>(API_PATHS.IM_CONVERSATION_INVITE_POLICY(id), {
      method: 'PATCH',
      data: { allowMemberInvite },
    }),
  gateConfig: (id: number) =>
    request<any>(API_PATHS.IM_CONVERSATION_GATE_CONFIG(id)),
  updateGateConfig: (
    id: number,
    config: { trigger?: string; clarificationStrict?: boolean },
  ) =>
    request<any>(API_PATHS.IM_CONVERSATION_GATE_CONFIG(id), {
      method: 'PATCH',
      data: config,
    }),
  messages: (
    conversationId: number,
    params: { beforeSeq?: number; afterSeq?: number; limit?: number } = {},
  ) => request<MessagePage>(API_PATHS.IM_CONVERSATION_MESSAGE_PAGE(conversationId), { params }),
  sendMessage: (
    conversationId: number,
    payload: {
      clientMsgId?: string;
      type?: string;
      content?: Record<string, unknown>;
      replyToId?: number;
      mentions?: Array<{ type: 'USER' | 'AGENT'; id: number; name?: string }>;
    },
  ) =>
    request<any>(API_PATHS.IM_CONVERSATION_MESSAGES(conversationId), {
      method: 'POST',
      data: payload,
    }),
  editMessage: (conversationId: number, messageId: number, content: Record<string, unknown>) =>
    request<any>(API_PATHS.IM_CONVERSATION_MESSAGE_DETAIL(conversationId, messageId), {
      method: 'PUT',
      data: content,
    }),
  recallMessage: (conversationId: number, messageId: number) =>
    request<void>(API_PATHS.IM_CONVERSATION_MESSAGE_DETAIL(conversationId, messageId), {
      method: 'DELETE',
    }),
  deleteMessage: (conversationId: number, messageId: number) =>
    request<void>(API_PATHS.IM_CONVERSATION_MESSAGE_DETAIL(conversationId, messageId), {
      method: 'DELETE',
    }),
  markRead: (conversationId: number, lastReadSeq: number) =>
    request<void>(API_PATHS.IM_CONVERSATION_READ(conversationId), {
      method: 'POST',
      data: { lastReadSeq },
    }),
  setting: (conversationId: number) =>
    request<any>(API_PATHS.IM_CONVERSATION_SETTING(conversationId)),
  updateSetting: (
    conversationId: number,
    data: { pinned?: boolean; muted?: boolean; hidden?: boolean; remark?: string },
  ) =>
    request<any>(API_PATHS.IM_CONVERSATION_SETTING(conversationId), {
      method: 'PATCH',
      data,
    }),
  clearHistory: (conversationId: number) =>
    request<void>(API_PATHS.IM_CONVERSATION_CLEAR_HISTORY(conversationId), {
      method: 'POST',
    }),
  answerClarification: (
    conversationId: number,
    inputId: string,
    payload: { mode: string; selectedOptions?: string[]; text?: string },
  ) =>
    request<any>(
      API_PATHS.IM_CONVERSATION_CLARIFICATION_ANSWER(conversationId, inputId),
      { method: 'POST', data: payload },
    ),
  resolveSessionInputApproval: (
    conversationId: number,
    inputId: string,
    decisions: Array<{ callId: string; decision: string }>,
  ) =>
    request<void>(
      API_PATHS.IM_CONVERSATION_SESSION_INPUT_APPROVE(
        conversationId,
        inputId,
      ),
      { method: 'POST', data: { decisions } },
    ),
  hideConversation: (conversationId: number) =>
    request<void>(API_PATHS.IM_CONVERSATION_DETAIL(conversationId), {
      method: 'DELETE',
    }),
  groupRouterSession: (conversationId: number, options?: RequestOptions) =>
    request<any>(
      API_PATHS.IM_CONVERSATION_GROUP_ROUTER_SESSION(conversationId),
      options,
    ),
  groupRouterTimeline: (
    conversationId: number,
    params: WorkItemTimelineParams = {},
    options?: RequestOptions,
  ) =>
    request<TimelinePage>(
      API_PATHS.IM_CONVERSATION_GROUP_ROUTER_TIMELINE(conversationId),
      { ...options, params },
    ),
  runState: (conversationId: number) => request<any>(API_PATHS.IM_CONVERSATION_RUN(conversationId)),
  stopRun: (conversationId: number) =>
    request<void>(API_PATHS.IM_CONVERSATION_RUN_STOP(conversationId), { method: 'POST' }),
  uploadAttachment: (conversationId: number, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<{
      fileKey: string;
      fileName: string;
      contentType: string;
      sizeBytes: number;
      url: string;
    }>(API_PATHS.IM_ATTACHMENTS(conversationId), { method: 'POST', data: formData });
  },
};

export const workspaceApi = {
  contacts: (params: { page: number; size: number; keyword?: string }) =>
    request<any>(API_PATHS.WORKSPACE_CONTACTS_USERS, { params }),
};

export interface SuperAgentRecord {
  id: number;
  ownerUserId?: number;
  agentKey?: string;
  agentType?: string;
  deviceConnectionId?: number;
  name?: string;
  description?: string;
  publicVisible?: boolean;
  routerInstanceId?: number;
  workerInstanceId?: number;
  positionCode?: string;
  positionNameCn?: string;
  positionNameEn?: string;
  config?: string;
  status?: string;
  createdAt?: string;
}

export interface SuperAgentInstanceLite {
  id: number;
  name?: string;
  instanceRole?: string;
  status?: string;
  modelRouteId?: number;
  createdBy?: string;
}

export interface SuperAgentInstances {
  superAgentId: number;
  routerInstance?: SuperAgentInstanceLite | null;
  workerInstance?: SuperAgentInstanceLite | null;
}

export interface SuperAgentPublicRecord {
  id: number;
  ownerUserId?: number;
  agentType?: string;
  name?: string;
  description?: string;
  positionCode?: string;
  positionNameCn?: string;
  positionNameEn?: string;
  status?: string;
}

export interface TrainingSessionVO {
  sessionId: number;
  superAgentId: number;
  workerInstanceId: number;
  status?: string;
}

export interface WorkItem {
  id: number;
  superAgentId: number;
  threadId?: number | null;
  workerSessionId?: number | null;
  routerSessionId?: number | null;
  triggerEventId?: number | null;
  attempt?: number | null;
  title?: string | null;
  goal?: string | null;
  priority?: number | null;
  status?: string | null;
  summary?: string | null;
  lastProgressAt?: string | null;
  createdAt?: string | null;
}

export interface WorkItemTimelineParams {
  beforeSeq?: number;
  afterSeq?: number;
  limit?: number;
}

export interface PendingSuperAgentApproval {
  approvalId: string;
  sessionId?: number;
  runId?: number;
  sessionType?: string;
  superAgentId?: number;
  agentName?: string;
  workItemId?: number;
  sessionTitle?: string;
  createdAt?: string;
}

export const superAgentApi = {
  list: (limit: number) =>
    request<SuperAgentRecord[]>(API_PATHS.SUPER_AGENTS, {
      params: { limit },
    }),
  detail: (id: number) => request<SuperAgentRecord>(API_PATHS.SUPER_AGENT_DETAIL(id)),
  create: (data: {
    name: string;
    description?: string;
    positionCode: string;
    agentType?: string;
    deviceConnectionId?: number;
    config?: string;
  }) =>
    request<SuperAgentRecord>(API_PATHS.SUPER_AGENTS, {
      method: 'POST',
      data,
    }),
  update: (
    id: number,
    data: {
      name?: string;
      description?: string;
      positionCode?: string;
      config?: string;
    },
  ) =>
    request<SuperAgentRecord>(API_PATHS.SUPER_AGENT_DETAIL(id), {
      method: 'PATCH',
      data,
    }),
  pause: (id: number) =>
    request<SuperAgentRecord>(API_PATHS.SUPER_AGENT_PAUSE(id), {
      method: 'POST',
    }),
  resume: (id: number) =>
    request<SuperAgentRecord>(API_PATHS.SUPER_AGENT_RESUME(id), {
      method: 'POST',
    }),
  archive: (id: number) =>
    request<void>(API_PATHS.SUPER_AGENT_DETAIL(id), { method: 'DELETE' }),
  setVisibility: (id: number, publicVisible: boolean) =>
    request<SuperAgentRecord>(API_PATHS.SUPER_AGENT_VISIBILITY(id), {
      method: 'PATCH',
      data: { publicVisible },
    }),
  setModelRoute: (id: number, modelRouteId: number) =>
    request<SuperAgentRecord>(API_PATHS.SUPER_AGENT_MODEL_ROUTE(id), {
      method: 'PATCH',
      data: { modelRouteId },
    }),
  instances: (id: number) =>
    request<SuperAgentInstances>(API_PATHS.SUPER_AGENT_INSTANCES(id)),
  events: (id: number) => request<any[]>(API_PATHS.SUPER_AGENT_EVENTS(id)),
  workItems: (id: number, status?: string) =>
    request<any[]>(API_PATHS.SUPER_AGENT_WORK_ITEMS(id), {
      params: { status },
    }),
  workItemPage: (
    agentId: number,
    params: PageParams & { status?: string } = {},
  ) =>
    request<PageResult<WorkItem>>(
      API_PATHS.SUPER_AGENT_WORK_ITEM_PAGE(agentId),
      { params },
    ),
  workItemDetail: (agentId: number, itemId: number) =>
    request<WorkItem>(API_PATHS.SUPER_AGENT_WORK_ITEM_DETAIL(agentId, itemId)),
  workItemTimeline: (
    agentId: number,
    itemId: number,
    params: WorkItemTimelineParams = {},
    options?: RequestOptions,
  ) =>
    request<TimelinePage>(
      API_PATHS.SUPER_AGENT_WORK_ITEM_TIMELINE(agentId, itemId),
      { ...options, params },
    ),
  retryWorkItem: (agentId: number, itemId: number) =>
    request<WorkItem>(API_PATHS.SUPER_AGENT_WORK_ITEM_RETRY(agentId, itemId), {
      method: 'POST',
    }),
  cancelWorkItem: (agentId: number, itemId: number) =>
    request<WorkItem>(API_PATHS.SUPER_AGENT_WORK_ITEM_CANCEL(agentId, itemId), {
      method: 'POST',
    }),
  confirmWorkItem: (agentId: number, itemId: number) =>
    request<WorkItem>(
      API_PATHS.SUPER_AGENT_WORK_ITEM_CONFIRM(agentId, itemId),
      { method: 'POST' },
    ),
  pendingApprovals: (
    params: {
      sessionId?: number;
      superAgentId?: number;
      workItemId?: number;
    } = {},
    options?: RequestOptions,
  ) =>
    request<PendingSuperAgentApproval[]>(
      API_PATHS.SUPER_AGENT_APPROVALS_PENDING,
      { ...options, params },
    ),
  resolveApproval: (
    approvalId: string,
    decisions: Array<{ callId: string; decision: string }>,
  ) =>
    request<void>(API_PATHS.SUPER_AGENT_APPROVAL_RESOLVE(approvalId), {
      method: 'POST',
      data: { decisions },
    }),
  publicAvatars: (ownerUserIds?: number[]) =>
    request<SuperAgentPublicRecord[]>(API_PATHS.SUPER_AGENT_PUBLIC, {
      params:
        ownerUserIds && ownerUserIds.length
          ? { ownerUserIds: ownerUserIds.join(',') }
          : undefined,
    }),
  updateDeviceConnection: (id: number, deviceConnectionId: number) =>
    request<SuperAgentRecord>(API_PATHS.SUPER_AGENT_DEVICE_CONNECTION(id), {
      method: 'PATCH',
      data: { deviceConnectionId },
    }),
  trainingSession: (agentId: number) =>
    request<TrainingSessionVO>(API_PATHS.SUPER_AGENT_TRAINING_SESSIONS(agentId), {
      method: 'POST',
    }),
  sendTrainingMessage: (
    agentId: number,
    sessionId: number,
    data: {
      message: string;
      runMode?: string;
      modelRouteId?: number;
      reasoningEffort?: string;
    },
  ) =>
    request<{ runId?: number; status?: string }>(
      API_PATHS.SUPER_AGENT_TRAINING_MESSAGES(agentId, sessionId),
      { method: 'POST', data },
    ),
  resetTrainingSession: (agentId: number, sessionId: number) =>
    request<void>(API_PATHS.SUPER_AGENT_TRAINING_RESET(agentId, sessionId), {
      method: 'POST',
    }),
};
