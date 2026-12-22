import type { PageResult } from './types';
import { API_PATHS } from '@/constants/endpoints';
import { request, type RequestOptions } from '../http';
import type { OffsetPageParams } from './types';

export interface ChatPayload {
  message?: string;
  modelRouteId?: number;
  attachmentKeys?: string[];
  runMode?: string;
  reasoningEffort?: string;
  deviceConnectionId?: number;
  delivery?: string;
}

export const sessionApi = {
  list: (params: OffsetPageParams = {}, options?: RequestOptions) =>
    request<any[]>(API_PATHS.SESSIONS, { ...options, params }),
  pageByInstance: (
    params: {
      instanceId: number;
      page: number;
      size: number;
      keyword?: string;
    },
    options?: RequestOptions,
  ) =>
    request<PageResult<any>>(API_PATHS.SESSION_PAGE_BY_INSTANCE, {
      ...options,
      params,
    }),
  create: (data: {
    agentInstanceId: number;
    title: string;
    overrideModelRouteId?: number;
    deviceConnectionId?: number;
  }) => request<any>(API_PATHS.SESSIONS, { method: 'POST', data }),
  get: (id: number, options?: RequestOptions) =>
    request<any>(API_PATHS.SESSION_DETAIL(id), options),
  update: (id: number, title: string) =>
    request<any>(API_PATHS.SESSION_DETAIL(id), { method: 'PUT', data: { title } }),
  close: (id: number) => request<void>(API_PATHS.SESSION_DETAIL(id), { method: 'DELETE' }),
  batchClose: (ids: number[]) =>
    request<void>(API_PATHS.SESSIONS_BATCH, { method: 'DELETE', data: ids }),
  updateRunMode: (id: number, runMode: string) =>
    request<any>(API_PATHS.SESSION_RUN_MODE(id), { method: 'PUT', data: { runMode } }),
  updateActiveInputMode: (id: number, activeInputMode: string | null) =>
    request<any>(API_PATHS.SESSION_ACTIVE_INPUT_MODE(id), {
      method: 'PUT',
      data: { activeInputMode },
    }),
  updateDeviceConnection: (id: number, deviceConnectionId: number | null) =>
    request<any>(API_PATHS.SESSION_DEVICE_CONNECTION(id), {
      method: 'PUT',
      data: { deviceConnectionId },
    }),
  timeline: (
    id: number,
    params: { beforeSeq?: number; afterSeq?: number; limit?: number } = {},
    options?: RequestOptions,
  ) => request<any>(API_PATHS.SESSION_TIMELINE(id), { ...options, params }),
  backgroundJobs: (
    id: number,
    params: { status?: string; deliveryMode?: string } = {},
    options?: RequestOptions,
  ) =>
    request<any[]>(API_PATHS.SESSION_BACKGROUND_JOBS(id), {
      ...options,
      params,
    }),
  stopBackgroundJob: (sessionId: number, jobId: string) =>
    request<any>(API_PATHS.SESSION_BACKGROUND_JOB_STOP(sessionId, jobId), {
      method: 'POST',
    }),
  backgroundToolCall: (sessionId: number, toolCallRecordId: number) =>
    request<any>(
      API_PATHS.SESSION_TOOL_CALL_BACKGROUND(sessionId, toolCallRecordId),
      { method: 'POST' },
    ),
  backgroundSessionJobs: (sessionId: number) =>
    request<{ converted: number; jobs: any[] }>(
      API_PATHS.SESSION_BACKGROUND_ALL(sessionId),
      { method: 'POST' },
    ),
  usage: (id: number, options?: RequestOptions) =>
    request<any>(API_PATHS.SESSION_USAGE(id), options),
  contextComposition: (id: number, options?: RequestOptions) =>
    request<any>(API_PATHS.SESSION_CONTEXT_COMPOSITION(id), options),
  toolStats: (id: number, runId?: number | null, options?: RequestOptions) =>
    request<any>(API_PATHS.SESSION_TOOL_STATS(id), {
      ...options,
      params: { runId },
    }),
  latestToolCalls: (id: number, options?: RequestOptions) =>
    request<any[]>(API_PATHS.SESSION_LATEST_TOOL_CALLS(id), options),
  todos: (id: number) => request<any[]>(API_PATHS.SESSION_TODOS(id)),
  subAgentRuns: (id: number) => request<any[]>(API_PATHS.SESSION_SUB_AGENT_RUNS(id)),
  feedback: (
    sessionId: number,
    interactionId: number,
    runId: number | null | undefined,
    value: 'LIKE' | 'DISLIKE' | 'NONE',
  ) =>
    request<any>(API_PATHS.SESSION_MESSAGE_FEEDBACK(sessionId, interactionId), {
      method: 'POST',
      params: { runId },
      data: { value },
    }),
  messageHistory: (id: number, direction: 'prev' | 'next', runId?: number) =>
    request<{
      runId: number | null;
      userMessage: string | null;
      hasMore: boolean;
    }>(API_PATHS.SESSION_MESSAGE_HISTORY(id), { params: { direction, runId } }),
  chat: (id: number, payload: ChatPayload) =>
    request<any>(API_PATHS.RUNTIME_CHAT(id), { method: 'POST', data: payload }),
  runtimeState: (id: number, options?: RequestOptions) =>
    request<any>(API_PATHS.RUNTIME_STATE(id), options),
  reasoning: (id: number, modelRouteId?: number, options?: RequestOptions) =>
    request<any>(API_PATHS.RUNTIME_REASONING(id), {
      ...options,
      params: { modelRouteId },
    }),
  stop: (id: number) => request<any>(API_PATHS.RUNTIME_STOP(id), { method: 'POST' }),
  stopRun: (id: number, runId: number) =>
    request<any>(API_PATHS.RUNTIME_RUN_STOP(id, runId), { method: 'POST' }),
  queue: (id: number) => request<any[]>(API_PATHS.RUNTIME_QUEUE(id)),
  withdrawQueue: (id: number, queueId: string) =>
    request<{ result: string }>(API_PATHS.RUNTIME_QUEUE_ITEM(id, queueId), { method: 'DELETE' }),
  pendingApprovals: (id: number, options?: RequestOptions) =>
    request<any>(API_PATHS.RUNTIME_TOOL_APPROVALS_PENDING(id), options),
  resolveApproval: (
    sessionId: number,
    runId: number,
    approvalId: string,
    decisions: Array<{ callId: string; decision: string }>,
  ) =>
    request<void>(API_PATHS.RUNTIME_TOOL_APPROVAL_RESOLVE(sessionId, runId, approvalId), {
      method: 'POST',
      data: { decisions },
    }),
  pendingClarifications: (id: number, options?: RequestOptions) =>
    request<any[]>(API_PATHS.RUNTIME_CLARIFICATIONS_PENDING(id), options),
  resolveClarifications: (
    sessionId: number,
    runId: number,
    answers: Array<{ clarificationId: string; selected?: string[]; text?: string }>,
  ) =>
    request<any>(API_PATHS.RUNTIME_CLARIFICATIONS_RESOLVE(sessionId, runId), {
      method: 'POST',
      data: { answers },
    }),
  uploadFile: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<{ fileKey: string; contentType: string; sizeBytes: number }>(
      API_PATHS.FILES_UPLOAD,
      { method: 'POST', data: formData },
    );
  },
};
