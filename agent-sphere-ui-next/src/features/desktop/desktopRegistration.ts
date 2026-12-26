import { deviceApi } from '@/services/agentSphere/devices';
import { getStoredUser } from '@/services/auth';
import {
  type DesktopBridge,
  type DesktopBridgeInfo,
  getDesktopBridge,
} from '@/utils/desktopBridge';
import { isDesktop } from '@/utils/runtimeEnv';
import {
  buildDeviceRegistrationPayload,
  DESKTOP_REGISTRATION_ERROR_CODE,
  DesktopRegistrationError,
  isValidRegisteredDevice,
  needsDeviceRegistration,
} from './desktopRegistrationModel';

export interface DeviceRegistrationOutcome {
  registered: boolean;
  info: DesktopBridgeInfo;
}

const inflight = new Map<string, Promise<DeviceRegistrationOutcome>>();

export async function ensureDesktopDeviceRegistered(
  bridge: DesktopBridge | undefined = getDesktopBridge(),
): Promise<DeviceRegistrationOutcome> {
  if (!bridge || !isDesktop()) {
    throw new DesktopRegistrationError(
      DESKTOP_REGISTRATION_ERROR_CODE.BRIDGE_UNAVAILABLE,
    );
  }
  const user = getStoredUser();
  if (!user?.token) {
    throw new DesktopRegistrationError(
      DESKTOP_REGISTRATION_ERROR_CODE.SESSION_REQUIRED,
    );
  }

  const info = await bridge.info();
  if (!needsDeviceRegistration(info, user)) {
    return { registered: false, info };
  }

  const key = `${info.serverUrl}:${user.id}:${user.token}`;
  const pending = inflight.get(key);
  if (pending) return pending;

  const task = (async (): Promise<DeviceRegistrationOutcome> => {
    const [latestSettings, latestInfo] = await Promise.all([
      bridge.settings.get(),
      bridge.info(),
    ]);
    if (!needsDeviceRegistration(latestInfo, user)) {
      return { registered: false, info: latestInfo };
    }

    const registered = await deviceApi.register(
      buildDeviceRegistrationPayload(latestSettings, latestInfo),
    );
    if (!isValidRegisteredDevice(registered)) {
      throw new DesktopRegistrationError(
        DESKTOP_REGISTRATION_ERROR_CODE.INVALID_RESPONSE,
      );
    }

    await bridge.runtime.configure({
      serverUrl: latestSettings.serverUrl,
      deviceId: registered.deviceId,
      deviceToken: registered.deviceToken,
      connectionId: registered.connectionId,
      connectionToken: registered.connectionToken,
      ownerUserId: user.id,
    });
    return { registered: true, info: await bridge.info() };
  })();

  inflight.set(key, task);
  try {
    return await task;
  } finally {
    inflight.delete(key);
  }
}

/** Test-only escape hatch for the module-scoped single-flight map. */
export function resetDesktopRegistrationInflight(): void {
  inflight.clear();
}
