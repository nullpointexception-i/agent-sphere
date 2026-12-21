import { API_PATHS } from '@/constants/endpoints';
import { request, type RequestOptions } from '../http';
import type { PageResult } from './types';

export const runApi = {
  listBySession: (
    params: {
      sessionId: number;
      page: number;
      size: number;
      keyword?: string;
    },
    options?: RequestOptions,
  ) => request<PageResult<any>>(API_PATHS.RUNS, { ...options, params }),
  detail: (id: number, options?: RequestOptions) =>
    request<any>(API_PATHS.RUN_DETAIL(id), options),
  usage: (id: number, options?: RequestOptions) =>
    request<any>(API_PATHS.RUN_USAGE(id), options),
  usageSeries: (
    params: {
      runId: number;
      sessionId: number;
      afterId?: number;
      limit?: number;
    },
    options?: RequestOptions,
  ) =>
    request<{ points: any[]; hasMore: boolean }>(
      API_PATHS.RUN_USAGE_SERIES(params.runId),
      {
        ...options,
        params: {
          sessionId: params.sessionId,
          afterId: params.afterId ?? 0,
          limit: params.limit,
        },
      },
    ),
  activities: (
    params: {
      runId: number;
      sessionId: number;
      offset: number;
      limit: number;
    },
    options?: RequestOptions,
  ) =>
    request<{ total: number; records: any[] }>(
      API_PATHS.RUN_ACTIVITIES(params.runId),
      {
        ...options,
        params: {
          sessionId: params.sessionId,
          offset: params.offset,
          limit: params.limit,
        },
      },
    ),
  activityDetail: (params: {
    runId: number;
    sessionId: number;
    activityType: string;
    id: number;
  }) =>
    request<any>(
      API_PATHS.RUN_ACTIVITY_DETAIL(
        params.runId,
        params.activityType,
        params.id,
      ),
      { params: { sessionId: params.sessionId } },
    ),
};
