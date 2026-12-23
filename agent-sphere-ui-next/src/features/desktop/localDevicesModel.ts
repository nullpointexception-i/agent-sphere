import type { TagTone } from '@/components/ui/TagPill';
import {
  COMMON_STATUS,
  DEVICE_DRIVER_STATE_LABEL_KEYS,
  TOOL_RISK,
} from '@/constants/status';
import type {
  DeviceConnection,
  DeviceSummary,
} from '@/services/agentSphere/deviceConnections';
import type { DesktopBridgeSettings } from '@/utils/desktopBridge';

export interface DeviceConnectionWithDevice extends DeviceConnection {
  deviceName: string;
}

export function resolveBridgeConnectionId(
  settings?: DesktopBridgeSettings | null,
): number | undefined {
  if (!settings) return undefined;
  return (
    settings.environments?.[settings.serverUrl]?.connectionId ??
    settings.connectionId
  );
}

export function flattenDeviceConnections(
  devices: DeviceSummary[],
): DeviceConnectionWithDevice[] {
  return devices.flatMap((device) =>
    (device.connections || []).map((connection) => ({
      ...connection,
      deviceName: device.name,
    })),
  );
}

export function toolRiskTone(value?: string): TagTone {
  if (value === TOOL_RISK.CRITICAL) return 'red';
  if (value === TOOL_RISK.WRITE) return 'amber';
  return 'green';
}

export function formatDeviceDateTime(value?: string): string {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

export function driverStateLabelKey(state?: string): string {
  if (state && DEVICE_DRIVER_STATE_LABEL_KEYS[state]) {
    return DEVICE_DRIVER_STATE_LABEL_KEYS[state];
  }
  return 'devices.driverState.unknown';
}

export function connectionStatusLabelKey(status?: string): string {
  return `status.value.${status || COMMON_STATUS.UNKNOWN}`;
}
