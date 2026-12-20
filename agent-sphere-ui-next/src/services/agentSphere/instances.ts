import { API_PATHS } from '@/constants/endpoints';
import { request } from '../http';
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
  listAll: () => request<any[]>(API_PATHS.INSTANCES_ALL),
  latest: (limit: number) => request<any[]>(API_PATHS.INSTANCES_LATEST(limit)),
  page: (params: PageParams & { startTime?: string; endTime?: string; instanceRole?: string; scope?: string }) =>
    request<PageResult<any>>(API_PATHS.INSTANCES, { params }),
  get: (id: number) => request<any>(API_PATHS.INSTANCE_DETAIL(id)),
  create: (data: any, scope?: string) =>
    request<any>(API_PATHS.INSTANCES, { method: 'POST', data, params: { scope } }),
  update: (id: number, data: any) =>
    request<any>(API_PATHS.INSTANCE_DETAIL(id), { method: 'PUT', data }),
  delete: (id: number) => request<void>(API_PATHS.INSTANCE_DETAIL(id), { method: 'DELETE' }),
  batchDelete: (ids: number[]) =>
    request<void>(API_PATHS.INSTANCES_BATCH, { method: 'DELETE', data: ids }),
  setModelRoute: (id: number, modelRouteId: number | null) =>
    request<any>(API_PATHS.INSTANCE_MODEL_ROUTE(id), { method: 'PUT', data: { modelRouteId } }),
  capabilitiesFull: (instanceId: number) =>
    request<InstanceCapabilityBinding[]>(API_PATHS.INSTANCE_CAPABILITIES_FULL(instanceId)),
  bindCapabilities: (capabilities: InstanceCapabilityBinding[]) =>
    request<InstanceCapabilityBinding[]>(API_PATHS.INSTANCE_CAPABILITIES_BATCH, {
      method: 'POST',
      data: { capabilities },
    }),
  unbindCapability: (bindingId: number) =>
    request<void>(API_PATHS.INSTANCE_CAPABILITY_DETAIL(bindingId), { method: 'DELETE' }),
};
