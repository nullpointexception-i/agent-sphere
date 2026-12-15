import { request } from '@umijs/max';
import { API_BASE } from '@/constants/api';

const BASE = API_BASE;

export type TaskAutomationStatus =
  | 'ACTIVE'
  | 'PAUSED'
  | 'CANCELLED'
  | 'COMPLETED';

export interface TaskAutomation {
  id: number;
  tenantId?: number;
  sessionId: number;
  instanceId: number;
  name: string;
  prompt: string;
  cron: string;
  timezone: string;
  status: TaskAutomationStatus;
  misfirePolicy?: string;
  blockPolicy?: string;
  maxRuns?: number | null;
  fireCount?: number;
  endAt?: string | null;
  nextFireAt?: string | null;
  lastFireAt?: string | null;
  lastRunId?: number | null;
  lastError?: string | null;
  consecutiveFailures?: number;
  createdAt?: string;
  updatedAt?: string;
  nextFireTimes?: string[];
}

export interface TaskAutomationInput {
  message?: string | null;
  noClarification?: boolean | null;
  deviceConnectionId?: number | null;
}

export interface TaskAutomationLog {
  id: number;
  automationId: number;
  sessionId: number;
  scheduledFireAt: string;
  actualFireAt?: string | null;
  status: string;
  runId?: number | null;
  errorMessage?: string | null;
  durationMs?: number | null;
  input?: TaskAutomationInput | null;
  resultText?: string | null;
  createdAt?: string;
}

export interface UpdateTaskAutomationPayload {
  name?: string;
  prompt?: string;
  cron?: string;
  timezone?: string;
  maxRuns?: number | null;
  endAt?: string | null;
  clearEndAt?: boolean;
  clearMaxRuns?: boolean;
}

export interface TaskAutomationPreview {
  nextFireTimes: string[];
}

export const taskAutomationApi = {
  list: (params?: { sessionId?: number; status?: string }) =>
    request<TaskAutomation[]>(`${BASE}/task-automations`, {
      params,
      skipErrorHandler: true,
    }),
  get: (id: number) =>
    request<TaskAutomation>(`${BASE}/task-automations/${id}`, {
      skipErrorHandler: true,
    }),
  logs: (id: number, limit = 50) =>
    request<TaskAutomationLog[]>(`${BASE}/task-automations/${id}/logs`, {
      params: { limit },
      skipErrorHandler: true,
    }),
  update: (id: number, data: UpdateTaskAutomationPayload) =>
    request<TaskAutomation>(`${BASE}/task-automations/${id}`, {
      method: 'PUT',
      data,
      skipErrorHandler: true,
    }),
  pause: (id: number) =>
    request<TaskAutomation>(`${BASE}/task-automations/${id}/pause`, {
      method: 'POST',
      skipErrorHandler: true,
    }),
  resume: (id: number) =>
    request<TaskAutomation>(`${BASE}/task-automations/${id}/resume`, {
      method: 'POST',
      skipErrorHandler: true,
    }),
  cancel: (id: number) =>
    request<TaskAutomation>(`${BASE}/task-automations/${id}/cancel`, {
      method: 'POST',
      skipErrorHandler: true,
    }),
  preview: (data: { cron: string; timezone?: string; count?: number }) =>
    request<TaskAutomationPreview>(`${BASE}/task-automations/preview`, {
      method: 'POST',
      data,
      skipErrorHandler: true,
    }),
};
