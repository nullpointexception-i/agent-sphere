import { API_PATHS } from '@/constants/endpoints';
import { request, type RequestOptions } from '../http';
import type { PageParams, PageResult } from './types';

export interface InstanceCapabilityBinding {
  id?: number;
  instanceId?: number;
  capabilityType: string;
  capabilityId: number;
  capabilityKey?: string;
  name?: string;
}

export const instanceApi = {
  // Personal chat instance list; the backend scopes /instances/all to the current user.
  listMine: (options?: RequestOptions) =>
    request<any[]>(API_PATHS.INSTANCES_ALL, options),
  listAll: (options?: RequestOptions) =>
    request<any[]>(API_PATHS.INSTANCES_ALL, options),
  latest: (limit: number) => request<any[]>(API_PATHS.INSTANCES_LATEST(limit)),
  page: (
    params: PageParams & {
      startTime?: string;
      endTime?: string;
      instanceRole?: string;
      scope?: string;
    },
    options?: RequestOptions,
  ) => request<PageResult<any>>(API_PATHS.INSTANCES, { ...options, params }),
  get: (id: number, options?: RequestOptions) =>
    request<any>(API_PATHS.INSTANCE_DETAIL(id), options),
  create: (data: any, scope?: string) =>
    request<any>(API_PATHS.INSTANCES, { method: 'POST', data, params: { scope } }),
  update: (id: number, data: any) =>
    request<any>(API_PATHS.INSTANCE_DETAIL(id), { method: 'PUT', data }),
  delete: (id: number) => request<void>(API_PATHS.INSTANCE_DETAIL(id), { method: 'DELETE' }),
  batchDelete: (ids: number[]) =>
    request<void>(API_PATHS.INSTANCES_BATCH, { method: 'DELETE', data: ids }),
  setModelRoute: (id: number, modelRouteId: number | null) =>
    request<any>(API_PATHS.INSTANCE_MODEL_ROUTE(id), { method: 'PUT', data: { modelRouteId } }),
  capabilitiesFull: (instanceId: number, options?: RequestOptions) =>
    request<InstanceCapabilityBinding[]>(
      API_PATHS.INSTANCE_CAPABILITIES_FULL(instanceId),
      options,
    ),
  bindCapabilities: (capabilities: InstanceCapabilityBinding[]) =>
    request<InstanceCapabilityBinding[]>(API_PATHS.INSTANCE_CAPABILITIES_BATCH, {
      method: 'POST',
      data: { capabilities },
    }),
  unbindCapability: (bindingId: number) =>
    request<void>(API_PATHS.INSTANCE_CAPABILITY_DETAIL(bindingId), { method: 'DELETE' }),
};
