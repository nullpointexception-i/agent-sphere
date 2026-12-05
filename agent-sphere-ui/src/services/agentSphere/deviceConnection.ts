import { request } from '@umijs/max';
import { API_BASE } from '@/constants/api';

const BASE = API_BASE;

export const DEVICE_TOOL_AUTHORIZATION = {
  PROMPT: 'PROMPT',
  ALLOW_ALL: 'ALLOW_ALL',
} as const;

export type DeviceToolAuthorization =
  (typeof DEVICE_TOOL_AUTHORIZATION)[keyof typeof DEVICE_TOOL_AUTHORIZATION];

export interface DeviceConnection {
  id: number;
  deviceId: number;
  deviceName?: string;
  name: string;
  connectionKind: 'OPENCODE' | 'CODEX';
  status: string;
  online: boolean;
  appVersion?: string;
  runtimeVersion?: string;
  driverState?: string;
  driverVersion?: string;
  driverMessage?: string;
  os?: string;
  arch?: string;
  tokenPrefix?: string;
  lastSeenAt?: string;
  createdAt?: string;
}

export interface DeviceSummary {
  id: number;
  name: string;
  os?: string;
  arch?: string;
  status: string;
  online: boolean;
  toolAuthorization: DeviceToolAuthorization;
  lastSeenAt?: string;
  connections: DeviceConnection[];
}

export interface IssuedDeviceConnectionToken {
  id: number;
  deviceId: number;
  name: string;
  connectionKind: string;
  token: string;
  tokenPrefix: string;
}

export const deviceConnectionApi = {
  list: () =>
    request<DeviceConnection[]>(`${BASE}/devices`, {
      skipErrorHandler: true,
    }),
  summary: () =>
    request<DeviceSummary[]>(`${BASE}/devices/summary`, {
      skipErrorHandler: true,
    }),
  updateToolAuthorization: (
    deviceId: number,
    toolAuthorization: DeviceToolAuthorization,
  ) =>
    request<DeviceSummary>(`${BASE}/devices/${deviceId}/tool-authorization`, {
      method: 'PATCH',
      data: { toolAuthorization },
    }),
  create: (data: {
    name: string;
    connectionKind: 'OPENCODE' | 'CODEX';
    deviceKey?: string;
    os?: string;
    arch?: string;
  }) =>
    request<IssuedDeviceConnectionToken>(`${BASE}/devices`, {
      method: 'POST',
      data,
    }),
  rotateToken: (id: number) =>
    request<IssuedDeviceConnectionToken>(`${BASE}/devices/${id}/token`, {
      method: 'POST',
    }),
  delete: (id: number) =>
    request<void>(`${BASE}/devices/${id}`, {
      method: 'DELETE',
      skipErrorHandler: true,
    }),
  update: (id: number, data: { name?: string; status?: string }) =>
    request<DeviceConnection>(`${BASE}/devices/${id}`, {
      method: 'PATCH',
      data,
    }),
};
