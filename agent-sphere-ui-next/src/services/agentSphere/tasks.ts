import { API_PATHS } from '@/constants/endpoints';
import { request, type RequestOptions } from '../http';
import type { PageResult } from './types';

export interface TaskExecutionLogVO {
  id?: number;
  runId?: number;
  logType?: string;
  createdAt?: string | null;
  interactionType?: string;
  modelName?: string;
  responseBody?: string | null;
  success?: boolean | null;
  errorMessage?: string | null;
  toolName?: string;
  displayNameCn?: string;
  argumentsJson?: string | null;
  artifact?: string | null;
  status?: string | null;
}

export interface TaskVO {
  id: number;
  goal?: string;
  status?: string;
  instanceId?: number;
  instanceName?: string;
  sessionId?: number;
  sessionTitle?: string;
  runId?: number;
  contextJson?: string | null;
  expectedOutputJson?: string | null;
  config?: string | null;
  resultJson?: string | null;
  remark?: string | null;
  callbackUrl?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  executionLogs?: TaskExecutionLogVO[];
  executionLogCount?: number;
  toolLogCount?: number;
}

export interface TaskAutomationInputVO {
  message?: string;
  noClarification?: boolean;
  deviceConnectionId?: number;
}

export interface TaskAutomationVO {
  id: number;
  tenantId?: number;
  sessionId?: number | null;
  instanceId?: number | null;
  name?: string;
  prompt?: string;
  cron?: string;
  timezone?: string;
  status?: string;
  misfirePolicy?: string;
  blockPolicy?: string;
  maxRuns?: number | null;
  fireCount?: number | null;
  endAt?: string | null;
  nextFireAt?: string | null;
  lastFireAt?: string | null;
  lastRunId?: number | null;
  lastError?: string | null;
  consecutiveFailures?: number | null;
  remark?: string | null;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: string | null;
  updatedAt?: string | null;
  nextFireTimes?: string[] | null;
}

export interface TaskAutomationLogVO {
  id: number;
  automationId?: number;
  sessionId?: number | null;
  scheduledFireAt?: string | null;
  actualFireAt?: string | null;
  status?: string;
  runId?: number | null;
  errorMessage?: string | null;
  durationMs?: number | null;
  input?: TaskAutomationInputVO | null;
  resultText?: string | null;
  createdAt?: string | null;
}

export interface UpdateTaskAutomationDTO {
  name?: string;
  prompt?: string;
  cron?: string;
  timezone?: string;
  maxRuns?: number;
  endAt?: string;
  clearEndAt?: boolean;
  clearMaxRuns?: boolean;
}

export interface TaskPageParams {
  keyword?: string;
  status?: string;
  instanceId?: number;
  page: number;
  size: number;
}

export interface TaskDetailParams {
  logOffset?: number;
  toolLogOffset?: number;
}

export interface TaskAutomationListParams {
  sessionId?: number;
  status?: string;
}

export interface TaskAutomationPageParams {
  sessionId?: number;
  status?: string;
  instanceId?: number;
  keyword?: string;
  page: number;
  size: number;
}

export interface PreviewTaskAutomationRequest {
  cron: string;
  timezone?: string;
  count?: number;
}

export interface TaskAutomationPreviewVO {
  nextFireTimes?: string[] | null;
}

export const tasksApi = {
  singleTasks: {
    page: (params: TaskPageParams, options?: RequestOptions) =>
      request<PageResult<TaskVO>>(API_PATHS.TASKS_PAGE, {
        ...options,
        params,
      }),
    get: (id: number, params: TaskDetailParams = {}, options?: RequestOptions) =>
      request<TaskVO>(API_PATHS.TASK_DETAIL(id), {
        ...options,
        params,
      }),
    stop: (id: number) =>
      request<void>(API_PATHS.TASK_STOP(id), { method: 'POST' }),
  },
  taskAutomations: {
    list: (params: TaskAutomationListParams = {}, options?: RequestOptions) =>
      request<TaskAutomationVO[]>(API_PATHS.TASK_AUTOMATIONS, {
        ...options,
        params,
      }),
    page: (params: TaskAutomationPageParams, options?: RequestOptions) =>
      request<PageResult<TaskAutomationVO>>(API_PATHS.TASK_AUTOMATION_PAGE, {
        ...options,
        params,
      }),
    get: (id: number, options?: RequestOptions) =>
      request<TaskAutomationVO>(API_PATHS.TASK_AUTOMATION_DETAIL(id), options),
    logs: (id: number, limit?: number, options?: RequestOptions) =>
      request<TaskAutomationLogVO[]>(API_PATHS.TASK_AUTOMATION_LOGS(id), {
        ...options,
        params: { limit },
      }),
    update: (id: number, data: UpdateTaskAutomationDTO) =>
      request<TaskAutomationVO>(API_PATHS.TASK_AUTOMATION_DETAIL(id), {
        method: 'PUT',
        data,
      }),
    pause: (id: number) =>
      request<TaskAutomationVO>(API_PATHS.TASK_AUTOMATION_PAUSE(id), {
        method: 'POST',
      }),
    resume: (id: number) =>
      request<TaskAutomationVO>(API_PATHS.TASK_AUTOMATION_RESUME(id), {
        method: 'POST',
      }),
    cancel: (id: number) =>
      request<TaskAutomationVO>(API_PATHS.TASK_AUTOMATION_CANCEL(id), {
        method: 'POST',
      }),
    preview: (data: PreviewTaskAutomationRequest, options?: RequestOptions) =>
      request<TaskAutomationPreviewVO>(API_PATHS.TASK_AUTOMATION_PREVIEW, {
        ...options,
        method: 'POST',
        data,
      }),
  },
} as const;
