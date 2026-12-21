import { API_PATHS } from '@/constants/endpoints';
import { request, type RequestOptions } from '../http';

export const deviceApi = {
  list: (options?: RequestOptions) =>
    request<any[]>(API_PATHS.DEVICES, options),
  summary: (options?: RequestOptions) =>
    request<any[]>(API_PATHS.DEVICES_SUMMARY, options),
  catalog: (options?: RequestOptions) =>
    request<any[]>(API_PATHS.DEVICE_TOOLS_CATALOG, options),
  create: (data: {
    name: string;
    connectionKind: string;
    deviceKey?: string;
    os?: string;
    arch?: string;
    appVersion?: string;
    runtimeVersion?: string;
  }) => request<any>(API_PATHS.DEVICES, { method: 'POST', data }),
  update: (id: number, data: { name?: string; status?: string }) =>
    request<any>(API_PATHS.DEVICE_DETAIL(id), { method: 'PATCH', data }),
  rotateToken: (id: number) =>
    request<any>(API_PATHS.DEVICE_TOKEN(id), { method: 'POST' }),
  remove: (id: number) => request<void>(API_PATHS.DEVICE_DETAIL(id), { method: 'DELETE' }),
  setToolAuthorization: (deviceId: number, toolAuthorization: string) =>
    request<any>(API_PATHS.DEVICE_TOOL_AUTHORIZATION(deviceId), {
      method: 'PATCH',
      data: { toolAuthorization },
    }),
  toolRuns: (params: { sessionId?: number; connectionId?: number }) =>
    request<any[]>(API_PATHS.DEVICE_TOOL_RUNS, { params }),
  cancelRun: (id: number) =>
    request<void>(API_PATHS.DEVICE_TOOL_RUN_CANCEL(id), { method: 'POST' }),
};
