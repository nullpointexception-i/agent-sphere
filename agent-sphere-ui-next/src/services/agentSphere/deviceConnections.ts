import { API_PATHS } from '@/constants/endpoints';
import { request } from '../http';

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
  toolAuthorization: string;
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
  list: () => request<DeviceConnection[]>(API_PATHS.DEVICES),
  summary: () => request<DeviceSummary[]>(API_PATHS.DEVICES_SUMMARY),
  create: (data: {
    name: string;
    connectionKind: 'OPENCODE' | 'CODEX';
    deviceKey?: string;
    os?: string;
    arch?: string;
  }) =>
    request<IssuedDeviceConnectionToken>(API_PATHS.DEVICES, {
      method: 'POST',
      data,
    }),
  delete: (id: number) =>
    request<void>(API_PATHS.DEVICE_DETAIL(id), { method: 'DELETE' }),
};
