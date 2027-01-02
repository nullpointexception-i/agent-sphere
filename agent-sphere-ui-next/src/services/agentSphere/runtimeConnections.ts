import { API_PATHS } from '@/constants/endpoints';
import { request, type RequestOptions } from '../http';

export interface RuntimeConnectionDevice {
  deviceId?: string | null;
  deviceName?: string;
  source?: string;
  connectedAt?: number;
  current?: boolean;
}

export interface RuntimeUserConnections {
  preferredDeviceId?: string | null;
  devices: RuntimeConnectionDevice[];
}

const DEVICE_ID_HEADER = 'X-Device-Id';

export function fetchRuntimeUserConnections(
  deviceId?: string,
  options?: RequestOptions,
): Promise<RuntimeUserConnections> {
  return request<RuntimeUserConnections>(
    API_PATHS.RUNTIME_USER_CONNECTIONS,
    {
      ...options,
      headers: {
        ...(options?.headers ?? {}),
        ...(deviceId ? { [DEVICE_ID_HEADER]: deviceId } : {}),
      },
    },
  );
}

export function setPreferredRuntimeConnection(
  deviceId: string,
  options?: RequestOptions,
): Promise<void> {
  return request<void>(API_PATHS.RUNTIME_USER_CONNECTIONS_PREFERRED, {
    ...options,
    method: 'PUT',
    data: { deviceId },
  });
}
