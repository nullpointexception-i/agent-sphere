import { API_PATHS } from '@/constants/endpoints';
import { request, type RequestOptions } from '../http';
import type {
  DeviceConnection,
  DeviceSummary,
  IssuedDeviceConnectionToken,
} from './deviceConnections';
import type { PageResult } from './types';

export interface DeviceToolCatalogItem {
  id?: number;
  name?: string;
  displayName?: string;
  description?: string;
  risk?: string;
  version?: string;
  enabled?: boolean;
}

export interface DeviceToolRun {
  id: number;
  connectionId?: number;
  toolId?: number;
  toolName?: string;
  sessionId?: number;
  runId?: number;
  callId?: string;
  status?: string;
  summary?: string;
  errorCode?: string;
  errorMessage?: string;
  jobId?: string;
  progress?: number;
  startedAt?: string;
  finishedAt?: string;
  createdAt?: string;
}

export interface DeviceToolRunPageParams {
  sessionId?: number;
  connectionId?: number;
  page?: number;
  size?: number;
}

export interface RegisterDevicePayload {
  deviceKey: string;
  name?: string;
  os?: string;
  arch?: string;
  appVersion?: string;
}

export interface RegisteredDevice {
  deviceId: number;
  deviceName: string;
  deviceToken: string;
  connectionId: number;
  connectionToken: string;
  connectionKind?: string;
}

export const deviceApi = {
  register: (data: RegisterDevicePayload) =>
    request<RegisteredDevice>(API_PATHS.DEVICE_REGISTER, {
      method: 'POST',
      data,
    }),
  list: (options?: RequestOptions) =>
    request<DeviceConnection[]>(API_PATHS.DEVICES, options),
  summary: (options?: RequestOptions) =>
    request<DeviceSummary[]>(API_PATHS.DEVICES_SUMMARY, options),
  catalog: (options?: RequestOptions) =>
    request<DeviceToolCatalogItem[]>(API_PATHS.DEVICE_TOOLS_CATALOG, options),
  create: (data: {
    name: string;
    connectionKind: string;
    deviceKey?: string;
    os?: string;
    arch?: string;
    appVersion?: string;
    runtimeVersion?: string;
  }) =>
    request<IssuedDeviceConnectionToken>(API_PATHS.DEVICES, {
      method: 'POST',
      data,
    }),
  update: (id: number, data: { name?: string; status?: string }) =>
    request<DeviceSummary>(API_PATHS.DEVICE_DETAIL(id), {
      method: 'PATCH',
      data,
    }),
  rotateToken: (id: number) =>
    request<IssuedDeviceConnectionToken>(API_PATHS.DEVICE_TOKEN(id), {
      method: 'POST',
    }),
  remove: (id: number) =>
    request<void>(API_PATHS.DEVICE_DETAIL(id), { method: 'DELETE' }),
  setToolAuthorization: (deviceId: number, toolAuthorization: string) =>
    request<DeviceSummary>(API_PATHS.DEVICE_TOOL_AUTHORIZATION(deviceId), {
      method: 'PATCH',
      data: { toolAuthorization },
    }),
  toolRuns: (params: { sessionId?: number; connectionId?: number }) =>
    request<DeviceToolRun[]>(API_PATHS.DEVICE_TOOL_RUNS, { params }),
  toolRunsPage: (params: DeviceToolRunPageParams, options?: RequestOptions) =>
    request<PageResult<DeviceToolRun>>(API_PATHS.DEVICE_TOOL_RUN_PAGE, {
      ...options,
      params,
    }),
  cancelRun: (id: number) =>
    request<void>(API_PATHS.DEVICE_TOOL_RUN_CANCEL(id), { method: 'POST' }),
};
