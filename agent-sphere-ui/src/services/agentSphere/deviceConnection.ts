import { request } from '@umijs/max';
import { API_BASE } from '@/constants/api';

const BASE = API_BASE;

export interface DeviceConnection {
  id: number;
  deviceId: number;
  name: string;
  connectionKind: 'OPENCODE' | 'CODEX';
  status: string;
  online: boolean;
  appVersion?: string;
  runtimeVersion?: string;
  os?: string;
  arch?: string;
  tokenPrefix?: string;
  lastSeenAt?: string;
  createdAt?: string;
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
  // These calls are used for device cleanup/recovery; their 404s are expected and
  // must not raise the global error toast.
  list: () =>
    request<DeviceConnection[]>(`${BASE}/devices`, {
      skipErrorHandler: true,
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
