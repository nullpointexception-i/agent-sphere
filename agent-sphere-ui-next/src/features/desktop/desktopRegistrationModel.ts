import type {
  RegisterDevicePayload,
  RegisteredDevice,
} from '@/services/agentSphere/devices';
import type {
  DesktopBridgeInfo,
  DesktopBridgeSettings,
} from '@/utils/desktopBridge';

export const DESKTOP_REGISTRATION_ERROR_CODE = {
  BRIDGE_UNAVAILABLE: 'desktop.registration.bridgeUnavailable',
  SESSION_REQUIRED: 'desktop.registration.sessionRequired',
  INVALID_RESPONSE: 'desktop.registration.invalidResponse',
} as const;

export type DesktopRegistrationErrorCode =
  (typeof DESKTOP_REGISTRATION_ERROR_CODE)[keyof typeof DESKTOP_REGISTRATION_ERROR_CODE];

export class DesktopRegistrationError extends Error {
  readonly code: DesktopRegistrationErrorCode;

  constructor(code: DesktopRegistrationErrorCode) {
    super(code);
    this.name = 'DesktopRegistrationError';
    this.code = code;
  }
}

export interface DeviceRegistrationUser {
  id?: number;
  token?: string;
}

export function needsDeviceRegistration(
  info: DesktopBridgeInfo | undefined,
  user?: DeviceRegistrationUser | null,
): boolean {
  if (!info?.configured) return true;
  if (info.ownerUserId == null || user?.id == null) return true;
  return info.ownerUserId !== user.id;
}

export function buildDeviceRegistrationPayload(
  settings: DesktopBridgeSettings,
  info: DesktopBridgeInfo,
): RegisterDevicePayload {
  const name = (settings.deviceName || settings.runtimeName || '').trim();
  return {
    deviceKey: settings.deviceKey,
    ...(name ? { name } : {}),
    os: info.platform,
    arch: info.arch,
    appVersion: info.appVersion,
  };
}

export function isValidRegisteredDevice(
  value: unknown,
): value is RegisteredDevice {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.deviceId === 'number' &&
    record.deviceId > 0 &&
    typeof record.connectionId === 'number' &&
    record.connectionId > 0 &&
    typeof record.deviceToken === 'string' &&
    record.deviceToken.length > 0 &&
    typeof record.connectionToken === 'string' &&
    record.connectionToken.length > 0
  );
}

export function desktopRegistrationErrorKey(
  error: unknown,
): DesktopRegistrationErrorCode | undefined {
  return error instanceof DesktopRegistrationError ? error.code : undefined;
}
