import { API_PATHS } from '@/constants/endpoints';
import { request } from '../http';
import type { PageResult } from './types';

export interface CompletionsQueryParams {
  keyword?: string;
  startTime?: string;
  endTime?: string;
  page: number;
  size: number;
}

export interface CompletionsVO {
  id: number;
  name?: string | null;
  description?: string | null;
  modelRouteId?: number | null;
  activePromptId?: number | null;
  activePromptVersion?: number | null;
  inputSchema?: string | null;
  outputSchema?: string | null;
  config?: string | null;
  status?: string | null;
  remark?: string | null;
  businessType?: string | null;
  createdBy?: string | null;
  tenantId?: number | null;
  tenantName?: string | null;
  prompts?: CompletionsPromptVO[] | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CompletionsPromptVO {
  id: number;
  version?: number | null;
  promptSystem?: string | null;
  promptUser?: string | null;
  remark?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface CompletionsCallVO {
  id: number;
  completionsId?: number | null;
  promptId?: number | null;
  input?: string | null;
  output?: string | null;
  model?: string | null;
  usage?: string | null;
  status?: string | null;
  caller?: string | null;
  remark?: string | null;
  createdAt?: string | null;
}

export interface CompletionPayload {
  name: string;
  description?: string;
  modelRouteId?: number | null;
  inputSchema?: string;
  outputSchema?: string;
  config?: string;
  remark?: string;
  businessType?: string;
}

export const completionApi = {
  page: (params: CompletionsQueryParams) =>
    request<PageResult<CompletionsVO>>(API_PATHS.ADMIN_COMPLETIONS, { params }),
  detail: (id: number) =>
    request<CompletionsVO>(API_PATHS.ADMIN_COMPLETION_DETAIL(id)),
  create: (data: CompletionPayload) =>
    request<CompletionsVO>(API_PATHS.ADMIN_COMPLETIONS, {
      method: 'POST',
      data,
    }),
  update: (id: number, data: CompletionPayload) =>
    request<CompletionsVO>(API_PATHS.ADMIN_COMPLETION_DETAIL(id), {
      method: 'PUT',
      data,
    }),
  remove: (id: number) =>
    request<void>(API_PATHS.ADMIN_COMPLETION_DETAIL(id), { method: 'DELETE' }),
  listPrompts: (id: number) =>
    request<CompletionsPromptVO[]>(API_PATHS.ADMIN_COMPLETION_PROMPTS(id)),
  addPrompt: (
    id: number,
    data: { promptSystem?: string; promptUser: string },
  ) =>
    request<CompletionsPromptVO>(API_PATHS.ADMIN_COMPLETION_PROMPTS(id), {
      method: 'POST',
      data,
    }),
  activatePrompt: (id: number, promptId: number) =>
    request<void>(API_PATHS.ADMIN_COMPLETION_ACTIVATE(id), {
      method: 'PUT',
      data: { promptId },
    }),
  listCalls: (id: number, params: { page: number; size: number }) =>
    request<PageResult<CompletionsCallVO>>(API_PATHS.ADMIN_COMPLETION_CALLS(id), {
      params,
    }),
};
